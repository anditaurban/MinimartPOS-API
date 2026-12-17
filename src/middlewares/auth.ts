import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import type { RowDataPacket } from 'mysql2/promise';
import { env } from '../config/env.js';
import { pool } from '../config/database.js';
import type { AuthUser, Role } from '../types/pos.js';
import { Errors } from '../utils/errors.js';

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

interface JwtPayload {
  sub: string | number;
  role: Role;
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw Errors.unauthorized('Token autentikasi tidak ditemukan.');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw Errors.unauthorized('Token autentikasi kosong.');
    }

    let decoded: JwtPayload;
    try {
      decoded = jwt.verify(token, env.jwtSecret) as JwtPayload;
    } catch {
      throw Errors.unauthorized('Token tidak valid atau sudah kedaluwarsa.');
    }

    const userId = Number(decoded.sub);
    if (!Number.isFinite(userId)) {
      throw Errors.unauthorized('Token tidak valid.');
    }

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT u.id, u.name, u.username, u.email, u.is_active, r.name AS role
       FROM users u
       INNER JOIN roles r ON r.id = u.role_id
       WHERE u.id = ? LIMIT 1`,
      [userId],
    );

    if (rows.length === 0 || !rows[0].is_active) {
      throw Errors.unauthorized('Akun tidak aktif atau tidak ditemukan.');
    }

    req.user = {
      id: Number(rows[0].id),
      name: String(rows[0].name),
      username: String(rows[0].username),
      email: String(rows[0].email),
      role: rows[0].role as Role,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export function authorize(...allowedRoles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(Errors.unauthorized());
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(Errors.forbidden('Role Anda tidak memiliki akses ke resource ini.'));
      return;
    }
    next();
  };
}
