/**
 * Receipt OCR types.
 *
 * PROPOSED CONTRACT: the backend does not yet expose a receipt OCR endpoint.
 * See docs/receipt-ocr-contract.md. Any field the OCR engine cannot read is
 * returned as null and must be entered by the user.
 */
export interface ReceiptOcrFields {
  /** Total amount on the receipt, or null if not detected. */
  amount: number | null;
  /** Receipt date as YYYY-MM-DD, or null if not detected. */
  date: string | null;
  /** Merchant name, or null if not detected. */
  merchant: string | null;
}

export type ReceiptOcrStatus = 'idle' | 'processing' | 'success' | 'error';

/** Editable form values, kept as strings so partially typed input is preserved. */
export interface ReceiptOcrFormValues {
  amount: string;
  date: string;
  merchant: string;
}

export type ReceiptOcrFieldName = keyof ReceiptOcrFormValues;

export type ReceiptOcrFieldErrors = Partial<Record<ReceiptOcrFieldName, string>>;

/** Values the user reviewed and confirmed; the only OCR-related data ever submitted. */
export interface ConfirmedReceiptDetails {
  amount: number;
  date: string;
  merchant: string;
}
