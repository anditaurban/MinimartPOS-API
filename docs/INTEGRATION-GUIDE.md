# Panduan Integrasi API — MinimartPOS (Frontend)

Dokumen ini menjadi acuan integrasi frontend **MinimartPOS** (`Next.js`) dengan backend **MinimartPOS-API**.

---

## 1. Base URL & Konfigurasi Frontend

- **Production (Railway):** `https://minimartpos-api.up.railway.app/api/v1`
- **Local Development:** `http://localhost:4000/api/v1`

Tambahkan pada `.env.local` di proyek frontend (`MinimartPOS`):
```env
NEXT_PUBLIC_API_URL=https://minimartpos-api.up.railway.app/api/v1
```

---

## 2. Konvensi Header, Pagination, & Error

### Header Wajib
- `Content-Type: application/json` (untuk `POST` / `PATCH`)
- `Authorization: Bearer <token>` (untuk seluruh endpoint kecuali `/health` dan `/auth/login`)

### Format Response List (Pagination)
```json
{
  "data": [],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 45,
    "totalPages": 3
  }
}
```

### Format Error Konsisten
| HTTP Status | `code` | Keterangan |
|---|---|---|
| `400` | `VALIDATION_ERROR` | Payload tidak lolos validasi Zod (`details` berisi array `{ path, message }`) |
| `401` | `UNAUTHORIZED` | Token tidak ada, kedaluwarsa, atau kredensial salah |
| `403` | `FORBIDDEN` | Role tidak memiliki izin atau batas diskon terlampaui |
| `404` | `NOT_FOUND` | Resource atau endpoint tidak ditemukan |
| `409` | `INSUFFICIENT_STOCK` / `DUPLICATE_ENTRY` / `CONFLICT` | Stok tidak cukup, duplikasi SKU/barcode/email, atau konflik status |
| `422` | `BUSINESS_RULE_ERROR` | Pelanggaran aturan bisnis (margin negatif, nominal bayar kurang, dll.) |
| `429` | `TOO_MANY_REQUESTS` | Rate limit login terlampaui |
| `500` | `INTERNAL_ERROR` | Kesalahan internal server |

Contoh error `409 INSUFFICIENT_STOCK`:
```json
{
  "code": "INSUFFICIENT_STOCK",
  "message": "Stok produk 'Indomie Goreng Original 85g' tidak mencukupi.",
  "details": {
    "productId": 1,
    "availableStock": 5,
    "requestedQuantity": 10
  }
}
```

---

## 3. Health & Units

### `GET /health`
**Response `200`:**
```json
{
  "status": "ok",
  "database": "connected"
}
```

### `GET /units`
**Response `200`:**
```json
{
  "data": [
    { "id": 1, "name": "Pieces", "abbreviation": "pcs" },
    { "id": 2, "name": "Botol", "abbreviation": "btl" }
  ]
}
```

---

## 4. Auth

Akun demo bawaan seed (password: `password`): `owner`, `admin`, `kasir1`, `staff1`.

### `POST /auth/login`
**Request Body:**
```json
{
  "identifier": "owner",
  "password": "password"
}
```
*(Bisa juga menggunakan `username` atau `email` sebagai pengganti `identifier`.)*

**Response `200`:**
```json
{
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "id": 1,
      "name": "Budi Santoso",
      "username": "owner",
      "email": "owner@minimartpos.local",
      "role": "owner"
    }
  }
}
```

### `GET /auth/me`
**Response `200`:**
```json
{
  "data": {
    "id": 1,
    "name": "Budi Santoso",
    "username": "owner",
    "email": "owner@minimartpos.local",
    "role": "owner"
  }
}
```

### `POST /auth/logout`
**Response `200`:**
```json
{
  "message": "Logout berhasil."
}
```

---

## 5. Dashboard *(Role: `owner`, `admin`; `low-stock` juga `staff`)*

### `GET /dashboard/summary?period=today` *(today | 7d | 30d)*
**Response `200`:**
```json
{
  "data": {
    "period": "today",
    "revenue": 125500,
    "transactionCount": 2,
    "estimatedGrossProfit": 26500,
    "lowStockCount": 2
  }
}
```

### `GET /dashboard/sales-chart?from=2026-12-10&to=2026-12-17`
**Response `200`:**
```json
{
  "data": [
    { "date": "2026-12-17", "transactions": 2, "revenue": 125500 }
  ]
}
```

### `GET /dashboard/low-stock`
**Response `200`:**
```json
{
  "data": [
    {
      "id": 3,
      "sku": "SKU-BRS-003",
      "name": "Beras Pandan Wangi 5kg",
      "stock": 8,
      "minimumStock": 10,
      "categoryName": "Sembako",
      "unitAbbreviation": "pack"
    }
  ]
}
```

---

## 6. Categories & Products

### `GET /categories`
**Response `200`:**
```json
{
  "data": [
    {
      "id": 1,
      "name": "Makanan Ringan",
      "description": "Snack, biskuit, mie instan, dan makanan ringan kemasan",
      "isActive": true,
      "createdAt": "2026-12-17T13:00:00.000Z"
    }
  ]
}
```

### `POST /categories` *(Role: `owner`, `admin`)*
**Request Body:**
```json
{
  "name": "Produk Beku",
  "description": "Es krim dan makanan beku",
  "isActive": true
}
```
**Response `201`:** `{ "data": { "id": 6, "name": "Produk Beku", "description": "Es krim dan makanan beku", "isActive": true } }`

### `PATCH /categories/:id` *(Role: `owner`, `admin`)*
**Request Body:** `{ "name": "Produk Beku & Dingin", "isActive": true }`  
**Response `200`:** `{ "data": { "id": 6, "name": "Produk Beku & Dingin", "description": "...", "isActive": true } }`

### `GET /products?page=1&limit=20&search=&category_id=&is_active=&low_stock=`
**Response `200`:**
```json
{
  "data": [
    {
      "id": 1,
      "sku": "SKU-IND-001",
      "barcode": "8998866200011",
      "name": "Indomie Goreng Original 85g",
      "categoryId": 1,
      "categoryName": "Makanan Ringan",
      "unitId": 1,
      "unitAbbreviation": "pcs",
      "imageUrl": null,
      "costPrice": 2600,
      "sellingPrice": 3500,
      "stock": 120,
      "minimumStock": 24,
      "isActive": true,
      "hasTransactions": true
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 10, "totalPages": 1 }
}
```

### `POST /products` *(Role: `owner`, `admin`)*
**Request Body:**
```json
{
  "sku": "SKU-NEW-011",
  "barcode": "8991234567890",
  "name": "Biskuit Roma Kelapa 300g",
  "categoryId": 1,
  "unitId": 3,
  "costPrice": 8500,
  "sellingPrice": 11000,
  "stock": 24,
  "minimumStock": 6,
  "isActive": true,
  "confirmNegativeMargin": false
}
```
**Response `201`:** `{ "data": { "id": 11, "sku": "SKU-NEW-011", ... } }`

### `PATCH /products/:id` & `PATCH /products/:id/status` *(Role: `owner`, `admin`)*
- `PATCH /products/:id` body: `{ "sellingPrice": 3700, "minimumStock": 20 }` → `200 { "data": { ... } }`
- `PATCH /products/:id/status` body: `{ "isActive": false }` → `200 { "data": { "id": 1, "isActive": false } }`

---

## 7. POS & Sales *(Role: `owner`, `admin`, `kasir`)*

### `GET /pos/products?search=indomie&category_id=1`
**Response `200`:**
```json
{
  "data": [
    {
      "id": 1,
      "sku": "SKU-IND-001",
      "barcode": "8998866200011",
      "name": "Indomie Goreng Original 85g",
      "categoryId": 1,
      "categoryName": "Makanan Ringan",
      "unitId": 1,
      "unitAbbreviation": "pcs",
      "imageUrl": null,
      "sellingPrice": 3500,
      "stock": 120,
      "minimumStock": 24
    }
  ]
}
```

### `POST /sales`
**Request Body:**
```json
{
  "items": [
    { "productId": 1, "quantity": 2, "discount": 0 }
  ],
  "discount": 0,
  "payment": {
    "method": "cash",
    "amount": 10000,
    "referenceNumber": null
  }
}
```
**Response `201`:**
```json
{
  "data": {
    "id": 4,
    "invoiceNumber": "INV-20261217-0004",
    "cashierId": 3,
    "cashierName": "Rizky Pratama",
    "subtotal": 7000,
    "itemDiscountTotal": 0,
    "transactionDiscount": 0,
    "total": 7000,
    "paidAmount": 10000,
    "changeAmount": 3000,
    "status": "completed",
    "refundReason": null,
    "refundedAt": null,
    "refundedBy": null,
    "soldAt": "2026-12-17T13:30:00.000Z",
    "paymentMethod": "cash",
    "paymentReference": null,
    "items": [
      {
        "id": 6,
        "productId": 1,
        "productName": "Indomie Goreng Original 85g",
        "sku": "SKU-IND-001",
        "qty": 2,
        "unitPrice": 3500,
        "costPrice": 2600,
        "discount": 0,
        "lineTotal": 7000
      }
    ],
    "payments": [
      { "id": 4, "method": "cash", "amount": 10000, "referenceNumber": null, "paidAt": "2026-12-17T13:30:00.000Z" }
    ]
  }
}
```

### `GET /sales?page=1&limit=20&search=&status=&from=&to=`
*(Catatan: role `kasir` otomatis hanya menerima transaksi miliknya sendiri.)*

### `POST /sales/:id/refunds` *(Role: `owner`, `admin`)*
**Request Body:**
```json
{
  "reason": "Pelanggan salah memilih varian produk",
  "restock": true
}
```
**Response `200`:** Mengembalikan detail transaksi dengan `status: "refunded"`.

### `POST /sales/:id/receipt/reprint`
**Response `200`:** `{ "message": "Event cetak ulang struk tercatat." }`

---

## 8. Inventory *(Role: `owner`, `admin`, `staff`)*

### `GET /inventory/stock?page=1&limit=20&search=&low_stock=true`
**Response `200`:** `{ "data": [...], "meta": { ... } }`

### `GET /inventory/movements?page=1&limit=20&product_id=&movement_type=`
**Response `200`:**
```json
{
  "data": [
    {
      "id": 7,
      "productId": 6,
      "productName": "Chitato Sapi Panggang 68g",
      "sku": "SKU-CHT-006",
      "movementType": "refund_in",
      "qtyChange": 1,
      "stockBefore": 9,
      "stockAfter": 10,
      "referenceType": "sale",
      "referenceId": 3,
      "reason": "Refund INV-20261217-0003 (layak jual kembali)",
      "createdBy": "Siti Aminah",
      "createdAt": "2026-12-17T03:20:00.000Z"
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 7, "totalPages": 1 }
}
```

### `POST /inventory/adjustments` → `POST /inventory/adjustments/:id/confirm`
**Request Body (`POST /inventory/adjustments`):**
```json
{
  "reason": "rusak",
  "notes": "1 botol penyok saat penataan",
  "items": [
    { "productId": 2, "qtyChange": -1 }
  ]
}
```
**Response `201`:** `{ "data": { "id": 2, "adjustmentNumber": "ADJ-20261217-0001", "status": "draft", "items": [...] } }`  
**Konfirmasi (`POST /inventory/adjustments/2/confirm`):** `200 { "data": { "id": 2, "adjustmentNumber": "ADJ-20261217-0001", "status": "confirmed", ... } }`

---

## 9. Suppliers & Purchases

### `GET /suppliers` & `POST /suppliers` & `PATCH /suppliers/:id`
**Request Body (`POST /suppliers` — Role: `owner`, `admin`):**
```json
{
  "name": "PT Mayora Distribusi",
  "contactName": "Andi Wijaya",
  "phone": "021-5558899",
  "email": "order@mayora-dist.local",
  "address": "Jl. Daan Mogot KM 18, Jakarta Barat",
  "notes": "Pengiriman setiap Rabu",
  "isActive": true
}
```

### `POST /purchases` *(Role: `owner`, `admin`)*
**Request Body:**
```json
{
  "supplierId": 1,
  "discount": 0,
  "notes": "Order rutin mingguan",
  "items": [
    { "productId": 1, "qtyOrdered": 50, "unitCost": 2600 }
  ]
}
```
**Response `201`:** `{ "data": { "id": 3, "purchaseNumber": "PO-20261217-0001", "status": "draft", "total": 130000, "items": [...] } }`

### `POST /purchases/:id/receive` *(Role: `owner`, `admin`, `staff`)*
**Request Body:**
```json
{
  "items": [
    { "productId": 1, "qtyReceived": 25 }
  ]
}
```
**Response `200`:** Mengembalikan detail PO dengan `status` menjadi `"partial"` atau `"completed"`.

---

## 10. Reports *(Role: `owner`, `admin`)*

- `GET /reports/sales?from=2026-12-01&to=2026-12-17`
  ```json
  {
    "data": {
      "transactionCount": 2,
      "grossSubtotal": 128000,
      "totalDiscount": 2500,
      "netRevenue": 125500,
      "estimatedGrossProfit": 26500,
      "paymentBreakdown": [
        { "method": "cash", "count": 1, "totalAmount": 35500 },
        { "method": "qris", "count": 1, "totalAmount": 90000 }
      ]
    }
  }
  ```
- `GET /reports/products?from=&to=` → `200 { "data": [ { "productId": 1, "productName": "...", "sku": "...", "totalQtySold": 5, "totalRevenue": 17500, "estimatedProfit": 4500 } ] }`
- `GET /reports/inventory` → `200 { "data": { "summary": { "totalActiveProducts": 9, "totalStockUnits": 466, "totalInventoryValue": 2918200, "lowStockCount": 2, "outOfStockCount": 0 }, "lowStockItems": [...] } }`

---

## 11. Users & Settings

### `GET /users` *(Role: `owner`, `admin`)*, `POST /users` & `PATCH /users/:id` *(Role: `owner`)*
**Request Body (`POST /users`):**
```json
{
  "name": "Kasir Baru",
  "username": "kasir2",
  "email": "kasir2@minimartpos.local",
  "password": "password123",
  "role": "kasir",
  "isActive": true
}
```

### `GET /settings` & `PATCH /settings` *(PATCH Role: `owner`)*
**Request Body (`PATCH /settings`):**
```json
{
  "storeName": "Minimart Berkah Sejahtera",
  "maxDiscountPercentKasir": 5,
  "maxDiscountPercentAdmin": 20,
  "allowNegativeMarginWithWarning": false,
  "enabledPaymentMethods": ["cash", "qris", "debit", "transfer"]
}
```
**Response `200`:** `{ "data": { "storeName": "...", "storeAddress": "...", "storePhone": "...", "receiptFooter": "...", "maxDiscountPercentKasir": 5, "maxDiscountPercentAdmin": 20, "allowNegativeMarginWithWarning": false, "enabledPaymentMethods": ["cash", "qris", "debit", "transfer"] } }`
