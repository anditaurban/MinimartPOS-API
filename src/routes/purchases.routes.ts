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

const createPurchaseSchema = z.object({
  supplierId: z.number().int().positive(),
  discount: z.number().min(0).optional().default(0),
  notes: z.string().trim().max(500).optional().default(''),
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        qtyOrdered: z.number().int().positive(),
        unitCost: z.number().min(0),
      }),
    )
    .min(1, 'Pembelian minimal berisi satu item.'),
});

const receivePurchaseSchema = z.object({
  items: z
    .array(
      z.object({
        purchaseItemId: z.number().int().positive().optional(),
        productId: z.number().int().positive().optional(),
        qtyReceived: z.number().int().positive(),
      }),
    )
    .min(1, 'Minimal satu item yang diterima.'),
});

async function getPurchaseDetail(purchaseId: number) {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT p.id, p.purchase_number AS purchaseNumber, p.supplier_id AS supplierId,
            s.name AS supplierName, p.status, p.subtotal, p.discount, p.total,
            p.notes, u.name AS createdBy, p.created_at AS createdAt, p.updated_at AS updatedAt
     FROM purchases p
     INNER JOIN suppliers s ON s.id = p.supplier_id
     INNER JOIN users u ON u.id = p.created_by
     WHERE p.id = ? LIMIT 1`,
    [purchaseId],
  );
  if (rows.length === 0) return null;

  const [items] = await pool.query<RowDataPacket[]>(
    `SELECT pi.id, pi.product_id AS productId, pr.name AS productName, pr.sku,
            pi.qty_ordered AS qtyOrdered, pi.qty_received AS qtyReceived,
            pi.unit_cost AS unitCost, pi.line_total AS lineTotal
     FROM purchase_items pi
     INNER JOIN products pr ON pr.id = pi.product_id
     WHERE pi.purchase_id = ? ORDER BY pi.id ASC`,
    [purchaseId],
  );

  return { ...rows[0], items };
}

router.get('/', authorize('owner', 'admin', 'staff'), async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const supplierId = req.query.supplier_id ? Number(req.query.supplier_id) : null;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (status && ['draft', 'partial', 'completed', 'cancelled'].includes(status)) {
      conditions.push('p.status = ?');
      params.push(status);
    }
    if (supplierId && Number.isFinite(supplierId)) {
      conditions.push('p.supplier_id = ?');
      params.push(supplierId);
    }
    if (search) {
      conditions.push('(p.purchase_number LIKE ? OR s.name LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [countRows] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS total
       FROM purchases p
       INNER JOIN suppliers s ON s.id = p.supplier_id
       ${whereClause}`,
      params,
    );
    const total = Number(countRows[0].total);

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT p.id, p.purchase_number AS purchaseNumber, p.supplier_id AS supplierId,
              s.name AS supplierName, p.status, p.subtotal, p.discount, p.total,
              u.name AS createdBy, p.created_at AS createdAt
       FROM purchases p
       INNER JOIN suppliers s ON s.id = p.supplier_id
       INNER JOIN users u ON u.id = p.created_by
       ${whereClause}
       ORDER BY p.created_at DESC, p.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );

    res.json({ data: rows, meta: buildMeta(page, limit, total) });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  authorize('owner', 'admin'),
  validateBody(createPurchaseSchema),
  async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof createPurchaseSchema>;

      const purchaseId = await withTransaction(async (conn) => {
        const [supRows] = await conn.query<RowDataPacket[]>(
          'SELECT id FROM suppliers WHERE id = ? AND is_active = 1 LIMIT 1',
          [body.supplierId],
        );
        if (supRows.length === 0) throw Errors.notFound('Supplier tidak ditemukan atau nonaktif.');

        let subtotal = 0;
        const preparedItems: Array<{
          productId: number;
          qtyOrdered: number;
          unitCost: number;
          lineTotal: number;
        }> = [];

        for (const item of body.items) {
          const [prodRows] = await conn.query<RowDataPacket[]>(
            'SELECT id FROM products WHERE id = ? LIMIT 1',
            [item.productId],
          );
          if (prodRows.length === 0) {
            throw Errors.notFound(`Produk ID ${item.productId} tidak ditemukan.`);
          }
          const lineTotal = item.qtyOrdered * item.unitCost;
          subtotal += lineTotal;
          preparedItems.push({
            productId: item.productId,
            qtyOrdered: item.qtyOrdered,
            unitCost: item.unitCost,
            lineTotal,
          });
        }

        if (body.discount > subtotal) {
          throw Errors.unprocessable('Diskon pembelian melebihi subtotal.');
        }
        const total = subtotal - body.discount;
        const purchaseNumber = await generateDocumentNumber(
          conn,
          'PO',
          'purchases',
          'purchase_number',
        );

        const [resHeader] = await conn.execute<ResultSetHeader>(
          `INSERT INTO purchases (purchase_number, supplier_id, status, subtotal, discount, total, notes, created_by)
           VALUES (?, ?, 'draft', ?, ?, ?, ?, ?)`,
          [
            purchaseNumber,
            body.supplierId,
            subtotal,
            body.discount,
            total,
            body.notes || null,
            req.user!.id,
          ],
        );
        const createdId = resHeader.insertId;

        for (const item of preparedItems) {
          await conn.execute(
            `INSERT INTO purchase_items (purchase_id, product_id, qty_ordered, qty_received, unit_cost, line_total)
             VALUES (?, ?, ?, 0, ?, ?)`,
            [createdId, item.productId, item.qtyOrdered, item.unitCost, item.lineTotal],
          );
        }

        return createdId;
      });

      const detail = await getPurchaseDetail(purchaseId);
      res.status(201).json({ data: detail });
    } catch (err) {
      next(err);
    }
  },
);

router.get('/:id', authorize('owner', 'admin', 'staff'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) throw Errors.badRequest('ID pembelian tidak valid.');
    const detail = await getPurchaseDetail(id);
    if (!detail) throw Errors.notFound('Data pembelian tidak ditemukan.');
    res.json({ data: detail });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/:id/receive',
  authorize('owner', 'admin', 'staff'),
  validateBody(receivePurchaseSchema),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isFinite(id)) throw Errors.badRequest('ID pembelian tidak valid.');
      const body = req.body as z.infer<typeof receivePurchaseSchema>;

      await withTransaction(async (conn) => {
        const [poRows] = await conn.query<RowDataPacket[]>(
          'SELECT * FROM purchases WHERE id = ? FOR UPDATE',
          [id],
        );
        if (poRows.length === 0) throw Errors.notFound('Pembelian tidak ditemukan.');
        const po = poRows[0];

        if (po.status === 'completed' || po.status === 'cancelled') {
          throw Errors.conflict(
            `Pembelian berstatus '${po.status}' tidak dapat menerima barang lagi.`,
          );
        }

        const [poItems] = await conn.query<RowDataPacket[]>(
          'SELECT * FROM purchase_items WHERE purchase_id = ? FOR UPDATE',
          [id],
        );

        const receivedSummary: Array<{ productId: number; qtyReceived: number }> = [];

        for (const reqItem of body.items) {
          const targetItem = poItems.find((pi) =>
            reqItem.purchaseItemId
              ? Number(pi.id) === reqItem.purchaseItemId
              : Number(pi.product_id) === reqItem.productId,
          );
          if (!targetItem) {
            throw Errors.notFound('Item pembelian tidak ditemukan pada PO ini.');
          }

          const currentReceived = Number(targetItem.qty_received);
          const ordered = Number(targetItem.qty_ordered);
          if (currentReceived + reqItem.qtyReceived > ordered) {
            throw Errors.unprocessable(
              `Jumlah diterima melebihi sisa pesanan (sisa: ${ordered - currentReceived}).`,
              { purchaseItemId: targetItem.id, productId: targetItem.product_id },
            );
          }

          const [prodRows] = await conn.query<RowDataPacket[]>(
            'SELECT stock FROM products WHERE id = ? FOR UPDATE',
            [targetItem.product_id],
          );
          if (prodRows.length === 0) throw Errors.notFound('Produk tidak ditemukan.');

          const stockBefore = Number(prodRows[0].stock);
          const stockAfter = stockBefore + reqItem.qtyReceived;

          await conn.execute(
            'UPDATE purchase_items SET qty_received = ? WHERE id = ?',
            [currentReceived + reqItem.qtyReceived, targetItem.id],
          );

          await conn.execute('UPDATE products SET stock = ? WHERE id = ?', [
            stockAfter,
            targetItem.product_id,
          ]);

          await conn.execute(
            `INSERT INTO stock_movements (product_id, movement_type, qty_change, stock_before, stock_after, reference_type, reference_id, reason, created_by)
             VALUES (?, 'purchase_receive', ?, ?, ?, 'purchase', ?, ?, ?)`,
            [
              targetItem.product_id,
              reqItem.qtyReceived,
              stockBefore,
              stockAfter,
              id,
              `Penerimaan ${po.purchase_number}`,
              req.user!.id,
            ],
          );

          targetItem.qty_received = currentReceived + reqItem.qtyReceived;
          receivedSummary.push({
            productId: Number(targetItem.product_id),
            qtyReceived: reqItem.qtyReceived,
          });
        }

        const allCompleted = poItems.every(
          (pi) => Number(pi.qty_received) >= Number(pi.qty_ordered),
        );
        const nextStatus = allCompleted ? 'completed' : 'partial';

        await conn.execute('UPDATE purchases SET status = ? WHERE id = ?', [nextStatus, id]);

        await recordAuditLog(conn, {
          userId: req.user!.id,
          action: 'PURCHASE_RECEIVE',
          entityType: 'purchase',
          entityId: id,
          metadata: {
            purchaseNumber: po.purchase_number,
            nextStatus,
            received: receivedSummary,
          },
        });
      });

      const detail = await getPurchaseDetail(id);
      res.json({ data: detail });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
