import axios from 'axios';
import api from '@/lib/api';
import type { ReceiptOcrFields } from '@/types/receiptOcr';

export const RECEIPT_OCR_ENDPOINT = '/api/v1/uploads/receipts/ocr';
export const RECEIPT_OCR_ALLOWED_TYPES = ['image/jpeg', 'image/png'] as const;
export const RECEIPT_OCR_MAX_BYTES = 5 * 1024 * 1024;

export class ReceiptOcrError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReceiptOcrError';
  }
}

/** Returns a user-facing message when the file cannot be sent, otherwise null. */
export function validateReceiptImage(file: File): string | null {
  if (!(RECEIPT_OCR_ALLOWED_TYPES as readonly string[]).includes(file.type)) {
    return 'Upload a JPEG or PNG image of the receipt.';
  }
  if (file.size > RECEIPT_OCR_MAX_BYTES) {
    return 'The receipt image must be 5MB or smaller.';
  }
  if (file.size === 0) return 'The receipt image is empty.';
  return null;
}

function parseAmount(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = typeof value === 'string' ? Number(value.trim()) : value;
  if (typeof parsed !== 'number' || !Number.isFinite(parsed) || parsed < 0) {
    throw new ReceiptOcrError('invalid amount');
  }
  return parsed;
}

function parseDate(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string') throw new ReceiptOcrError('invalid date');
  const match = /^(\d{4}-\d{2}-\d{2})(?:$|T)/.exec(value.trim());
  const day = match?.[1];
  if (!day) throw new ReceiptOcrError('invalid date');
  const parsed = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== day) {
    throw new ReceiptOcrError('invalid date');
  }
  return day;
}

function parseMerchant(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') throw new ReceiptOcrError('invalid merchant');
  return value.trim() || null;
}

/**
 * Validates and normalizes an OCR response envelope. Throws ReceiptOcrError
 * for anything that does not match docs/receipt-ocr-contract.md.
 */
export function parseReceiptOcrResponse(body: unknown): ReceiptOcrFields {
  const invalid = new ReceiptOcrError('The receipt scanner returned an unexpected response.');
  if (!body || typeof body !== 'object') throw invalid;
  const envelope = body as { success?: unknown; message?: unknown; data?: unknown };
  if (envelope.success === false) {
    throw new ReceiptOcrError(
      typeof envelope.message === 'string' && envelope.message
        ? envelope.message
        : 'The receipt could not be read.',
    );
  }
  const data = envelope.data;
  const ocr =
    envelope.success === true && data && typeof data === 'object'
      ? (data as { ocr?: unknown }).ocr
      : undefined;
  if (!ocr || typeof ocr !== 'object' || Array.isArray(ocr)) throw invalid;
  const raw = ocr as Record<string, unknown>;
  try {
    return {
      amount: parseAmount(raw.amount),
      date: parseDate(raw.date),
      merchant: parseMerchant(raw.merchant),
    };
  } catch {
    throw invalid;
  }
}

function toMessage(error: unknown): string {
  if (error instanceof ReceiptOcrError) return error.message;
  if (axios.isAxiosError(error)) {
    if (!error.response) {
      return 'Network error. Check your connection and try again.';
    }
    const message = (error.response.data as { message?: unknown } | undefined)?.message;
    if (typeof message === 'string' && message) return message;
    if (error.response.status === 413) return 'The receipt image is too large.';
    if (error.response.status === 415) return 'That image type is not supported.';
    if (error.response.status === 401 || error.response.status === 403) {
      return 'You are not authorized to scan receipts. Sign in and try again.';
    }
  }
  return 'The receipt could not be scanned. You can enter the details manually.';
}

/**
 * receiptOcrService — sends a receipt image to the backend OCR endpoint and
 * returns the extracted fields. Knows nothing about React.
 *
 * Hooks call this; components never call this directly.
 */
export const receiptOcrService = {
  async extract(file: File, signal?: AbortSignal): Promise<ReceiptOcrFields> {
    const validationError = validateReceiptImage(file);
    if (validationError) throw new ReceiptOcrError(validationError);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const { data } = await api.post<unknown>(RECEIPT_OCR_ENDPOINT, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        signal,
      });
      return parseReceiptOcrResponse(data);
    } catch (error) {
      if (axios.isCancel(error)) throw error;
      throw new ReceiptOcrError(toMessage(error));
    }
  },
};
