import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import type { RowDataPacket } from 'mysql2/promise';
import { env } from './config/env.js';
import { pool } from './config/database.js';
import { authenticate } from './middlewares/auth.js';
import { errorHandler } from './middlewares/error-handler.js';

import authRoutes from './routes/auth.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import productsRoutes from './routes/products.routes.js';
import categoriesRoutes from './routes/categories.routes.js';
import posRoutes from './routes/pos.routes.js';
import salesRoutes from './routes/sales.routes.js';
import inventoryRoutes from './routes/inventory.routes.js';
import suppliersRoutes from './routes/suppliers.routes.js';
import purchasesRoutes from './routes/purchases.routes.js';
import reportsRoutes from './routes/reports.routes.js';
import usersRoutes from './routes/users.routes.js';
import settingsRoutes from './routes/settings.routes.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true);
          return;
        }
        const normalized = origin.replace(/\/+$/, '');
        if (env.corsOrigins.includes('*') || env.corsOrigins.includes(normalized)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/v1/health', async (_req, res, next) => {
    try {
      await pool.query('SELECT 1');
      res.json({ status: 'ok', database: 'connected' });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/v1/units', authenticate, async (_req, res, next) => {
    try {
      const [rows] = await pool.query<RowDataPacket[]>(
        'SELECT id, name, abbreviation FROM units ORDER BY name ASC',
      );
      res.json({ data: rows });
    } catch (err) {
      next(err);
    }
  });

  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/dashboard', dashboardRoutes);
  app.use('/api/v1/products', productsRoutes);
  app.use('/api/v1/categories', categoriesRoutes);
  app.use('/api/v1/pos', posRoutes);
  app.use('/api/v1/sales', salesRoutes);
  app.use('/api/v1/inventory', inventoryRoutes);
  app.use('/api/v1/suppliers', suppliersRoutes);
  app.use('/api/v1/purchases', purchasesRoutes);
  app.use('/api/v1/reports', reportsRoutes);
  app.use('/api/v1/users', usersRoutes);
  app.use('/api/v1/settings', settingsRoutes);

  app.use((_req, res) => {
    res.status(404).json({
      code: 'NOT_FOUND',
      message: 'Endpoint tidak ditemukan.',
    });
  });

  app.use(errorHandler);
  return app;
}
