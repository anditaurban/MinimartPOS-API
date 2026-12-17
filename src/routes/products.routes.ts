import { Router } from 'express';
import { z } from 'zod';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool, withTransaction } from '../config/database.js';
import { authenticate, authorize } from '../middlewares/auth.js';
import { validateBody } from '../middlewares/validate.js';
import { Errors } from '../utils/errors.js';
import { parsePagination, buildMeta } from '../utils/pagination.js';
import { recordAuditLog } from '../utils/audit.js';
import { getStoreSettings } from './settings.routes.js';

const router = Router();
router.use(authenticate);

const createProductSchema = z.object({
  sku: z.string().trim().min(1).max(64),
  barcode: z.string().trim().max(64).nullable().optional(),
  name: z.string().trim().min(1).max(180),
  categoryId: z.number().int().positive(),
  unitId: z.number().int().positive(),
  imageUrl: z.string().trim().max(500).nullable().optional(),
  costPrice: z.number().min(0),
  sellingPrice: z.number().min(0),
  stock: z.number().int().min(0).optional().default(0),
  minimumStock: z.number().int().min(0).optional().default(0),
  isActive: z.boolean().optional().default(true),
  confirmNegativeMargin: z.boolean().optional().default(false),
});

const updateProductSchema = z.object({
  sku: z.string().trim().min(1).max(64).optional(),
  barcode: z.string().trim().max(64).nullable().optional(),
  name: z.string().trim().min(1).max(180).optional(),
  categoryId: z.number().int().positive().optional(),
  unitId: z.number().int().positive().optional(),
  imageUrl: z.string().trim().max(500).nullable().optional(),
  costPrice: z.number().min(0).optional(),
  sellingPrice: z.number().min(0).optional(),
  minimumStock: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
  confirmNegativeMargin: z.boolean().optional().default(false),
});

const statusSchema = z.object({
  isActive: z.boolean(),
});

router.get('/', async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const categoryId = req.query.category_id ? Number(req.query.category_id) : null;
    const isActiveParam = req.query.is_active;
    const lowStock = req.query.low_stock === 'true';

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (search) {
      conditions.push('(p.name LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (categoryId && Number.isFinite(categoryId)) {
      conditions.push('p.category_id = ?');
      params.push(categoryId);
    }
    if (isActiveParam === 'true' || isActiveParam === '1') {
      conditions.push('p.is_active = 1');
    } else if (isActiveParam === 'false' || isActiveParam === '0') {
      conditions.push('p.is_active = 0');
    }
    if (lowStock) {
      conditions.push('p.stock <= p.minimum_stock AND p.is_active = 1');
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const [countRows] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS total FROM products p ${whereClause}`,
      params,
    );
    const total = Number(countRows[0].total);

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT p.id, p.sku, p.barcode, p.name, p.category_id AS categoryId,
              c.name AS categoryName, p.unit_id AS unitId, u.abbreviation AS unitAbbreviation,
              p.image_url AS imageUrl, p.cost_price AS costPrice, p.selling_price AS sellingPrice,
              p.stock, p.minimum_stock AS minimumStock, p.is_active AS isActive,
              EXISTS(SELECT 1 FROM sale_items si WHERE si.product_id = p.id LIMIT 1) AS hasTransactions
       FROM products p
       INNER JOIN categories c ON c.id = p.category_id
       INNER JOIN units u ON u.id = p.unit_id
       ${whereClause}
       ORDER BY p.name ASC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );

    res.json({
      data: rows.map((r) => ({
        ...r,
        isActive: Boolean(r.isActive),
        hasTransactions: Boolean(r.hasTransactions),
      })),
      meta: buildMeta(page, limit, total),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) throw Errors.badRequest('ID produk tidak valid.');

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT p.id, p.sku, p.barcode, p.name, p.category_id AS categoryId,
              c.name AS categoryName, p.unit_id AS unitId, u.name AS unitName, u.abbreviation AS unitAbbreviation,
              p.image_url AS imageUrl, p.cost_price AS costPrice, p.selling_price AS sellingPrice,
              p.stock, p.minimum_stock AS minimumStock, p.is_active AS isActive,
              EXISTS(SELECT 1 FROM sale_items si WHERE si.product_id = p.id LIMIT 1) AS hasTransactions
       FROM products p
       INNER JOIN categories c ON c.id = p.category_id
       INNER JOIN units u ON u.id = p.unit_id
       WHERE p.id = ? LIMIT 1`,
      [id],
    );
    if (rows.length === 0) throw Errors.notFound('Produk tidak ditemukan.');

    res.json({
      data: {
        ...rows[0],
        isActive: Boolean(rows[0].isActive),
        hasTransactions: Boolean(rows[0].hasTransactions),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', authorize('owner', 'admin'), validateBody(createProductSchema), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof createProductSchema>;
    if (body.sellingPrice < body.costPrice) {
      const settings = await getStoreSettings();
      if (!settings.allowNegativeMarginWithWarning || !body.confirmNegativeMargin) {
        throw Errors.unprocessable(
          'Harga jual lebih rendah dari harga modal. Diperlukan izin pengaturan toko dan konfirmasi.',
        );
      }
    }

    const barcodeVal = body.barcode && body.barcode.length > 0 ? body.barcode : null;
    const [result] = await pool.execute<ResultSetHeader>(
      `INSERT INTO products (category_id, unit_id, sku, barcode, name, image_url, cost_price, selling_price, stock, minimum_stock, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        body.categoryId,
        body.unitId,
        body.sku,
        barcodeVal,
        body.name,
        body.imageUrl || null,
        body.costPrice,
        body.sellingPrice,
        body.stock,
        body.minimumStock,
        body.isActive ? 1 : 0,
      ],
    );

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT id, sku, barcode, name, category_id AS categoryId, unit_id AS unitId,
              cost_price AS costPrice, selling_price AS sellingPrice, stock, minimum_stock AS minimumStock,
              is_active AS isActive
       FROM products WHERE id = ?`,
      [result.insertId],
    );

    res.status(201).json({ data: { ...rows[0], isActive: Boolean(rows[0].isActive) } });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', authorize('owner', 'admin'), validateBody(updateProductSchema), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) throw Errors.badRequest('ID produk tidak valid.');
    const body = req.body as z.infer<typeof updateProductSchema>;

    await withTransaction(async (conn) => {
      const [existing] = await conn.query<RowDataPacket[]>(
        'SELECT * FROM products WHERE id = ? FOR UPDATE',
        [id],
      );
      if (existing.length === 0) throw Errors.notFound('Produk tidak ditemukan.');
      const cur = existing[0];

      const nextCost = body.costPrice ?? Number(cur.cost_price);
      const nextSelling = body.sellingPrice ?? Number(cur.selling_price);
      if (nextSelling < nextCost) {
        const settings = await getStoreSettings();
        if (!settings.allowNegativeMarginWithWarning || !body.confirmNegativeMargin) {
          throw Errors.unprocessable(
            'Harga jual lebih rendah dari harga modal.',
          );
        }
      }

      const updates: string[] = [];
      const params: (string | number | null)[] = [];

      if (body.sku !== undefined) { updates.push('sku = ?'); params.push(body.sku); }
      if (body.barcode !== undefined) {
        updates.push('barcode = ?');
        params.push(body.barcode && body.barcode.length > 0 ? body.barcode : null);
      }
      if (body.name !== undefined) { updates.push('name = ?'); params.push(body.name); }
      if (body.categoryId !== undefined) { updates.push('category_id = ?'); params.push(body.categoryId); }
      if (body.unitId !== undefined) { updates.push('unit_id = ?'); params.push(body.unitId); }
      if (body.imageUrl !== undefined) { updates.push('image_url = ?'); params.push(body.imageUrl || null); }
      if (body.costPrice !== undefined) { updates.push('cost_price = ?'); params.push(body.costPrice); }
      if (body.sellingPrice !== undefined) { updates.push('selling_price = ?'); params.push(body.sellingPrice); }
      if (body.minimumStock !== undefined) { updates.push('minimum_stock = ?'); params.push(body.minimumStock); }
      if (body.isActive !== undefined) { updates.push('is_active = ?'); params.push(body.isActive ? 1 : 0); }

      if (updates.length > 0) {
        await conn.execute(`UPDATE products SET ${updates.join(', ')} WHERE id = ?`, [
          ...params,
          id,
        ]);
      }

      const priceChanged =
        (body.costPrice !== undefined && body.costPrice !== Number(cur.cost_price)) ||
        (body.sellingPrice !== undefined && body.sellingPrice !== Number(cur.selling_price));

      if (priceChanged) {
        await recordAuditLog(conn, {
          userId: req.user!.id,
          action: 'PRODUCT_PRICE_UPDATE',
          entityType: 'product',
          entityId: id,
          metadata: {
            sku: body.sku ?? cur.sku,
            before: { costPrice: Number(cur.cost_price), sellingPrice: Number(cur.selling_price) },
            after: { costPrice: nextCost, sellingPrice: nextSelling },
          },
        });
      }
    });

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT id, sku, barcode, name, category_id AS categoryId, unit_id AS unitId,
              cost_price AS costPrice, selling_price AS sellingPrice, stock, minimum_stock AS minimumStock,
              is_active AS isActive
       FROM products WHERE id = ?`,
      [id],
    );

    res.json({ data: { ...rows[0], isActive: Boolean(rows[0].isActive) } });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/status', authorize('owner', 'admin'), validateBody(statusSchema), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) throw Errors.badRequest('ID produk tidak valid.');
    const { isActive } = req.body as z.infer<typeof statusSchema>;

    const [result] = await pool.execute<ResultSetHeader>(
      'UPDATE products SET is_active = ? WHERE id = ?',
      [isActive ? 1 : 0, id],
    );
    if (result.affectedRows === 0) throw Errors.notFound('Produk tidak ditemukan.');

    res.json({ data: { id, isActive } });
  } catch (err) {
    next(err);
  }
});

export default router;
