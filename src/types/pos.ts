export type Role = 'owner' | 'admin' | 'kasir' | 'staff';

export type PaymentMethod = 'cash' | 'qris' | 'debit' | 'transfer';
export type PurchaseStatus = 'draft' | 'partial' | 'completed' | 'cancelled';
export type SaleStatus = 'completed' | 'refunded';
export type StockMovementType =
  | 'sale'
  | 'purchase_receive'
  | 'adjustment_in'
  | 'adjustment_out'
  | 'refund_in';
export type StockAdjustmentReason =
  | 'rusak'
  | 'hilang'
  | 'koreksi'
  | 'kedaluwarsa'
  | 'lainnya';

export interface AuthUser {
  id: number;
  name: string;
  username: string;
  email: string;
  role: Role;
}

export interface StoreSettings {
  storeName: string;
  storeAddress: string;
  storePhone: string;
  receiptFooter: string;
  maxDiscountPercentKasir: number;
  maxDiscountPercentAdmin: number;
  allowNegativeMarginWithWarning: boolean;
  enabledPaymentMethods: PaymentMethod[];
}
