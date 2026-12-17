import { Router } from 'express';
import type { RowDataPacket } from 'mysql2/promise';
import { pool } from '../config/database.js';
import { authenticate, authorize } from '../middlewares/auth.js';

const router = Router();
router.use(authenticate);

router.get('/products', authorize('owner', 'admin', 'kasir'), async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const categoryId = req.query.category_id ? Number(req.query.category_id) : null;

    const conditions = ['p.is_active = 1'];
    const params: unknown[] = [];

    if (search) {
      conditions.push('(p.name LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (categoryId && Number.isFinite(categoryId)) {
      conditions.push('p.category_id = ?');
      params.push(categoryId);
    }

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT p.id, p.sku, p.barcode, p.name, p.category_id AS categoryId,
              c.name AS categoryName, p.unit_id AS unitId, u.abbreviation AS unitAbbreviation,
              p.image_url AS imageUrl, p.selling_price AS sellingPrice,
              p.stock, p.minimum_stock AS minimumStock
       FROM products p
       INNER JOIN categories c ON c.id = p.category_id
       INNER JOIN units u ON u.id = p.unit_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY p.name ASC
       LIMIT 100`,
      params,
    );

    res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

export default router;
