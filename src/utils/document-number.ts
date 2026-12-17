import type { RowDataPacket } from 'mysql2/promise';
import type { DbExecutor } from '../config/database.js';

export async function generateDocumentNumber(
  db: DbExecutor,
  prefix: 'INV' | 'PO' | 'ADJ',
  table: 'sales' | 'purchases' | 'stock_adjustments',
  column: 'invoice_number' | 'purchase_number' | 'adjustment_number',
): Promise<string> {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const datePart = `${yyyy}${mm}${dd}`;
  const likePattern = `${prefix}-${datePart}-%`;

  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT ${column} AS doc_num FROM ${table} WHERE ${column} LIKE ? ORDER BY id DESC LIMIT 1 FOR UPDATE`,
    [likePattern],
  );

  let nextSeq = 1;
  if (rows.length > 0 && typeof rows[0].doc_num === 'string') {
    const parts = rows[0].doc_num.split('-');
    const lastSeq = Number(parts[parts.length - 1]);
    if (Number.isFinite(lastSeq) && lastSeq >= 1) {
      nextSeq = lastSeq + 1;
    }
  }

  return `${prefix}-${datePart}-${String(nextSeq).padStart(4, '0')}`;
}
