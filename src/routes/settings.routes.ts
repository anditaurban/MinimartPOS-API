import { Router } from 'express';
import { z } from 'zod';
import type { RowDataPacket } from 'mysql2/promise';
import { pool, withTransaction } from '../config/database.js';
import { authenticate, authorize } from '../middlewares/auth.js';
import { validateBody } from '../middlewares/validate.js';
import type { PaymentMethod, StoreSettings } from '../types/pos.js';
import { recordAuditLog } from '../utils/audit.js';

const router = Router();
router.use(authenticate);

export async function getStoreSettings(): Promise<StoreSettings> {
  const [rows] = await pool.query<RowDataPacket[]>(
    'SELECT setting_key, setting_value FROM settings',
  );
  const map = new Map<string, string>();
  for (const row of rows) {
    map.set(String(row.setting_key), String(row.setting_value));
  }

  let enabledPaymentMethods: PaymentMethod[] = ['cash', 'qris', 'debit', 'transfer'];
  const rawMethods = map.get('enabledPaymentMethods');
  if (rawMethods) {
    try {
      const parsed = JSON.parse(rawMethods);
      if (Array.isArray(parsed)) enabledPaymentMethods = parsed;
    } catch {
      // keep default
    }
  }

  return {
    storeName: map.get('storeName') || 'MinimartPOS',
    storeAddress: map.get('storeAddress') || '',
    storePhone: map.get('storePhone') || '',
    receiptFooter: map.get('receiptFooter') || '',
    maxDiscountPercentKasir: Number(map.get('maxDiscountPercentKasir') ?? 5),
    maxDiscountPercentAdmin: Number(map.get('maxDiscountPercentAdmin') ?? 20),
    allowNegativeMarginWithWarning:
      map.get('allowNegativeMarginWithWarning') === 'true',
    enabledPaymentMethods,
  };
}

const updateSettingsSchema = z.object({
  storeName: z.string().trim().min(1).max(120).optional(),
  storeAddress: z.string().trim().max(255).optional(),
  storePhone: z.string().trim().max(40).optional(),
  receiptFooter: z.string().trim().max(255).optional(),
  maxDiscountPercentKasir: z.number().min(0).max(100).optional(),
  maxDiscountPercentAdmin: z.number().min(0).max(100).optional(),
  allowNegativeMarginWithWarning: z.boolean().optional(),
  enabledPaymentMethods: z
    .array(z.enum(['cash', 'qris', 'debit', 'transfer']))
    .min(1)
    .optional(),
});

router.get('/', async (_req, res, next) => {
  try {
    const settings = await getStoreSettings();
    res.json({ data: settings });
  } catch (err) {
    next(err);
  }
});

router.patch('/', authorize('owner'), validateBody(updateSettingsSchema), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof updateSettingsSchema>;

    await withTransaction(async (conn) => {
      const entries: Array<[string, string]> = [];
      if (body.storeName !== undefined) entries.push(['storeName', body.storeName]);
      if (body.storeAddress !== undefined) entries.push(['storeAddress', body.storeAddress]);
      if (body.storePhone !== undefined) entries.push(['storePhone', body.storePhone]);
      if (body.receiptFooter !== undefined) entries.push(['receiptFooter', body.receiptFooter]);
      if (body.maxDiscountPercentKasir !== undefined) {
        entries.push(['maxDiscountPercentKasir', String(body.maxDiscountPercentKasir)]);
      }
      if (body.maxDiscountPercentAdmin !== undefined) {
        entries.push(['maxDiscountPercentAdmin', String(body.maxDiscountPercentAdmin)]);
      }
      if (body.allowNegativeMarginWithWarning !== undefined) {
        entries.push([
          'allowNegativeMarginWithWarning',
          String(body.allowNegativeMarginWithWarning),
        ]);
      }
      if (body.enabledPaymentMethods !== undefined) {
        entries.push([
          'enabledPaymentMethods',
          JSON.stringify(body.enabledPaymentMethods),
        ]);
      }

      for (const [key, value] of entries) {
        await conn.execute(
          `INSERT INTO settings (setting_key, setting_value, updated_by)
           VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by)`,
          [key, value, req.user!.id],
        );
      }

      await recordAuditLog(conn, {
        userId: req.user!.id,
        action: 'SETTINGS_UPDATE',
        entityType: 'settings',
        entityId: null,
        metadata: { updatedKeys: entries.map(([k]) => k) },
      });
    });

    const settings = await getStoreSettings();
    res.json({ data: settings });
  } catch (err) {
    next(err);
  }
});

export default router;
