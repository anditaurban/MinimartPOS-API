-- MinimartPOS-API — Phase 2: Seed Dummy Data (MVP)
-- Catatan: password_hash menggunakan placeholder hash bcrypt untuk akun demo;
-- pada Phase 3 (Auth), password akan diverifikasi/di-hash dengan bcrypt/argon2.

SET NAMES utf8mb4;
SET time_zone = '+07:00';

-- 1. roles
INSERT INTO roles (id, name, description) VALUES
  (1, 'owner', 'Pemilik minimarket dengan akses penuh ke seluruh modul, laporan, dan pengaturan'),
  (2, 'admin', 'Admin operasional untuk produk, stok, pembelian, supplier, transaksi, dan laporan'),
  (3, 'kasir', 'Kasir POS untuk transaksi penjualan, pencarian produk, dan cetak struk'),
  (4, 'staff', 'Staff gudang/persediaan untuk penerimaan barang dan penyesuaian stok')
ON DUPLICATE KEY UPDATE
  description = VALUES(description);

-- 2. users
INSERT INTO users (id, name, username, email, password_hash, role_id, is_active, last_login_at) VALUES
  (1, 'Budi Santoso', 'owner', 'owner@minimartpos.local', '$2b$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 1, 1, '2026-12-17 08:00:00'),
  (2, 'Siti Aminah', 'admin', 'admin@minimartpos.local', '$2b$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 2, 1, '2026-12-17 08:15:00'),
  (3, 'Rizky Pratama', 'kasir1', 'kasir@minimartpos.local', '$2b$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 3, 1, '2026-12-17 08:30:00'),
  (4, 'Dewi Lestari', 'staff1', 'staff@minimartpos.local', '$2b$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 4, 1, '2026-12-17 08:45:00')
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  role_id = VALUES(role_id),
  is_active = VALUES(is_active);

-- 3. categories
INSERT INTO categories (id, name, description, is_active) VALUES
  (1, 'Makanan Ringan', 'Snack, biskuit, mie instan, dan makanan ringan kemasan', 1),
  (2, 'Minuman', 'Air mineral, teh kemasan, kopi, dan susu siap minum', 1),
  (3, 'Sembako', 'Beras, minyak goreng, gula, tepung, dan kebutuhan pokok', 1),
  (4, 'Kebutuhan Rumah Tangga', 'Deterjen, pembersih lantai, tisu, dan perlengkapan rumah', 1),
  (5, 'Perawatan Diri', 'Sabun mandi, sampo, pasta gigi, dan perawatan harian', 1)
ON DUPLICATE KEY UPDATE
  description = VALUES(description),
  is_active = VALUES(is_active);

-- 4. units
INSERT INTO units (id, name, abbreviation) VALUES
  (1, 'Pieces', 'pcs'),
  (2, 'Botol', 'btl'),
  (3, 'Pack', 'pack'),
  (4, 'Kilogram', 'kg'),
  (5, 'Liter', 'ltr')
ON DUPLICATE KEY UPDATE
  name = VALUES(name);

-- 5. products
INSERT INTO products (id, category_id, unit_id, sku, barcode, name, image_url, cost_price, selling_price, stock, minimum_stock, is_active) VALUES
  (1, 1, 1, 'SKU-IND-001', '8998866200011', 'Indomie Goreng Original 85g', NULL, 2600.00, 3500.00, 120, 24, 1),
  (2, 2, 2, 'SKU-AQU-002', '8992761111014', 'Aqua Air Mineral 600ml', NULL, 2200.00, 3500.00, 96, 24, 1),
  (3, 3, 3, 'SKU-BRS-003', '8991002100039', 'Beras Pandan Wangi 5kg', NULL, 64000.00, 74000.00, 8, 10, 1),
  (4, 3, 5, 'SKU-MYK-004', '8992775210017', 'Minyak Goreng Bimoli 1L', NULL, 15500.00, 18500.00, 40, 12, 1),
  (5, 2, 2, 'SKU-TEH-005', '8996001300114', 'Teh Botol Sosro Kotak 250ml', NULL, 3000.00, 4500.00, 60, 15, 1),
  (6, 1, 1, 'SKU-CHT-006', '8998866500128', 'Chitato Sapi Panggang 68g', NULL, 8500.00, 11500.00, 10, 12, 1),
  (7, 5, 1, 'SKU-LFB-007', '8999999000712', 'Sabun Lifebuoy Total 10 110g', NULL, 3800.00, 5000.00, 55, 15, 1),
  (8, 4, 3, 'SKU-RNS-008', '8999999500825', 'Deterjen Rinso Anti Noda 770g', NULL, 17500.00, 22000.00, 32, 10, 1),
  (9, 2, 3, 'SKU-KPI-009', '8991002101128', 'Kopi Kapal Api Special Mix 10x24g', NULL, 12500.00, 16000.00, 45, 10, 1),
  (10, 2, 1, 'SKU-ULT-010', NULL, 'Susu Ultra Milk Full Cream 250ml (Lama)', NULL, 5200.00, 7000.00, 0, 12, 0)
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  cost_price = VALUES(cost_price),
  selling_price = VALUES(selling_price),
  stock = VALUES(stock),
  minimum_stock = VALUES(minimum_stock),
  is_active = VALUES(is_active);

-- 6. suppliers
INSERT INTO suppliers (id, name, contact_name, phone, email, address, notes, is_active) VALUES
  (1, 'PT Indofood Distribusi Nusantara', 'Hendra Wijaya', '021-5551234', 'order@indofood-dist.local', 'Jl. Industri Raya No. 18, Jakarta Timur', 'Pengiriman rutin setiap Senin & Kamis', 1),
  (2, 'CV Sumber Makmur Sembako', 'Agus Salim', '021-5555678', 'sales@sumbermakmur.local', 'Jl. Pasar Induk Cipinang No. 45, Jakarta Timur', 'Tempo pembayaran 14 hari', 1),
  (3, 'PT Tirta Freshindo Jaya', 'Ratna Dewi', '021-5559012', 'supply@tirtafresh.local', 'Jl. Raya Bogor KM 24, Jakarta Timur', 'Minimal order 10 karton', 1)
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  is_active = VALUES(is_active);

-- 7. purchases
INSERT INTO purchases (id, purchase_number, supplier_id, status, subtotal, discount, total, notes, created_by, created_at) VALUES
  (1, 'PO-20261215-0001', 1, 'completed', 520000.00, 0.00, 520000.00, 'Restock mingguan mie instan & snack', 2, '2026-12-15 09:00:00'),
  (2, 'PO-20261216-0001', 2, 'partial', 1280000.00, 20000.00, 1260000.00, 'Pengiriman beras bertahap', 2, '2026-12-16 10:30:00')
ON DUPLICATE KEY UPDATE
  status = VALUES(status);

-- 8. purchase_items
INSERT INTO purchase_items (id, purchase_id, product_id, qty_ordered, qty_received, unit_cost, line_total) VALUES
  (1, 1, 1, 100, 100, 2600.00, 260000.00),
  (2, 1, 6, 30, 30, 8500.00, 255000.00),
  (3, 1, 5, 1, 1, 5000.00, 5000.00),
  (4, 2, 3, 20, 10, 64000.00, 1280000.00)
ON DUPLICATE KEY UPDATE
  qty_received = VALUES(qty_received);

-- 9. sales
INSERT INTO sales (id, invoice_number, cashier_id, subtotal, item_discount_total, discount, total, paid_amount, change_amount, status, refund_reason, refunded_at, refunded_by, sold_at) VALUES
  (1, 'INV-20261217-0001', 3, 35500.00, 0.00, 0.00, 35500.00, 50000.00, 14500.00, 'completed', NULL, NULL, NULL, '2026-12-17 09:15:00'),
  (2, 'INV-20261217-0002', 3, 92500.00, 0.00, 2500.00, 90000.00, 90000.00, 0.00, 'completed', NULL, NULL, NULL, '2026-12-17 10:05:00'),
  (3, 'INV-20261217-0003', 3, 11500.00, 0.00, 0.00, 11500.00, 11500.00, 0.00, 'refunded', 'Pelanggan salah memilih varian produk (layak jual kembali)', '2026-12-17 10:20:00', 2, '2026-12-17 10:12:00')
ON DUPLICATE KEY UPDATE
  status = VALUES(status);

-- 10. sale_items (dengan snapshot harga modal, harga jual, nama, dan SKU)
INSERT INTO sale_items (id, sale_id, product_id, product_name_snapshot, sku_snapshot, qty, unit_price, cost_price_snapshot, discount, line_total) VALUES
  (1, 1, 1, 'Indomie Goreng Original 85g', 'SKU-IND-001', 5, 3500.00, 2600.00, 0.00, 17500.00),
  (2, 1, 4, 'Minyak Goreng Bimoli 1L', 'SKU-MYK-004', 1, 18500.00, 15500.00, 500.00, 18000.00),
  (3, 2, 3, 'Beras Pandan Wangi 5kg', 'SKU-BRS-003', 1, 74000.00, 64000.00, 0.00, 74000.00),
  (4, 2, 4, 'Minyak Goreng Bimoli 1L', 'SKU-MYK-004', 1, 18500.00, 15500.00, 0.00, 18500.00),
  (5, 3, 6, 'Chitato Sapi Panggang 68g', 'SKU-CHT-006', 1, 11500.00, 8500.00, 0.00, 11500.00)
ON DUPLICATE KEY UPDATE
  qty = VALUES(qty);

-- 11. payments
INSERT INTO payments (id, sale_id, method, amount, reference_number, paid_at) VALUES
  (1, 1, 'cash', 50000.00, NULL, '2026-12-17 09:15:00'),
  (2, 2, 'qris', 90000.00, 'QRIS-20261217-8891', '2026-12-17 10:05:00'),
  (3, 3, 'cash', 11500.00, NULL, '2026-12-17 10:12:00')
ON DUPLICATE KEY UPDATE
  amount = VALUES(amount);

-- 12. stock_adjustments
INSERT INTO stock_adjustments (id, adjustment_number, status, reason, notes, created_by, confirmed_by, confirmed_at, created_at) VALUES
  (1, 'ADJ-20261216-0001', 'confirmed', 'rusak', '2 bungkus snack kemasan sobek saat penataan rak', 4, 2, '2026-12-16 17:10:00', '2026-12-16 17:00:00')
ON DUPLICATE KEY UPDATE
  status = VALUES(status);

-- 13. stock_adjustment_items
INSERT INTO stock_adjustment_items (id, adjustment_id, product_id, qty_change, stock_before, stock_after) VALUES
  (1, 1, 6, -2, 12, 10)
ON DUPLICATE KEY UPDATE
  qty_change = VALUES(qty_change);

-- 14. stock_movements
INSERT INTO stock_movements (id, product_id, movement_type, qty_change, stock_before, stock_after, reference_type, reference_id, reason, created_by, created_at) VALUES
  (1, 1, 'purchase_receive', 100, 25, 125, 'purchase', 1, 'Penerimaan PO-20261215-0001', 4, '2026-12-15 11:00:00'),
  (2, 3, 'purchase_receive', 10, 0, 10, 'purchase', 2, 'Penerimaan parsial PO-20261216-0001', 4, '2026-12-16 14:00:00'),
  (3, 6, 'adjustment_out', -2, 12, 10, 'stock_adjustment', 1, 'rusak: kemasan sobek', 2, '2026-12-16 17:10:00'),
  (4, 1, 'sale', -5, 125, 120, 'sale', 1, 'Penjualan INV-20261217-0001', 3, '2026-12-17 09:15:00'),
  (5, 3, 'sale', -1, 9, 8, 'sale', 2, 'Penjualan INV-20261217-0002', 3, '2026-12-17 10:05:00'),
  (6, 6, 'sale', -1, 10, 9, 'sale', 3, 'Penjualan INV-20261217-0003', 3, '2026-12-17 10:12:00'),
  (7, 6, 'refund_in', 1, 9, 10, 'sale', 3, 'Refund INV-20261217-0003 (layak jual kembali)', 2, '2026-12-17 10:20:00')
ON DUPLICATE KEY UPDATE
  qty_change = VALUES(qty_change);

-- 15. settings (selaras dengan StoreSettings di API-SPEC.md Bagian 7)
INSERT INTO settings (id, setting_key, setting_value, description, updated_by) VALUES
  (1, 'storeName', 'Minimart Berkah Sejahtera', 'Nama toko yang tampil di aplikasi dan struk', 1),
  (2, 'storeAddress', 'Jl. Merdeka Raya No. 88, Jakarta Timur', 'Alamat toko pada header struk', 1),
  (3, 'storePhone', '021-88991122', 'Nomor telepon toko pada struk', 1),
  (4, 'receiptFooter', 'Terima kasih telah berbelanja! Barang yang sudah dibeli tidak dapat ditukar tanpa struk.', 'Catatan footer struk belanja', 1),
  (5, 'maxDiscountPercentKasir', '5', 'Batas persentase diskon maksimal untuk role kasir', 1),
  (6, 'maxDiscountPercentAdmin', '20', 'Batas persentase diskon maksimal untuk role admin', 1),
  (7, 'allowNegativeMarginWithWarning', 'false', 'Izinkan harga jual di bawah harga modal dengan peringatan', 1),
  (8, 'enabledPaymentMethods', '["cash","qris","debit","transfer"]', 'Metode pembayaran aktif dalam format JSON array', 1)
ON DUPLICATE KEY UPDATE
  setting_value = VALUES(setting_value);

-- 16. audit_logs (tanpa data sensitif)
INSERT INTO audit_logs (id, user_id, action, entity_type, entity_id, metadata, created_at) VALUES
  (1, 4, 'PURCHASE_RECEIVE', 'purchase', 2, '{"purchaseNumber":"PO-20261216-0001","productId":3,"qtyReceived":10}', '2026-12-16 14:00:00'),
  (2, 2, 'STOCK_ADJUSTMENT_CONFIRM', 'stock_adjustment', 1, '{"adjustmentNumber":"ADJ-20261216-0001","reason":"rusak","productId":6,"qtyChange":-2}', '2026-12-16 17:10:00'),
  (3, 2, 'SALE_REFUND', 'sale', 3, '{"invoiceNumber":"INV-20261217-0003","total":11500,"restocked":true,"reason":"Pelanggan salah memilih varian produk"}', '2026-12-17 10:20:00')
ON DUPLICATE KEY UPDATE
  action = VALUES(action);
