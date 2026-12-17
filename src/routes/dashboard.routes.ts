import { Router } from 'express';
import type { RowDataPacket } from 'mysql2/promise';
import { pool } from '../config/database.js';
import { authenticate, authorize } from '../middlewares/auth.js';

const router = Router();
router.use(authenticate);

router.get('/summary', authorize('owner', 'admin'), async (req, res, next) => {
  try {
    const period = req.query.period === '7d' ? '7d' : req.query.period === '30d' ? '30d' : 'today';
    const dateFilter =
      period === 'today'
        ? 'DATE(s.sold_at) = CURDATE()'
        : period === '7d'
          ? 's.sold_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)'
          : 's.sold_at >= DATE_SUB(CURDATE(), INTERVAL 29 DAY)';

    const [salesRows] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS transactionCount,
              COALESCE(SUM(s.total), 0) AS revenue
       FROM sales s
       WHERE s.status = 'completed' AND ${dateFilter}`,
    );

    const [costRows] = await pool.query<RowDataPacket[]>(
      `SELECT COALESCE(SUM(si.cost_price_snapshot * si.qty), 0) AS totalCost
       FROM sale_items si
       INNER JOIN sales s ON s.id = si.sale_id
       WHERE s.status = 'completed' AND ${dateFilter}`,
    );

    const [lowStockRows] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS lowStockCount
       FROM products
       WHERE is_active = 1 AND stock <= minimum_stock`,
    );

    const revenue = Number(salesRows[0].revenue);
    const totalCost = Number(costRows[0].totalCost);

    res.json({
      data: {
        period,
        revenue,
        transactionCount: Number(salesRows[0].transactionCount),
        estimatedGrossProfit: Math.max(0, revenue - totalCost),
        lowStockCount: Number(lowStockRows[0].lowStockCount),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/sales-chart', authorize('owner', 'admin'), async (req, res, next) => {
  try {
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from : null;
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to : null;

    const conditions = ["status = 'completed'"];
    const params: unknown[] = [];

    if (from) {
      conditions.push('DATE(sold_at) >= ?');
      params.push(from);
    } else {
      conditions.push('sold_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)');
    }
    if (to) {
      conditions.push('DATE(sold_at) <= ?');
      params.push(to);
    }

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT DATE_FORMAT(sold_at, '%Y-%m-%d') AS date,
              COUNT(*) AS transactions,
              COALESCE(SUM(total), 0) AS revenue
       FROM sales
       WHERE ${conditions.join(' AND ')}
       GROUP BY DATE_FORMAT(sold_at, '%Y-%m-%d')
       ORDER BY date ASC`,
      params,
    );

    res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/low-stock', authorize('owner', 'admin', 'staff'), async (_req, res, next) => {
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT p.id, p.sku, p.name, p.stock, p.minimum_stock AS minimumStock,
              c.name AS categoryName, u.abbreviation AS unitAbbreviation
       FROM products p
       INNER JOIN categories c ON c.id = p.category_id
       INNER JOIN units u ON u.id = p.unit_id
       WHERE p.is_active = 1 AND p.stock <= p.minimum_stock
       ORDER BY (p.minimum_stock - p.stock) DESC, p.name ASC
       LIMIT 20`,
    );
    res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

export default router;
