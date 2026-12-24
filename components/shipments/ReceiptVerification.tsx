'use client';

import { ChangeEvent, FormEvent, useRef, useState } from 'react';
import { useReceiptOCR } from '@/hooks/useReceiptOCR';
import type { ConfirmedReceiptDetails, ReceiptOcrFieldName } from '@/types/receiptOcr';

export interface ReceiptVerificationResult {
  status: 'verified' | 'rejected';
  message: string;
  receiptId?: string;
}

export interface ReceiptVerificationProps {
  title?: string;
  /**
   * Called with the receipt ID. When the user attached a receipt image,
   * `details` holds the values they reviewed and confirmed; unconfirmed OCR
   * output is never passed.
   */
  onVerify?: (
    receiptId: string,
    details?: ConfirmedReceiptDetails,
  ) => Promise<ReceiptVerificationResult | void>;
}

const PREVIEW_FIELDS: ReadonlyArray<{
  name: ReceiptOcrFieldName;
  label: string;
  type: 'text' | 'date';
  inputMode?: 'decimal';
}> = [
  { name: 'amount', label: 'Amount', type: 'text', inputMode: 'decimal' },
  { name: 'date', label: 'Date', type: 'date' },
  { name: 'merchant', label: 'Merchant', type: 'text' },
];

const RECEIPT_PATTERN = /^[A-Za-z0-9]{12,64}$/;

export function ReceiptVerification({
  title = 'Verify delivery receipt',
  onVerify,
}: ReceiptVerificationProps) {
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const ocr = useReceiptOCR();

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    setError(null);
    setSuccessMessage(null);
    if (!file) {
      setFileName(null);
      ocr.reset();
      return;
    }
    setFileName(file.name);
    ocr.scan(file);
  };

  const handleConfirmDetails = () => {
    ocr.confirm();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current) return;

    const trimmed = value.trim();

    if (!trimmed) {
      setError('Receipt ID is required.');
      setSuccessMessage(null);
      return;
    }

    if (!RECEIPT_PATTERN.test(trimmed)) {
      setError('Enter a valid Stellar receipt ID or transaction hash.');
      setSuccessMessage(null);
      return;
    }

    const hasReceiptImage = ocr.status !== 'idle';
    if (hasReceiptImage && ocr.status === 'processing') {
      setError('Wait for the receipt scan to finish.');
      setSuccessMessage(null);
      return;
    }
    if (hasReceiptImage && !ocr.confirmedDetails) {
      setError('Review and confirm the receipt details before verifying.');
      setSuccessMessage(null);
      return;
    }

    setError(null);
    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      const result =
        onVerify && typeof onVerify === 'function'
          ? ocr.confirmedDetails
            ? await onVerify(trimmed, ocr.confirmedDetails)
            : await onVerify(trimmed)
          : { status: 'verified', message: 'Receipt verified on-chain.' };

      const responseMessage =
        result && typeof result === 'object' && 'message' in result
          ? result.message
          : 'Receipt verified on-chain.';

      setSuccessMessage(responseMessage);
    } catch (submissionError) {
      setSuccessMessage(null);
      setError(
        submissionError instanceof Error
          ? submissionError.message
          : 'Unable to verify receipt. Please try again.'
      );
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-900">
      <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
        {title}
      </h2>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
        <label
          htmlFor="receipt-id"
          className="block text-sm font-medium text-slate-700 dark:text-slate-200"
        >
          Receipt ID / Transaction hash
        </label>
        <input
          id="receipt-id"
          name="receiptId"
          type="text"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="e.g. 8F4A2C1B9E6D"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'receipt-verification-error' : undefined}
          className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
        />

        <div>
          <label
            htmlFor="receipt-image"
            className="block text-sm font-medium text-slate-700 dark:text-slate-200"
          >
            Receipt image (optional)
          </label>
          <input
            id="receipt-image"
            name="receiptImage"
            type="file"
            accept="image/jpeg,image/png"
            onChange={handleFileChange}
            disabled={isSubmitting}
            className="mt-1 block w-full text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-medium dark:text-slate-200 dark:file:bg-slate-700"
          />
        </div>

        {ocr.status === 'processing' && (
          <p role="status" className="text-sm text-slate-600 dark:text-slate-300">
            Scanning receipt{fileName ? ` ${fileName}` : ''}…
          </p>
        )}

        {ocr.status === 'error' && ocr.error && (
          <div role="alert" className="space-y-2 text-sm text-red-600 dark:text-red-400">
            <p>{ocr.error}</p>
            <button
              type="button"
              onClick={ocr.retry}
              className="rounded-lg border border-red-300 px-3 py-1 font-medium hover:bg-red-50 dark:border-red-700 dark:hover:bg-red-950"
            >
              Retry scan
            </button>
          </div>
        )}

        {(ocr.status === 'success' || ocr.status === 'error') && (
          <fieldset
            className="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-700"
            aria-describedby="receipt-preview-hint"
          >
            <legend className="px-1 text-sm font-semibold text-slate-900 dark:text-white">
              Receipt preview
            </legend>
            <p id="receipt-preview-hint" className="text-xs text-slate-600 dark:text-slate-300">
              {ocr.status === 'success'
                ? 'Check the details read from your receipt, correct anything that is wrong, then confirm.'
                : 'Enter the receipt details manually, then confirm.'}
            </p>
            {PREVIEW_FIELDS.map(({ name, label, type, inputMode }) => {
              const fieldError = ocr.fieldErrors[name];
              const missing = ocr.status === 'success' && ocr.missingFields.includes(name);
              return (
                <div key={name}>
                  <label
                    htmlFor={`receipt-${name}`}
                    className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                  >
                    {label}
                  </label>
                  <input
                    id={`receipt-${name}`}
                    type={type}
                    inputMode={inputMode}
                    value={ocr.values[name]}
                    onChange={(event) => ocr.setField(name, event.target.value)}
                    aria-invalid={Boolean(fieldError)}
                    aria-describedby={
                      fieldError ? `receipt-${name}-error` : missing ? `receipt-${name}-missing` : undefined
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
                  />
                  {missing && !fieldError && (
                    <p id={`receipt-${name}-missing`} className="mt-1 text-xs text-amber-700 dark:text-amber-400">
                      Not detected. Enter it manually.
                    </p>
                  )}
                  {fieldError && (
                    <p id={`receipt-${name}-error`} className="mt-1 text-xs text-red-600 dark:text-red-400">
                      {fieldError}
                    </p>
                  )}
                </div>
              );
            })}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleConfirmDetails}
                disabled={isSubmitting}
                className="inline-flex items-center justify-center rounded-lg border border-blue-600 px-4 py-2 text-sm font-medium text-blue-700 transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50 dark:text-blue-300 dark:hover:bg-slate-800"
              >
                Confirm details
              </button>
              {ocr.isConfirmed && (
                <span role="status" className="text-sm text-emerald-600 dark:text-emerald-400">
                  Details confirmed.
                </span>
              )}
            </div>
          </fieldset>
        )}

        {error && (
          <p
            id="receipt-verification-error"
            role="alert"
            className="text-sm text-red-600 dark:text-red-400"
          >
            {error}
          </p>
        )}

        {successMessage && (
          <p
            className="text-sm text-emerald-600 dark:text-emerald-400"
            role="status"
          >
            {successMessage}
          </p>
        )}

        <button
          type="submit"
          disabled={isSubmitting || ocr.status === 'processing'}
          className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-blue-400"
        >
          {isSubmitting ? 'Verifyingâ€¦' : 'Verify receipt'}
        </button>
      </form>
    </section>
  );
}

export default ReceiptVerification;
