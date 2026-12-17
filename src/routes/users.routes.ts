import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool, withTransaction } from '../config/database.js';
import { authenticate, authorize } from '../middlewares/auth.js';
import { validateBody } from '../middlewares/validate.js';
import { Errors } from '../utils/errors.js';
import { parsePagination, buildMeta } from '../utils/pagination.js';
import { recordAuditLog } from '../utils/audit.js';

const router = Router();
router.use(authenticate);

const createUserSchema = z.object({
  name: z.string().trim().min(2).max(120),
  username: z.string().trim().min(3).max(60),
  email: z.string().trim().email().max(150),
  password: z.string().min(6).max(100),
  role: z.enum(['owner', 'admin', 'kasir', 'staff']),
  isActive: z.boolean().optional().default(true),
});

const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().max(150).optional(),
  password: z.string().min(6).max(100).optional(),
  role: z.enum(['owner', 'admin', 'kasir', 'staff']).optional(),
  isActive: z.boolean().optional(),
});

router.get('/', authorize('owner', 'admin'), async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const conditions: string[] = [];
    const params: unknown[] = [];
    if (search) {
      conditions.push('(u.name LIKE ? OR u.username LIKE ? OR u.email LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const [countRows] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS total FROM users u ${whereClause}`,
      params,
    );
    const total = Number(countRows[0].total);

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT u.id, u.name, u.username, u.email, r.name AS role,
              u.is_active AS isActive, u.last_login_at AS lastLoginAt, u.created_at AS createdAt
       FROM users u
       INNER JOIN roles r ON r.id = u.role_id
       ${whereClause}
       ORDER BY u.id ASC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );

    res.json({
      data: rows.map((row) => ({ ...row, isActive: Boolean(row.isActive) })),
      meta: buildMeta(page, limit, total),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', authorize('owner'), validateBody(createUserSchema), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof createUserSchema>;
    const passwordHash = await bcrypt.hash(body.password, 10);

    const userId = await withTransaction(async (conn) => {
      const [roleRows] = await conn.query<RowDataPacket[]>(
        'SELECT id FROM roles WHERE name = ? LIMIT 1',
        [body.role],
      );
      if (roleRows.length === 0) {
        throw Errors.badRequest('Role tidak ditemukan.');
      }

      const [result] = await conn.execute<ResultSetHeader>(
        `INSERT INTO users (name, username, email, password_hash, role_id, is_active)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [body.name, body.username, body.email, passwordHash, roleRows[0].id, body.isActive ? 1 : 0],
      );

      await recordAuditLog(conn, {
        userId: req.user!.id,
        action: 'USER_CREATE',
        entityType: 'user',
        entityId: result.insertId,
        metadata: { username: body.username, role: body.role },
      });

      return result.insertId;
    });

    const [created] = await pool.query<RowDataPacket[]>(
      `SELECT u.id, u.name, u.username, u.email, r.name AS role,
              u.is_active AS isActive, u.last_login_at AS lastLoginAt
       FROM users u INNER JOIN roles r ON r.id = u.role_id WHERE u.id = ?`,
      [userId],
    );

    res.status(201).json({
      data: { ...created[0], isActive: Boolean(created[0].isActive) },
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', authorize('owner'), validateBody(updateUserSchema), async (req, res, next) => {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isFinite(targetId)) throw Errors.badRequest('ID user tidak valid.');
    const body = req.body as z.infer<typeof updateUserSchema>;

    await withTransaction(async (conn) => {
      const [existing] = await conn.query<RowDataPacket[]>(
        `SELECT u.id, u.name, u.email, u.is_active, u.role_id, r.name AS role
         FROM users u INNER JOIN roles r ON r.id = u.role_id WHERE u.id = ? FOR UPDATE`,
        [targetId],
      );
      if (existing.length === 0) throw Errors.notFound('Pengguna tidak ditemukan.');
      const current = existing[0];

      const updates: string[] = [];
      const params: (string | number | null)[] = [];

      if (body.name !== undefined) {
        updates.push('name = ?');
        params.push(body.name);
      }
      if (body.email !== undefined) {
        updates.push('email = ?');
        params.push(body.email);
      }
      if (body.password !== undefined) {
        updates.push('password_hash = ?');
        params.push(await bcrypt.hash(body.password, 10));
      }
      if (body.role !== undefined) {
        const [roleRows] = await conn.query<RowDataPacket[]>(
          'SELECT id FROM roles WHERE name = ? LIMIT 1',
          [body.role],
        );
        if (roleRows.length === 0) throw Errors.badRequest('Role tidak valid.');
        updates.push('role_id = ?');
        params.push(roleRows[0].id);
      }
      if (body.isActive !== undefined) {
        if (targetId === req.user!.id && !body.isActive) {
          throw Errors.unprocessable('Anda tidak dapat menonaktifkan akun Anda sendiri.');
        }
        updates.push('is_active = ?');
        params.push(body.isActive ? 1 : 0);
      }

      if (updates.length > 0) {
        await conn.execute(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, [
          ...params,
          targetId,
        ]);
      }

      if (body.role !== undefined || body.isActive !== undefined) {
        await recordAuditLog(conn, {
          userId: req.user!.id,
          action: 'USER_UPDATE',
          entityType: 'user',
          entityId: targetId,
          metadata: {
            before: { role: current.role, isActive: Boolean(current.is_active) },
            after: {
              role: body.role ?? current.role,
              isActive: body.isActive ?? Boolean(current.is_active),
            },
          },
        });
      }
    });

    const [updated] = await pool.query<RowDataPacket[]>(
      `SELECT u.id, u.name, u.username, u.email, r.name AS role,
              u.is_active AS isActive, u.last_login_at AS lastLoginAt
       FROM users u INNER JOIN roles r ON r.id = u.role_id WHERE u.id = ?`,
      [targetId],
    );

    res.json({
      data: { ...updated[0], isActive: Boolean(updated[0].isActive) },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
