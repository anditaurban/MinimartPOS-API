import { Router } from 'express';
import { z } from 'zod';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../config/database.js';
import { authenticate, authorize } from '../middlewares/auth.js';
import { validateBody } from '../middlewares/validate.js';
import { Errors } from '../utils/errors.js';
import { parsePagination, buildMeta } from '../utils/pagination.js';

const router = Router();
router.use(authenticate);

const createSupplierSchema = z.object({
  name: z.string().trim().min(1).max(150),
  contactName: z.string().trim().max(120).optional().default(''),
  phone: z.string().trim().max(40).optional().default(''),
  email: z.string().trim().email().max(150).or(z.literal('')).optional().default(''),
  address: z.string().trim().max(500).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
  isActive: z.boolean().optional().default(true),
});

const updateSupplierSchema = createSupplierSchema.partial();

router.get('/', authorize('owner', 'admin', 'staff'), async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const conditions: string[] = [];
    const params: unknown[] = [];
    if (search) {
      conditions.push('(name LIKE ? OR contact_name LIKE ? OR phone LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const [countRows] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS total FROM suppliers ${whereClause}`,
      params,
    );
    const total = Number(countRows[0].total);

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT id, name, contact_name AS contactName, phone, email, address, notes, is_active AS isActive
       FROM suppliers ${whereClause}
       ORDER BY name ASC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );

    res.json({
      data: rows.map((r) => ({ ...r, isActive: Boolean(r.isActive) })),
      meta: buildMeta(page, limit, total),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', authorize('owner', 'admin'), validateBody(createSupplierSchema), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof createSupplierSchema>;
    const [result] = await pool.execute<ResultSetHeader>(
      `INSERT INTO suppliers (name, contact_name, phone, email, address, notes, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        body.name,
        body.contactName || null,
        body.phone || null,
        body.email || null,
        body.address || null,
        body.notes || null,
        body.isActive ? 1 : 0,
      ],
    );

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT id, name, contact_name AS contactName, phone, email, address, notes, is_active AS isActive
       FROM suppliers WHERE id = ?`,
      [result.insertId],
    );
    res.status(201).json({ data: { ...rows[0], isActive: Boolean(rows[0].isActive) } });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', authorize('owner', 'admin'), validateBody(updateSupplierSchema), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) throw Errors.badRequest('ID supplier tidak valid.');
    const body = req.body as z.infer<typeof updateSupplierSchema>;

    const [existing] = await pool.query<RowDataPacket[]>(
      'SELECT id FROM suppliers WHERE id = ? LIMIT 1',
      [id],
    );
    if (existing.length === 0) throw Errors.notFound('Supplier tidak ditemukan.');

    const updates: string[] = [];
    const params: (string | number | null)[] = [];
    if (body.name !== undefined) { updates.push('name = ?'); params.push(body.name); }
    if (body.contactName !== undefined) { updates.push('contact_name = ?'); params.push(body.contactName || null); }
    if (body.phone !== undefined) { updates.push('phone = ?'); params.push(body.phone || null); }
    if (body.email !== undefined) { updates.push('email = ?'); params.push(body.email || null); }
    if (body.address !== undefined) { updates.push('address = ?'); params.push(body.address || null); }
    if (body.notes !== undefined) { updates.push('notes = ?'); params.push(body.notes || null); }
    if (body.isActive !== undefined) { updates.push('is_active = ?'); params.push(body.isActive ? 1 : 0); }

    if (updates.length > 0) {
      await pool.execute(`UPDATE suppliers SET ${updates.join(', ')} WHERE id = ?`, [
        ...params,
        id,
      ]);
    }

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT id, name, contact_name AS contactName, phone, email, address, notes, is_active AS isActive
       FROM suppliers WHERE id = ?`,
      [id],
    );
    res.json({ data: { ...rows[0], isActive: Boolean(rows[0].isActive) } });
  } catch (err) {
    next(err);
  }
});

export default router;
