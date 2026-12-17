import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { z } from 'zod';
import type { RowDataPacket } from 'mysql2/promise';
import { pool } from '../config/database.js';
import { env } from '../config/env.js';
import { authenticate } from '../middlewares/auth.js';
import { validateBody } from '../middlewares/validate.js';
import { Errors } from '../utils/errors.js';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.nodeEnv === 'test',
  message: {
    code: 'TOO_MANY_REQUESTS',
    message: 'Terlalu banyak percobaan login. Silakan coba lagi nanti.',
  },
});

const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Username atau email wajib diisi').optional(),
  username: z.string().trim().min(1).optional(),
  email: z.string().trim().min(1).optional(),
  password: z.string().min(1, 'Password wajib diisi'),
});

router.post('/login', loginLimiter, validateBody(loginSchema), async (req, res, next) => {
  try {
    const { identifier, username, email, password } = req.body as z.infer<typeof loginSchema>;
    const loginId = identifier || username || email;
    if (!loginId) {
      throw Errors.badRequest('Username atau email wajib diisi.');
    }

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT u.id, u.name, u.username, u.email, u.password_hash, u.is_active, r.name AS role
       FROM users u
       INNER JOIN roles r ON r.id = u.role_id
       WHERE u.username = ? OR u.email = ?
       LIMIT 1`,
      [loginId, loginId],
    );

    if (rows.length === 0) {
      throw Errors.unauthorized('Username/email atau password salah.');
    }

    const userRow = rows[0];
    if (!userRow.is_active) {
      throw Errors.forbidden('Akun Anda dinonaktifkan. Hubungi owner.');
    }

    const passwordValid = await bcrypt.compare(password, String(userRow.password_hash));
    if (!passwordValid) {
      throw Errors.unauthorized('Username/email atau password salah.');
    }

    await pool.execute('UPDATE users SET last_login_at = NOW() WHERE id = ?', [userRow.id]);

    const signOptions: SignOptions = {
      expiresIn: env.jwtExpiresIn as SignOptions['expiresIn'],
    };
    const token = jwt.sign(
      { sub: String(userRow.id), role: String(userRow.role) },
      env.jwtSecret,
      signOptions,
    );

    res.json({
      data: {
        token,
        user: {
          id: Number(userRow.id),
          name: String(userRow.name),
          username: String(userRow.username),
          email: String(userRow.email),
          role: String(userRow.role),
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', authenticate, (_req, res) => {
  res.json({ message: 'Logout berhasil.' });
});

router.get('/me', authenticate, (req, res) => {
  res.json({ data: req.user });
});

export default router;
