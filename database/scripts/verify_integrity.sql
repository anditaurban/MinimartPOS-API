-- MinimartPOS-API — Phase 2: Database Integrity Verification

-- 1. Ringkasan jumlah baris per tabel
SELECT 'roles' AS table_name, COUNT(*) AS row_count FROM roles
UNION ALL SELECT 'users', COUNT(*) FROM users
UNION ALL SELECT 'categories', COUNT(*) FROM categories
UNION ALL SELECT 'units', COUNT(*) FROM units
UNION ALL SELECT 'products', COUNT(*) FROM products
UNION ALL SELECT 'suppliers', COUNT(*) FROM suppliers
UNION ALL SELECT 'purchases', COUNT(*) FROM purchases
UNION ALL SELECT 'purchase_items', COUNT(*) FROM purchase_items
UNION ALL SELECT 'sales', COUNT(*) FROM sales
UNION ALL SELECT 'sale_items', COUNT(*) FROM sale_items
UNION ALL SELECT 'payments', COUNT(*) FROM payments
UNION ALL SELECT 'stock_movements', COUNT(*) FROM stock_movements
UNION ALL SELECT 'stock_adjustments', COUNT(*) FROM stock_adjustments
UNION ALL SELECT 'stock_adjustment_items', COUNT(*) FROM stock_adjustment_items
UNION ALL SELECT 'settings', COUNT(*) FROM settings
UNION ALL SELECT 'audit_logs', COUNT(*) FROM audit_logs;

-- 2. Cek integritas FK & aturan bisnis (harus mengembalikan 0 baris bermasalah)
SELECT 'invalid_negative_stock' AS check_name, COUNT(*) AS violations
FROM products WHERE stock < 0 OR cost_price < 0 OR selling_price < 0
UNION ALL
SELECT 'invalid_sale_items_snapshot', COUNT(*)
FROM sale_items WHERE product_name_snapshot = '' OR sku_snapshot = '' OR qty <= 0
UNION ALL
SELECT 'invalid_purchase_received_gt_ordered', COUNT(*)
FROM purchase_items WHERE qty_received > qty_ordered
UNION ALL
SELECT 'invalid_audit_json', COUNT(*)
FROM audit_logs WHERE metadata IS NOT NULL AND NOT JSON_VALID(metadata);
