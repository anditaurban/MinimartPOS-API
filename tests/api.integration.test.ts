import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/database.js';

const app = createApp();

let ownerToken = '';
let adminToken = '';
let kasirToken = '';
let staffToken = '';

describe('MinimartPOS-API Integration Tests (Phase 3)', () => {
  beforeAll(async () => {
    const login = async (identifier: string) => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({ identifier, password: 'password' });
      expect(res.status).toBe(200);
      expect(res.body.data.token).toBeTypeOf('string');
      expect(res.body.data.user.password_hash).toBeUndefined();
      return res.body.data.token as string;
    };

    ownerToken = await login('owner');
    adminToken = await login('admin');
    kasirToken = await login('kasir1');
    staffToken = await login('staff1');
  });

  afterAll(async () => {
    await pool.end();
  });

  it('GET /api/v1/health returns ok and connected database', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', database: 'connected' });
  });

  it('rejects invalid login credentials and missing auth tokens', async () => {
    const badLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'owner', password: 'wrong-password' });
    expect(badLogin.status).toBe(401);

    const noToken = await request(app).get('/api/v1/auth/me');
    expect(noToken.status).toBe(401);
  });

  it('enforces RBAC on protected endpoints', async () => {
    const kasirReports = await request(app)
      .get('/api/v1/reports/sales')
      .set('Authorization', `Bearer ${kasirToken}`);
    expect(kasirReports.status).toBe(403);

    const kasirCreateProduct = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${kasirToken}`)
      .send({
        sku: 'SKU-TEST-999',
        name: 'Forbidden Product',
        categoryId: 1,
        unitId: 1,
        costPrice: 1000,
        sellingPrice: 2000,
      });
    expect(kasirCreateProduct.status).toBe(403);

    const staffPosSale = await request(app)
      .post('/api/v1/sales')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        items: [{ productId: 1, quantity: 1 }],
        payment: { method: 'cash', amount: 5000 },
      });
    expect(staffPosSale.status).toBe(403);
  });

  it('completes POS sale atomically, validates stock & discount limits, and supports refund', async () => {
    // Cek stok awal produk 1 (Indomie Goreng, harga 3500)
    const prodBefore = await request(app)
      .get('/api/v1/products/1')
      .set('Authorization', `Bearer ${adminToken}`);
    const stockBefore = prodBefore.body.data.stock as number;

    // Kasir mencoba diskon > 5% -> 403
    const overDiscount = await request(app)
      .post('/api/v1/sales')
      .set('Authorization', `Bearer ${kasirToken}`)
      .send({
        items: [{ productId: 1, quantity: 2, discount: 0 }],
        discount: 2000, // 2000 / 7000 = 28.5% > 5%
        payment: { method: 'cash', amount: 5000 },
      });
    expect(overDiscount.status).toBe(403);

    // Kasir mencoba beli melebihi stok -> 409 INSUFFICIENT_STOCK
    const overStock = await request(app)
      .post('/api/v1/sales')
      .set('Authorization', `Bearer ${kasirToken}`)
      .send({
        items: [{ productId: 1, quantity: stockBefore + 50 }],
        payment: { method: 'cash', amount: 99999999 },
      });
    expect(overStock.status).toBe(409);
    expect(overStock.body.code).toBe('INSUFFICIENT_STOCK');

    // Penjualan valid oleh kasir: 2x Indomie @ 3500 = 7000, bayar 10000 -> kembalian 3000
    const saleRes = await request(app)
      .post('/api/v1/sales')
      .set('Authorization', `Bearer ${kasirToken}`)
      .send({
        items: [{ productId: 1, quantity: 2, discount: 0 }],
        discount: 0,
        payment: { method: 'cash', amount: 10000 },
      });
    expect(saleRes.status).toBe(201);
    expect(saleRes.body.data.total).toBe(7000);
    expect(saleRes.body.data.changeAmount).toBe(3000);
    expect(saleRes.body.data.invoiceNumber).toMatch(/^INV-\d{8}-\d{4}$/);
    const saleId = saleRes.body.data.id as number;

    // Pastikan stok berkurang 2
    const prodAfterSale = await request(app)
      .get('/api/v1/products/1')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(prodAfterSale.body.data.stock).toBe(stockBefore - 2);

    // Admin melakukan refund dengan restock = true
    const refundRes = await request(app)
      .post(`/api/v1/sales/${saleId}/refunds`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Uji refund integrasi', restock: true });
    expect(refundRes.status).toBe(200);
    expect(refundRes.body.data.status).toBe('refunded');

    // Pastikan stok kembali ke awal
    const prodAfterRefund = await request(app)
      .get('/api/v1/products/1')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(prodAfterRefund.body.data.stock).toBe(stockBefore);
  });

  it('creates PO, receives partial stock, and confirms stock adjustment', async () => {
    const prodBefore = await request(app)
      .get('/api/v1/products/2')
      .set('Authorization', `Bearer ${staffToken}`);
    const initialStock = prodBefore.body.data.stock as number;

    // Admin buat PO
    const poRes = await request(app)
      .post('/api/v1/purchases')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        supplierId: 3,
        discount: 0,
        notes: 'PO Test Integrasi',
        items: [{ productId: 2, qtyOrdered: 10, unitCost: 2200 }],
      });
    expect(poRes.status).toBe(201);
    expect(poRes.body.data.status).toBe('draft');
    const poId = poRes.body.data.id as number;

    // Staff terima sebagian (4 dari 10)
    const recvRes = await request(app)
      .post(`/api/v1/purchases/${poId}/receive`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        items: [{ productId: 2, qtyReceived: 4 }],
      });
    expect(recvRes.status).toBe(200);
    expect(recvRes.body.data.status).toBe('partial');

    // Staff buat penyesuaian stok -1 dan konfirmasi
    const adjCreate = await request(app)
      .post('/api/v1/inventory/adjustments')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        reason: 'rusak',
        notes: '1 botol penyok',
        items: [{ productId: 2, qtyChange: -1 }],
      });
    expect(adjCreate.status).toBe(201);
    const adjId = adjCreate.body.data.id as number;

    const adjConfirm = await request(app)
      .post(`/api/v1/inventory/adjustments/${adjId}/confirm`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(adjConfirm.status).toBe(200);
    expect(adjConfirm.body.data.status).toBe('confirmed');

    // Verifikasi stok akhir: initial + 4 - 1
    const prodAfter = await request(app)
      .get('/api/v1/products/2')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(prodAfter.body.data.stock).toBe(initialStock + 3);
  });

  it('returns dashboard and reports for owner', async () => {
    const [dash, salesRep, prodRep, invRep] = await Promise.all([
      request(app)
        .get('/api/v1/dashboard/summary?period=today')
        .set('Authorization', `Bearer ${ownerToken}`),
      request(app)
        .get('/api/v1/reports/sales')
        .set('Authorization', `Bearer ${ownerToken}`),
      request(app)
        .get('/api/v1/reports/products')
        .set('Authorization', `Bearer ${ownerToken}`),
      request(app)
        .get('/api/v1/reports/inventory')
        .set('Authorization', `Bearer ${ownerToken}`),
    ]);

    expect(dash.status).toBe(200);
    expect(salesRep.status).toBe(200);
    expect(prodRep.status).toBe(200);
    expect(invRep.status).toBe(200);
  });
});
