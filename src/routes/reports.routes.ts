import { Router } from 'express';
import type { RowDataPacket } from 'mysql2/promise';
import { pool } from '../config/database.js';
import { authenticate, authorize } from '../middlewares/auth.js';

const router = Router();
router.use(authenticate);
router.use(authorize('owner', 'admin'));

function buildDateFilter(from?: unknown, to?: unknown, column = 's.sold_at') {
  const conditions = ["s.status = 'completed'"];
  const params: unknown[] = [];
  if (typeof from === 'string' && from) {
    conditions.push(`DATE(${column}) >= ?`);
    params.push(from);
  }
  if (typeof to === 'string' && to) {
    conditions.push(`DATE(${column}) <= ?`);
    params.push(to);
  }
  return { whereClause: `WHERE ${conditions.join(' AND ')}`, params };
}

router.get('/sales', async (req, res, next) => {
  try {
    const { whereClause, params } = buildDateFilter(req.query.from, req.query.to);

    const [summaryRows] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS transactionCount,
              COALESCE(SUM(s.subtotal), 0) AS grossSubtotal,
              COALESCE(SUM(s.item_discount_total + s.discount), 0) AS totalDiscount,
              COALESCE(SUM(s.total), 0) AS netRevenue
       FROM sales s ${whereClause}`,
      params,
    );

    const [costRows] = await pool.query<RowDataPacket[]>(
      `SELECT COALESCE(SUM(si.cost_price_snapshot * si.qty), 0) AS totalCost
       FROM sale_items si
       INNER JOIN sales s ON s.id = si.sale_id
       ${whereClause}`,
      params,
    );

    const [paymentRows] = await pool.query<RowDataPacket[]>(
      `SELECT p.method, COUNT(*) AS count, COALESCE(SUM(s.total), 0) AS totalAmount
       FROM payments p
       INNER JOIN sales s ON s.id = p.sale_id
       ${whereClause}
       GROUP BY p.method`,
      params,
    );

    const netRevenue = Number(summaryRows[0].netRevenue);
    const totalCost = Number(costRows[0].totalCost);

    res.json({
      data: {
        transactionCount: Number(summaryRows[0].transactionCount),
        grossSubtotal: Number(summaryRows[0].grossSubtotal),
        totalDiscount: Number(summaryRows[0].totalDiscount),
        netRevenue,
        estimatedGrossProfit: Math.max(0, netRevenue - totalCost),
        paymentBreakdown: paymentRows,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/products', async (req, res, next) => {
  try {
    const { whereClause, params } = buildDateFilter(req.query.from, req.query.to);

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT si.product_id AS productId,
              MAX(si.product_name_snapshot) AS productName,
              MAX(si.sku_snapshot) AS sku,
              SUM(si.qty) AS totalQtySold,
              COALESCE(SUM(si.line_total), 0) AS totalRevenue,
              COALESCE(SUM(si.line_total - (si.cost_price_snapshot * si.qty)), 0) AS estimatedProfit
       FROM sale_items si
       INNER JOIN sales s ON s.id = si.sale_id
       ${whereClause}
       GROUP BY si.product_id
       ORDER BY totalQtySold DESC
       LIMIT 50`,
      params,
    );

    res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/inventory', async (_req, res, next) => {
  try {
    const [summaryRows] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS totalActiveProducts,
              COALESCE(SUM(stock), 0) AS totalStockUnits,
              COALESCE(SUM(stock * cost_price), 0) AS totalInventoryValue,
              SUM(CASE WHEN stock <= minimum_stock THEN 1 ELSE 0 END) AS lowStockCount,
              SUM(CASE WHEN stock = 0 THEN 1 ELSE 0 END) AS outOfStockCount
       FROM products
       WHERE is_active = 1`,
    );

    const [lowStockItems] = await pool.query<RowDataPacket[]>(
      `SELECT id, sku, name, stock, minimum_stock AS minimumStock, cost_price AS costPrice
       FROM products
       WHERE is_active = 1 AND stock <= minimum_stock
       ORDER BY stock ASC, name ASC`,
    );

    res.json({
      data: {
        summary: summaryRows[0],
        lowStockItems,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
