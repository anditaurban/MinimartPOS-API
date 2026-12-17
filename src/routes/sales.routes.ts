import { Router } from 'express';
import { z } from 'zod';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool, withTransaction } from '../config/database.js';
import { authenticate, authorize } from '../middlewares/auth.js';
import { validateBody } from '../middlewares/validate.js';
import { Errors } from '../utils/errors.js';
import { parsePagination, buildMeta } from '../utils/pagination.js';
import { generateDocumentNumber } from '../utils/document-number.js';
import { recordAuditLog } from '../utils/audit.js';
import { getStoreSettings } from './settings.routes.js';

const router = Router();
router.use(authenticate);

const createSaleSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        quantity: z.number().int().positive(),
        discount: z.number().min(0).optional().default(0),
      }),
    )
    .min(1, 'Keranjang minimal berisi satu item.'),
  discount: z.number().min(0).optional().default(0),
  payment: z.object({
    method: z.enum(['cash', 'qris', 'debit', 'transfer']),
    amount: z.number().min(0),
    referenceNumber: z.string().trim().max(100).nullable().optional(),
  }),
});

const refundSchema = z.object({
  reason: z.string().trim().min(3, 'Alasan refund wajib diisi.').max(255),
  restock: z.boolean().optional().default(true),
});

async function getSaleDetail(saleId: number) {
  const [saleRows] = await pool.query<RowDataPacket[]>(
    `SELECT s.id, s.invoice_number AS invoiceNumber, s.cashier_id AS cashierId,
            u.name AS cashierName, s.subtotal, s.item_discount_total AS itemDiscountTotal,
            s.discount AS transactionDiscount, s.total, s.paid_amount AS paidAmount,
            s.change_amount AS changeAmount, s.status, s.refund_reason AS refundReason,
            s.refunded_at AS refundedAt, s.refunded_by AS refundedBy, s.sold_at AS soldAt
     FROM sales s
     INNER JOIN users u ON u.id = s.cashier_id
     WHERE s.id = ? LIMIT 1`,
    [saleId],
  );
  if (saleRows.length === 0) return null;

  const [itemRows] = await pool.query<RowDataPacket[]>(
    `SELECT id, product_id AS productId, product_name_snapshot AS productName,
            sku_snapshot AS sku, qty, unit_price AS unitPrice,
            cost_price_snapshot AS costPrice, discount, line_total AS lineTotal
     FROM sale_items WHERE sale_id = ? ORDER BY id ASC`,
    [saleId],
  );

  const [payRows] = await pool.query<RowDataPacket[]>(
    `SELECT id, method, amount, reference_number AS referenceNumber, paid_at AS paidAt
     FROM payments WHERE sale_id = ? ORDER BY id ASC`,
    [saleId],
  );

  const sale = saleRows[0];
  return {
    ...sale,
    paymentMethod: payRows[0]?.method ?? null,
    paymentReference: payRows[0]?.referenceNumber ?? null,
    items: itemRows,
    payments: payRows,
  };
}

router.post('/', authorize('owner', 'admin', 'kasir'), validateBody(createSaleSchema), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof createSaleSchema>;
    const settings = await getStoreSettings();

    if (!settings.enabledPaymentMethods.includes(body.payment.method)) {
      throw Errors.unprocessable(
        `Metode pembayaran '${body.payment.method}' sedang dinonaktifkan.`,
      );
    }

    // Gabungkan item duplikat jika productId sama
    const mergedItems = new Map<number, { quantity: number; discount: number }>();
    for (const item of body.items) {
      const prev = mergedItems.get(item.productId);
      if (prev) {
        prev.quantity += item.quantity;
        prev.discount += item.discount;
      } else {
        mergedItems.set(item.productId, { quantity: item.quantity, discount: item.discount });
      }
    }
    const productIds = Array.from(mergedItems.keys());

    const saleId = await withTransaction(async (conn) => {
      const placeholders = productIds.map(() => '?').join(',');
      const [productRows] = await conn.query<RowDataPacket[]>(
        `SELECT id, sku, name, cost_price, selling_price, stock, is_active
         FROM products WHERE id IN (${placeholders}) FOR UPDATE`,
        productIds,
      );

      const productMap = new Map<number, RowDataPacket>();
      for (const row of productRows) {
        productMap.set(Number(row.id), row);
      }

      let subtotal = 0;
      let itemDiscountTotal = 0;
      const preparedItems: Array<{
        productId: number;
        name: string;
        sku: string;
        qty: number;
        unitPrice: number;
        costPrice: number;
        discount: number;
        lineTotal: number;
        stockBefore: number;
        stockAfter: number;
      }> = [];

      for (const [productId, reqItem] of mergedItems.entries()) {
        const prod = productMap.get(productId);
        if (!prod || !prod.is_active) {
          throw Errors.notFound(`Produk ID ${productId} tidak ditemukan atau nonaktif.`, {
            productId,
          });
        }

        const stockBefore = Number(prod.stock);
        if (stockBefore < reqItem.quantity) {
          throw Errors.conflict(
            `Stok produk '${prod.name}' tidak mencukupi.`,
            {
              productId,
              availableStock: stockBefore,
              requestedQuantity: reqItem.quantity,
            },
            'INSUFFICIENT_STOCK',
          );
        }

        const unitPrice = Number(prod.selling_price);
        const costPrice = Number(prod.cost_price);
        const grossLine = unitPrice * reqItem.quantity;

        if (reqItem.discount > grossLine) {
          throw Errors.unprocessable(
            `Diskon item untuk '${prod.name}' melebihi subtotal item.`,
            { productId },
          );
        }

        const lineTotal = grossLine - reqItem.discount;
        subtotal += grossLine;
        itemDiscountTotal += reqItem.discount;

        preparedItems.push({
          productId,
          name: String(prod.name),
          sku: String(prod.sku),
          qty: reqItem.quantity,
          unitPrice,
          costPrice,
          discount: reqItem.discount,
          lineTotal,
          stockBefore,
          stockAfter: stockBefore - reqItem.quantity,
        });
      }

      const afterItemDiscount = subtotal - itemDiscountTotal;
      if (body.discount > afterItemDiscount) {
        throw Errors.unprocessable('Diskon transaksi melebihi total belanja.');
      }

      const totalDiscount = itemDiscountTotal + body.discount;
      const discountPercent = subtotal > 0 ? (totalDiscount / subtotal) * 100 : 0;
      const role = req.user!.role;

      if (role === 'kasir' && discountPercent > settings.maxDiscountPercentKasir) {
        throw Errors.forbidden(
          `Diskon melebihi batas maksimal kasir (${settings.maxDiscountPercentKasir}%).`,
        );
      }
      if (role === 'admin' && discountPercent > settings.maxDiscountPercentAdmin) {
        throw Errors.forbidden(
          `Diskon melebihi batas maksimal admin (${settings.maxDiscountPercentAdmin}%).`,
        );
      }

      const total = afterItemDiscount - body.discount;

      if (body.payment.method === 'cash') {
        if (body.payment.amount < total) {
          throw Errors.unprocessable('Nominal pembayaran tunai kurang dari total belanja.');
        }
      } else if (body.payment.amount !== total) {
        throw Errors.unprocessable(
          'Nominal pembayaran non-tunai harus sama dengan total belanja.',
        );
      }

      const changeAmount =
        body.payment.method === 'cash' ? body.payment.amount - total : 0;

      const invoiceNumber = await generateDocumentNumber(conn, 'INV', 'sales', 'invoice_number');

      const [saleRes] = await conn.execute<ResultSetHeader>(
        `INSERT INTO sales (invoice_number, cashier_id, subtotal, item_discount_total, discount, total, paid_amount, change_amount, status, sold_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'completed', NOW())`,
        [
          invoiceNumber,
          req.user!.id,
          subtotal,
          itemDiscountTotal,
          body.discount,
          total,
          body.payment.amount,
          changeAmount,
        ],
      );
      const createdSaleId = saleRes.insertId;

      for (const item of preparedItems) {
        await conn.execute(
          `INSERT INTO sale_items (sale_id, product_id, product_name_snapshot, sku_snapshot, qty, unit_price, cost_price_snapshot, discount, line_total)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            createdSaleId,
            item.productId,
            item.name,
            item.sku,
            item.qty,
            item.unitPrice,
            item.costPrice,
            item.discount,
            item.lineTotal,
          ],
        );

        await conn.execute('UPDATE products SET stock = ? WHERE id = ?', [
          item.stockAfter,
          item.productId,
        ]);

        await conn.execute(
          `INSERT INTO stock_movements (product_id, movement_type, qty_change, stock_before, stock_after, reference_type, reference_id, reason, created_by)
           VALUES (?, 'sale', ?, ?, ?, 'sale', ?, ?, ?)`,
          [
            item.productId,
            -item.qty,
            item.stockBefore,
            item.stockAfter,
            createdSaleId,
            `Penjualan ${invoiceNumber}`,
            req.user!.id,
          ],
        );
      }

      await conn.execute(
        `INSERT INTO payments (sale_id, method, amount, reference_number, paid_at)
         VALUES (?, ?, ?, ?, NOW())`,
        [
          createdSaleId,
          body.payment.method,
          body.payment.amount,
          body.payment.referenceNumber || null,
        ],
      );

      return createdSaleId;
    });

    const detail = await getSaleDetail(saleId);
    res.status(201).json({ data: detail });
  } catch (err) {
    next(err);
  }
});

router.get('/', authorize('owner', 'admin', 'kasir'), async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const from = typeof req.query.from === 'string' ? req.query.from : '';
    const to = typeof req.query.to === 'string' ? req.query.to : '';
    const cashierIdParam = req.query.cashier_id ? Number(req.query.cashier_id) : null;

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (req.user!.role === 'kasir') {
      conditions.push('s.cashier_id = ?');
      params.push(req.user!.id);
    } else if (cashierIdParam && Number.isFinite(cashierIdParam)) {
      conditions.push('s.cashier_id = ?');
      params.push(cashierIdParam);
    }

    if (search) {
      conditions.push('(s.invoice_number LIKE ? OR u.name LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }
    if (status === 'completed' || status === 'refunded') {
      conditions.push('s.status = ?');
      params.push(status);
    }
    if (from) {
      conditions.push('DATE(s.sold_at) >= ?');
      params.push(from);
    }
    if (to) {
      conditions.push('DATE(s.sold_at) <= ?');
      params.push(to);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const [countRows] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS total
       FROM sales s
       INNER JOIN users u ON u.id = s.cashier_id
       ${whereClause}`,
      params,
    );
    const total = Number(countRows[0].total);

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT s.id, s.invoice_number AS invoiceNumber, s.cashier_id AS cashierId,
              u.name AS cashierName, s.subtotal, s.item_discount_total AS itemDiscountTotal,
              s.discount AS transactionDiscount, s.total, s.paid_amount AS paidAmount,
              s.change_amount AS changeAmount, s.status, s.sold_at AS soldAt,
              (SELECT p.method FROM payments p WHERE p.sale_id = s.id ORDER BY p.id ASC LIMIT 1) AS paymentMethod
       FROM sales s
       INNER JOIN users u ON u.id = s.cashier_id
       ${whereClause}
       ORDER BY s.sold_at DESC, s.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );

    res.json({ data: rows, meta: buildMeta(page, limit, total) });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', authorize('owner', 'admin', 'kasir'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) throw Errors.badRequest('ID transaksi tidak valid.');

    const detail = await getSaleDetail(id);
    if (!detail) throw Errors.notFound('Transaksi tidak ditemukan.');

    if (req.user!.role === 'kasir' && Number((detail as unknown as { cashierId: number }).cashierId) !== req.user!.id) {
      throw Errors.forbidden('Kasir hanya dapat melihat transaksi miliknya sendiri.');
    }

    res.json({ data: detail });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/refunds', authorize('owner', 'admin'), validateBody(refundSchema), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) throw Errors.badRequest('ID transaksi tidak valid.');
    const body = req.body as z.infer<typeof refundSchema>;

    await withTransaction(async (conn) => {
      const [saleRows] = await conn.query<RowDataPacket[]>(
        'SELECT id, invoice_number, total, status FROM sales WHERE id = ? FOR UPDATE',
        [id],
      );
      if (saleRows.length === 0) throw Errors.notFound('Transaksi tidak ditemukan.');
      const sale = saleRows[0];
      if (sale.status === 'refunded') {
        throw Errors.conflict('Transaksi ini sudah di-refund sebelumnya.');
      }

      await conn.execute(
        `UPDATE sales
         SET status = 'refunded', refund_reason = ?, refunded_at = NOW(), refunded_by = ?
         WHERE id = ?`,
        [body.reason, req.user!.id, id],
      );

      if (body.restock) {
        const [items] = await conn.query<RowDataPacket[]>(
          'SELECT product_id, qty FROM sale_items WHERE sale_id = ?',
          [id],
        );
        for (const item of items) {
          const [prodRows] = await conn.query<RowDataPacket[]>(
            'SELECT stock FROM products WHERE id = ? FOR UPDATE',
            [item.product_id],
          );
          if (prodRows.length > 0) {
            const stockBefore = Number(prodRows[0].stock);
            const stockAfter = stockBefore + Number(item.qty);
            await conn.execute('UPDATE products SET stock = ? WHERE id = ?', [
              stockAfter,
              item.product_id,
            ]);
            await conn.execute(
              `INSERT INTO stock_movements (product_id, movement_type, qty_change, stock_before, stock_after, reference_type, reference_id, reason, created_by)
               VALUES (?, 'refund_in', ?, ?, ?, 'sale', ?, ?, ?)`,
              [
                item.product_id,
                Number(item.qty),
                stockBefore,
                stockAfter,
                id,
                `Refund ${sale.invoice_number}: ${body.reason}`,
                req.user!.id,
              ],
            );
          }
        }
      }

      await recordAuditLog(conn, {
        userId: req.user!.id,
        action: 'SALE_REFUND',
        entityType: 'sale',
        entityId: id,
        metadata: {
          invoiceNumber: sale.invoice_number,
          total: Number(sale.total),
          restocked: body.restock,
          reason: body.reason,
        },
      });
    });

    const detail = await getSaleDetail(id);
    res.json({ data: detail });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/receipt/reprint', authorize('owner', 'admin', 'kasir'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) throw Errors.badRequest('ID transaksi tidak valid.');

    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT id, invoice_number, cashier_id FROM sales WHERE id = ? LIMIT 1',
      [id],
    );
    if (rows.length === 0) throw Errors.notFound('Transaksi tidak ditemukan.');
    if (req.user!.role === 'kasir' && Number(rows[0].cashier_id) !== req.user!.id) {
      throw Errors.forbidden('Kasir hanya dapat mencetak ulang struk miliknya sendiri.');
    }

    await recordAuditLog(pool, {
      userId: req.user!.id,
      action: 'RECEIPT_REPRINT',
      entityType: 'sale',
      entityId: id,
      metadata: { invoiceNumber: rows[0].invoice_number },
    });

    res.json({ message: 'Event cetak ulang struk tercatat.' });
  } catch (err) {
    next(err);
  }
});

export default router;
