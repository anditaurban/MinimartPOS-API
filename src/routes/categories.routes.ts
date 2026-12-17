import { Router } from 'express';
import { z } from 'zod';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../config/database.js';
import { authenticate, authorize } from '../middlewares/auth.js';
import { validateBody } from '../middlewares/validate.js';
import { Errors } from '../utils/errors.js';

const router = Router();
router.use(authenticate);

const createCategorySchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(255).optional().default(''),
  isActive: z.boolean().optional().default(true),
});

const updateCategorySchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  description: z.string().trim().max(255).optional(),
  isActive: z.boolean().optional(),
});

router.get('/', async (_req, res, next) => {
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT id, name, description, is_active AS isActive, created_at AS createdAt
       FROM categories ORDER BY name ASC`,
    );
    res.json({
      data: rows.map((r) => ({ ...r, isActive: Boolean(r.isActive) })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', authorize('owner', 'admin'), validateBody(createCategorySchema), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof createCategorySchema>;
    const [result] = await pool.execute<ResultSetHeader>(
      'INSERT INTO categories (name, description, is_active) VALUES (?, ?, ?)',
      [body.name, body.description || null, body.isActive ? 1 : 0],
    );
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT id, name, description, is_active AS isActive FROM categories WHERE id = ?',
      [result.insertId],
    );
    res.status(201).json({ data: { ...rows[0], isActive: Boolean(rows[0].isActive) } });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', authorize('owner', 'admin'), validateBody(updateCategorySchema), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) throw Errors.badRequest('ID kategori tidak valid.');
    const body = req.body as z.infer<typeof updateCategorySchema>;

    const [existing] = await pool.query<RowDataPacket[]>(
      'SELECT id FROM categories WHERE id = ? LIMIT 1',
      [id],
    );
    if (existing.length === 0) throw Errors.notFound('Kategori tidak ditemukan.');

    const updates: string[] = [];
    const params: (string | number | null)[] = [];
    if (body.name !== undefined) {
      updates.push('name = ?');
      params.push(body.name);
    }
    if (body.description !== undefined) {
      updates.push('description = ?');
      params.push(body.description || null);
    }
    if (body.isActive !== undefined) {
      updates.push('is_active = ?');
      params.push(body.isActive ? 1 : 0);
    }

    if (updates.length > 0) {
      await pool.execute(`UPDATE categories SET ${updates.join(', ')} WHERE id = ?`, [
        ...params,
        id,
      ]);
    }

    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT id, name, description, is_active AS isActive FROM categories WHERE id = ?',
      [id],
    );
    res.json({ data: { ...rows[0], isActive: Boolean(rows[0].isActive) } });
  } catch (err) {
    next(err);
  }
});

export default router;
