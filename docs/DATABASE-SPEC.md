# DATABASE SPECIFICATION
## POS & Manajemen Minimarket

**Status:** Gate A Disetujui — Siap Eksekusi Phase 2 (Database MySQL di `MinimartPOS-API`).

## 1. Prinsip
- Database target: MySQL 8+ dengan InnoDB dan utf8mb4.
- Gunakan primary key konsisten (BIGINT atau UUID; rekomendasi MVP: BIGINT UNSIGNED auto increment).
- Simpan waktu menggunakan DATETIME dengan standar zona waktu aplikasi yang konsisten.
- Nilai uang gunakan DECIMAL, bukan FLOAT.
- Produk/transaksi historis dinonaktifkan/diarsipkan, bukan hard delete.
- Perubahan stok wajib menghasilkan stock movement.
- Semua tabel operasional memiliki created_at dan updated_at bila relevan.

## 2. Entitas Utama
| Tabel | Tujuan | Kolom penting |
|---|---|---|
| users | Akun pengguna | id, name, username/email, password_hash, role_id, is_active |
| roles | Role aplikasi | id, name, description |
| categories | Kategori produk | id, name, description, is_active |
| units | Satuan produk | id, name, abbreviation |
| products | Master produk | id, category_id, unit_id, sku, barcode, name, cost_price, selling_price, stock, minimum_stock, is_active |
| suppliers | Data supplier | id, name, contact_name, phone, email, address |
| purchases | Header pembelian | id, purchase_number, supplier_id, status, subtotal, discount, total, created_by |
| purchase_items | Detail pembelian | id, purchase_id, product_id, qty_ordered, qty_received, unit_cost, line_total |
| sales | Header transaksi | id, invoice_number, cashier_id, subtotal, discount, total, paid_amount, change_amount, status, sold_at |
| sale_items | Detail transaksi | id, sale_id, product_id, product_name_snapshot, sku_snapshot, qty, unit_price, cost_price_snapshot, discount, line_total |
| payments | Pembayaran | id, sale_id, method, amount, reference_number, paid_at |
| stock_movements | Kartu stok | id, product_id, movement_type, qty_change, stock_before, stock_after, reference_type, reference_id, reason, created_by |
| stock_adjustments | Header penyesuaian | id, adjustment_number, status, reason, created_by |
| stock_adjustment_items | Detail penyesuaian | id, adjustment_id, product_id, qty_change, stock_before, stock_after |
| settings | Pengaturan minimarket | id, setting_key, setting_value |
| audit_logs | Jejak aksi penting | id, user_id, action, entity_type, entity_id, metadata, created_at |

## 3. Relasi
- roles 1:N users.
- categories 1:N products; units 1:N products.
- suppliers 1:N purchases.
- purchases 1:N purchase_items; products 1:N purchase_items.
- users 1:N sales.
- sales 1:N sale_items dan payments.
- products 1:N sale_items dan stock_movements.
- stock_adjustments 1:N stock_adjustment_items.
- users 1:N audit_logs.

## 4. Aturan Data dan Constraint
- SKU wajib unik; barcode unik jika diisi.
- username/email unik.
- Harga dan jumlah tidak boleh negatif; kuantitas transaksi harus lebih dari nol.
- Stok normal tidak boleh negatif.
- `sale_items` menyimpan snapshot nama, SKU, harga jual, dan harga modal agar histori tidak berubah saat master produk diedit.
- Nomor invoice, nomor pembelian, dan nomor penyesuaian unik.
- Gunakan foreign key dan index pada kolom pencarian/filter: SKU, barcode, name, sold_at, invoice_number, supplier_id, product_id.
- Soft delete hanya untuk master data yang perlu dipertahankan histori.

## 5. Konsistensi Transaksi
Penyelesaian penjualan harus berjalan dalam database transaction: validasi stok, simpan sales dan sale_items, simpan payment, kurangi stok, catat stock_movements, lalu commit. Jika salah satu langkah gagal, rollback seluruh proses.

Penerimaan pembelian harus memperbarui qty_received, stok produk, dan stock_movements dalam satu transaksi database.

Refund/pembatalan harus menghasilkan catatan pembalik dan pergerakan stok sesuai kondisi barang; jangan menghapus transaksi asli.

## 6. Indeks dan Performa
Tambahkan index berdasarkan pola query aktual. Hindari index berlebihan. Gunakan pagination untuk daftar transaksi, produk, pembelian, dan stock movements. Laporan menggunakan filter rentang tanggal.

## 7. Keputusan yang Ditunda sampai UI Disetujui
- BIGINT vs UUID final.
- Apakah perlu tabel outlet sejak awal (default MVP: satu outlet, belum multi-cabang).
- Kebijakan retur parsial dan refund.
- Metode costing persediaan (MVP: snapshot cost per item untuk estimasi laba kotor; bukan sistem akuntansi).
- Format nomor dokumen.
- Detail audit log dan retensi.

## 8. Status Fase Saat Ini
Phase 0 & Phase 1 (Frontend di `MinimartPOS`) sudah selesai dan disetujui pada Gate A. Dokumen ini menjadi acuan utama **Phase 2 (Database MySQL)** di `MinimartPOS-API`. Setelah schema/migration dan seed dummy data selesai, **STOP di Gate B** untuk validasi schema sebelum masuk ke Phase 3 (Backend REST API).
