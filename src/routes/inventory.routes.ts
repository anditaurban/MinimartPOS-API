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

const router = Router();
router.use(authenticate);

const createAdjustmentSchema = z.object({
  reason: z.enum(['rusak', 'hilang', 'koreksi', 'kedaluwarsa', 'lainnya']),
  notes: z.string().trim().max(255).optional().default(''),
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        qtyChange: z.number().int().refine((v) => v !== 0, 'qtyChange tidak boleh 0.'),
      }),
    )
    .min(1, 'Minimal satu item penyesuaian stok.'),
});

router.get('/stock', authorize('owner', 'admin', 'staff'), async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const lowStock = req.query.low_stock === 'true';

    const conditions = ['p.is_active = 1'];
    const params: unknown[] = [];
    if (search) {
      conditions.push('(p.name LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (lowStock) {
      conditions.push('p.stock <= p.minimum_stock');
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    const [countRows] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS total FROM products p ${whereClause}`,
      params,
    );
    const total = Number(countRows[0].total);

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT p.id, p.sku, p.barcode, p.name, c.name AS categoryName,
              u.abbreviation AS unitAbbreviation, p.stock, p.minimum_stock AS minimumStock,
              p.cost_price AS costPrice
       FROM products p
       INNER JOIN categories c ON c.id = p.category_id
       INNER JOIN units u ON u.id = p.unit_id
       ${whereClause}
       ORDER BY p.name ASC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );

    res.json({ data: rows, meta: buildMeta(page, limit, total) });
  } catch (err) {
    next(err);
  }
});

router.get('/movements', authorize('owner', 'admin', 'staff'), async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const productId = req.query.product_id ? Number(req.query.product_id) : null;
    const movementType =
      typeof req.query.movement_type === 'string' ? req.query.movement_type : '';

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (productId && Number.isFinite(productId)) {
      conditions.push('sm.product_id = ?');
      params.push(productId);
    }
    if (movementType) {
      conditions.push('sm.movement_type = ?');
      params.push(movementType);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const [countRows] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS total FROM stock_movements sm ${whereClause}`,
      params,
    );
    const total = Number(countRows[0].total);

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT sm.id, sm.product_id AS productId, p.name AS productName, p.sku,
              sm.movement_type AS movementType, sm.qty_change AS qtyChange,
              sm.stock_before AS stockBefore, sm.stock_after AS stockAfter,
              sm.reference_type AS referenceType, sm.reference_id AS referenceId,
              sm.reason, u.name AS createdBy, sm.created_at AS createdAt
       FROM stock_movements sm
       INNER JOIN products p ON p.id = sm.product_id
       INNER JOIN users u ON u.id = sm.created_by
       ${whereClause}
       ORDER BY sm.created_at DESC, sm.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );

    res.json({ data: rows, meta: buildMeta(page, limit, total) });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/adjustments',
  authorize('owner', 'admin', 'staff'),
  validateBody(createAdjustmentSchema),
  async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof createAdjustmentSchema>;

      const adjId = await withTransaction(async (conn) => {
        const adjNumber = await generateDocumentNumber(
          conn,
          'ADJ',
          'stock_adjustments',
          'adjustment_number',
        );

        const [resHeader] = await conn.execute<ResultSetHeader>(
          `INSERT INTO stock_adjustments (adjustment_number, status, reason, notes, created_by)
           VALUES (?, 'draft', ?, ?, ?)`,
          [adjNumber, body.reason, body.notes || null, req.user!.id],
        );
        const createdId = resHeader.insertId;

        for (const item of body.items) {
          const [prodRows] = await conn.query<RowDataPacket[]>(
            'SELECT id, name, stock FROM products WHERE id = ? LIMIT 1',
            [item.productId],
          );
          if (prodRows.length === 0) {
            throw Errors.notFound(`Produk ID ${item.productId} tidak ditemukan.`);
          }
          const stockBefore = Number(prodRows[0].stock);
          const stockAfter = stockBefore + item.qtyChange;
          if (stockAfter < 0) {
            throw Errors.unprocessable(
              `Penyesuaian menyebabkan stok '${prodRows[0].name}' menjadi negatif.`,
              { productId: item.productId, stockBefore, qtyChange: item.qtyChange },
            );
          }

          await conn.execute(
            `INSERT INTO stock_adjustment_items (adjustment_id, product_id, qty_change, stock_before, stock_after)
             VALUES (?, ?, ?, ?, ?)`,
            [createdId, item.productId, item.qtyChange, stockBefore, stockAfter],
          );
        }

        return createdId;
      });

      const [adjRows] = await pool.query<RowDataPacket[]>(
        `SELECT id, adjustment_number AS adjustmentNumber, status, reason, notes, created_at AS createdAt
         FROM stock_adjustments WHERE id = ?`,
        [adjId],
      );
      const [itemRows] = await pool.query<RowDataPacket[]>(
        `SELECT sai.id, sai.product_id AS productId, p.name AS productName, p.sku,
                sai.qty_change AS qtyChange, sai.stock_before AS stockBefore, sai.stock_after AS stockAfter
         FROM stock_adjustment_items sai
         INNER JOIN products p ON p.id = sai.product_id
         WHERE sai.adjustment_id = ?`,
        [adjId],
      );

      res.status(201).json({ data: { ...adjRows[0], items: itemRows } });
    } catch (err) {
      next(err);
    }
  },
);

router.get('/adjustments/:id', authorize('owner', 'admin', 'staff'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) throw Errors.badRequest('ID penyesuaian tidak valid.');

    const [adjRows] = await pool.query<RowDataPacket[]>(
      `SELECT sa.id, sa.adjustment_number AS adjustmentNumber, sa.status, sa.reason, sa.notes,
              u.name AS createdByName, sa.confirmed_at AS confirmedAt, sa.created_at AS createdAt
       FROM stock_adjustments sa
       INNER JOIN users u ON u.id = sa.created_by
       WHERE sa.id = ? LIMIT 1`,
      [id],
    );
    if (adjRows.length === 0) throw Errors.notFound('Penyesuaian stok tidak ditemukan.');

    const [itemRows] = await pool.query<RowDataPacket[]>(
      `SELECT sai.id, sai.product_id AS productId, p.name AS productName, p.sku,
              sai.qty_change AS qtyChange, sai.stock_before AS stockBefore, sai.stock_after AS stockAfter
       FROM stock_adjustment_items sai
       INNER JOIN products p ON p.id = sai.product_id
       WHERE sai.adjustment_id = ?`,
      [id],
    );

    res.json({ data: { ...adjRows[0], items: itemRows } });
  } catch (err) {
    next(err);
  }
});

router.post('/adjustments/:id/confirm', authorize('owner', 'admin', 'staff'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) throw Errors.badRequest('ID penyesuaian tidak valid.');

    await withTransaction(async (conn) => {
      const [adjRows] = await conn.query<RowDataPacket[]>(
        'SELECT * FROM stock_adjustments WHERE id = ? FOR UPDATE',
        [id],
      );
      if (adjRows.length === 0) throw Errors.notFound('Penyesuaian stok tidak ditemukan.');
      const adj = adjRows[0];
      if (adj.status !== 'draft') {
        throw Errors.conflict(`Penyesuaian stok sudah berstatus '${adj.status}'.`);
      }

      const [items] = await conn.query<RowDataPacket[]>(
        'SELECT * FROM stock_adjustment_items WHERE adjustment_id = ?',
        [id],
      );
      if (items.length === 0) throw Errors.unprocessable('Penyesuaian stok tidak memiliki item.');

      for (const item of items) {
        const [prodRows] = await conn.query<RowDataPacket[]>(
          'SELECT id, name, stock FROM products WHERE id = ? FOR UPDATE',
          [item.product_id],
        );
        if (prodRows.length === 0) throw Errors.notFound('Produk tidak ditemukan.');

        const stockBefore = Number(prodRows[0].stock);
        const qtyChange = Number(item.qty_change);
        const stockAfter = stockBefore + qtyChange;

        if (stockAfter < 0) {
          throw Errors.conflict(
            `Stok '${prodRows[0].name}' tidak mencukupi untuk penyesuaian keluar.`,
            { productId: item.product_id, stockBefore, qtyChange },
            'INSUFFICIENT_STOCK',
          );
        }

        await conn.execute('UPDATE products SET stock = ? WHERE id = ?', [
          stockAfter,
          item.product_id,
        ]);

        await conn.execute(
          'UPDATE stock_adjustment_items SET stock_before = ?, stock_after = ? WHERE id = ?',
          [stockBefore, stockAfter, item.id],
        );

        const movementType = qtyChange > 0 ? 'adjustment_in' : 'adjustment_out';
        await conn.execute(
          `INSERT INTO stock_movements (product_id, movement_type, qty_change, stock_before, stock_after, reference_type, reference_id, reason, created_by)
           VALUES (?, ?, ?, ?, ?, 'stock_adjustment', ?, ?, ?)`,
          [
            item.product_id,
            movementType,
            qtyChange,
            stockBefore,
            stockAfter,
            id,
            `${adj.reason}${adj.notes ? `: ${adj.notes}` : ''}`,
            req.user!.id,
          ],
        );
      }

      await conn.execute(
        `UPDATE stock_adjustments
         SET status = 'confirmed', confirmed_by = ?, confirmed_at = NOW()
         WHERE id = ?`,
        [req.user!.id, id],
      );

      await recordAuditLog(conn, {
        userId: req.user!.id,
        action: 'STOCK_ADJUSTMENT_CONFIRM',
        entityType: 'stock_adjustment',
        entityId: id,
        metadata: {
          adjustmentNumber: adj.adjustment_number,
          reason: adj.reason,
          itemCount: items.length,
        },
      });
    });

    const [updated] = await pool.query<RowDataPacket[]>(
      `SELECT id, adjustment_number AS adjustmentNumber, status, reason, notes, confirmed_at AS confirmedAt
       FROM stock_adjustments WHERE id = ?`,
      [id],
    );
    res.json({ data: updated[0] });
  } catch (err) {
    next(err);
  }
});

export default router;
