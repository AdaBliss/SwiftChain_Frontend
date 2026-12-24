'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { receiptOcrService } from '@/services/receiptOcrService';
import type {
  ConfirmedReceiptDetails,
  ReceiptOcrFieldErrors,
  ReceiptOcrFieldName,
  ReceiptOcrFormValues,
  ReceiptOcrStatus,
} from '@/types/receiptOcr';

const EMPTY_VALUES: ReceiptOcrFormValues = { amount: '', date: '', merchant: '' };
const NO_TOUCHED: Record<ReceiptOcrFieldName, boolean> = {
  amount: false,
  date: false,
  merchant: false,
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Validates the editable values. Returns an error per invalid field. */
export function validateReceiptValues(values: ReceiptOcrFormValues): ReceiptOcrFieldErrors {
  const errors: ReceiptOcrFieldErrors = {};

  const amountText = values.amount.trim();
  const amount = Number(amountText);
  if (!amountText) errors.amount = 'Amount is required.';
  else if (!Number.isFinite(amount) || amount <= 0) {
    errors.amount = 'Enter an amount greater than zero.';
  }

  const date = values.date.trim();
  if (!date) errors.date = 'Date is required.';
  else if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date
  ) {
    errors.date = 'Enter a valid date.';
  } else if (date > todayIso()) {
    errors.date = 'The receipt date cannot be in the future.';
  }

  if (!values.merchant.trim()) errors.merchant = 'Merchant is required.';

  return errors;
}

export interface UseReceiptOCRResult {
  status: ReceiptOcrStatus;
  /** Error from the scan request itself, not from field validation. */
  error: string | null;
  values: ReceiptOcrFormValues;
  /** Validation errors, populated after a confirm attempt and kept in sync with edits. */
  fieldErrors: ReceiptOcrFieldErrors;
  /** Fields the OCR engine could not detect. */
  missingFields: ReceiptOcrFieldName[];
  isConfirmed: boolean;
  scan: (file: File) => void;
  retry: () => void;
  setField: (name: ReceiptOcrFieldName, value: string) => void;
  /** Validates and, if valid, locks in the values. Returns them, or null if invalid. */
  confirm: () => ConfirmedReceiptDetails | null;
  confirmedDetails: ConfirmedReceiptDetails | null;
  reset: () => void;
}

/**
 * useReceiptOCR — runs OCR on an uploaded receipt and holds the editable,
 * user-confirmed values.
 *
 * - Edits live separately from the OCR result. A field the user has edited is
 *   never overwritten by an OCR response.
 * - Each upload gets a request id and its own AbortController; a response for
 *   an older upload is discarded.
 * - Nothing is submitted here. `confirm()` returns the user's values.
 */
export function useReceiptOCR(): UseReceiptOCRResult {
  const [status, setStatus] = useState<ReceiptOcrStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [values, setValues] = useState<ReceiptOcrFormValues>(EMPTY_VALUES);
  const [fieldErrors, setFieldErrors] = useState<ReceiptOcrFieldErrors>({});
  const [missingFields, setMissingFields] = useState<ReceiptOcrFieldName[]>([]);
  const [confirmedDetails, setConfirmedDetails] = useState<ConfirmedReceiptDetails | null>(null);

  const requestId = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const lastFile = useRef<File | null>(null);
  const touched = useRef({ ...NO_TOUCHED });
  const showErrors = useRef(false);

  const cancelInFlight = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    requestId.current += 1;
  }, []);

  useEffect(() => cancelInFlight, [cancelInFlight]);

  const runScan = useCallback(
    (file: File) => {
      cancelInFlight();
      const id = requestId.current;
      const abort = new AbortController();
      controller.current = abort;
      lastFile.current = file;

      setStatus('processing');
      setError(null);
      setConfirmedDetails(null);

      receiptOcrService
        .extract(file, abort.signal)
        .then((fields) => {
          if (id !== requestId.current) return;
          const detected: ReceiptOcrFormValues = {
            amount: fields.amount === null ? '' : String(fields.amount),
            date: fields.date ?? '',
            merchant: fields.merchant ?? '',
          };
          setValues((current) => {
            const next = { ...current };
            (Object.keys(detected) as ReceiptOcrFieldName[]).forEach((name) => {
              // Never replace something the user typed.
              if (!touched.current[name]) next[name] = detected[name];
            });
            return next;
          });
          setMissingFields(
            (Object.keys(detected) as ReceiptOcrFieldName[]).filter((name) => !detected[name]),
          );
          setStatus('success');
        })
        .catch((err: unknown) => {
          if (id !== requestId.current || axios.isCancel(err)) return;
          setError(
            err instanceof Error && err.message
              ? err.message
              : 'The receipt could not be scanned. You can enter the details manually.',
          );
          setStatus('error');
        });
    },
    [cancelInFlight],
  );

  const scan = useCallback(
    (file: File) => {
      // A new receipt starts from a clean slate, including earlier edits.
      touched.current = { ...NO_TOUCHED };
      showErrors.current = false;
      setValues(EMPTY_VALUES);
      setFieldErrors({});
      setMissingFields([]);
      runScan(file);
    },
    [runScan],
  );

  const retry = useCallback(() => {
    if (lastFile.current) runScan(lastFile.current);
  }, [runScan]);

  const setField = useCallback((name: ReceiptOcrFieldName, value: string) => {
    touched.current[name] = true;
    setConfirmedDetails(null);
    setValues((current) => {
      const next = { ...current, [name]: value };
      if (showErrors.current) setFieldErrors(validateReceiptValues(next));
      return next;
    });
  }, []);

  const confirm = useCallback((): ConfirmedReceiptDetails | null => {
    showErrors.current = true;
    const errors = validateReceiptValues(values);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return null;
    const details: ConfirmedReceiptDetails = {
      amount: Number(values.amount.trim()),
      date: values.date.trim(),
      merchant: values.merchant.trim(),
    };
    setConfirmedDetails(details);
    return details;
  }, [values]);

  const reset = useCallback(() => {
    cancelInFlight();
    lastFile.current = null;
    touched.current = { ...NO_TOUCHED };
    showErrors.current = false;
    setStatus('idle');
    setError(null);
    setValues(EMPTY_VALUES);
    setFieldErrors({});
    setMissingFields([]);
    setConfirmedDetails(null);
  }, [cancelInFlight]);

  return {
    status,
    error,
    values,
    fieldErrors,
    missingFields,
    isConfirmed: confirmedDetails !== null,
    scan,
    retry,
    setField,
    confirm,
    confirmedDetails,
    reset,
  };
}
