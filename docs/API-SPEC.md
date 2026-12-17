# API SPECIFICATION
## POS & Manajemen Minimarket

**Status:** Gate A Disetujui — Kontrak Referensi untuk Phase 3 (Backend REST API di `MinimartPOS-API` setelah Gate B).

## 1. Arsitektur
- Frontend: Next.js (aplikasi terpisah).
- Backend: Node.js + Express.js REST API (project terpisah).
- Database: MySQL.
- Komunikasi melalui HTTPS JSON API.
- Frontend tidak mengakses database secara langsung.
- URL API berasal dari environment variable, bukan hardcoded.

## 2. Konvensi
- Base path: `/api/v1`.
- JSON request/response.
- Waktu ISO 8601; uang dalam integer rupiah atau decimal string yang disepakati sebelum implementasi.
- Pagination: `page`, `limit`; response menyertakan `data` dan `meta`.
- Filter dan sorting menggunakan query parameter yang tervalidasi.
- Error konsisten: `code`, `message`, optional `details`.
- Autentikasi menggunakan session aman atau access/refresh token; keputusan final sebelum implementasi.

## 3. Endpoint Rancangan
### Auth
- `POST /auth/login`
- `POST /auth/logout`
- `GET /auth/me`

### Dashboard
- `GET /dashboard/summary?period=today`
- `GET /dashboard/sales-chart?from=&to=`
- `GET /dashboard/low-stock`

### Products & Categories
- `GET /products`
- `POST /products`
- `GET /products/:id`
- `PATCH /products/:id`
- `PATCH /products/:id/status`
- `GET /categories`
- `POST /categories`
- `PATCH /categories/:id`

### POS & Sales
- `GET /pos/products?search=&category_id=`
- `POST /sales`
- `GET /sales`
- `GET /sales/:id`
- `POST /sales/:id/refunds` (otorisasi khusus)
- `POST /sales/:id/receipt/reprint` (opsional audit event)

### Inventory
- `GET /inventory/stock`
- `GET /inventory/movements`
- `POST /inventory/adjustments`
- `GET /inventory/adjustments/:id`
- `POST /inventory/adjustments/:id/confirm`

### Suppliers & Purchases
- `GET /suppliers`
- `POST /suppliers`
- `PATCH /suppliers/:id`
- `GET /purchases`
- `POST /purchases`
- `GET /purchases/:id`
- `POST /purchases/:id/receive`

### Reports & Users
- `GET /reports/sales`
- `GET /reports/products`
- `GET /reports/inventory`
- `GET /users`
- `POST /users`
- `PATCH /users/:id`
- `GET /settings`
- `PATCH /settings`

## 4. Contoh Kontrak Penjualan
Request konseptual:
```json
{
  "items": [
    { "product_id": 12, "quantity": 2, "discount": 0 }
  ],
  "discount": 0,
  "payment": {
    "method": "cash",
    "amount": 50000
  }
}
```
Response sukses memuat `sale_id`, `invoice_number`, `subtotal`, `discount`, `total`, `paid_amount`, `change_amount`, `items`, dan `payment`.

Backend wajib menghitung ulang harga, diskon, total, dan stok. Jangan mempercayai total dari browser.

## 5. Keamanan dan Otorisasi
- Semua endpoint operasional memerlukan autentikasi.
- Terapkan role/permission di backend, bukan hanya menyembunyikan menu frontend.
- Kasir hanya mengakses transaksi sesuai kebijakan.
- Refund, penyesuaian stok, pengaturan, dan manajemen pengguna memerlukan izin khusus.
- Validasi input, rate limiting untuk login, proteksi brute force, CORS terbatas, dan audit log.
- Password disimpan sebagai hash kuat; jangan pernah mengirim password/hash ke frontend.

## 6. Status dan Error
Gunakan HTTP status yang sesuai: 200/201 sukses, 400 validasi, 401 belum login, 403 tidak berizin, 404 tidak ditemukan, 409 konflik stok/duplikasi, 422 aturan bisnis, 500 kesalahan server.
Contoh error:
```json
{
  "code": "INSUFFICIENT_STOCK",
  "message": "Stok produk tidak mencukupi.",
  "details": { "product_id": 12 }
}
```

## 7. Penyelarasan Kontrak dengan Frontend (`MinimartPOS`)
Frontend MVP sudah berjalan menggunakan tipe data di `src/types/pos.ts`. Pastikan payload dan enum backend selaras dengan kontrak berikut:
- `Role`: `"owner" | "admin" | "kasir" | "staff"`
- `PaymentMethod`: `"cash" | "qris" | "debit" | "transfer"`
- `PurchaseStatus`: `"draft" | "partial" | "completed" | "cancelled"`
- `SaleStatus`: `"completed" | "refunded"`
- `StockMovementType`: `"sale" | "purchase_receive" | "adjustment_in" | "adjustment_out" | "refund_in"`
- `StockAdjustmentReason`: `"rusak" | "hilang" | "koreksi" | "kedaluwarsa" | "lainnya"`
- `StoreSettings`: `storeName`, `storeAddress`, `storePhone`, `receiptFooter`, `maxDiscountPercentKasir`, `maxDiscountPercentAdmin`, `allowNegativeMarginWithWarning`, `enabledPaymentMethods`.
