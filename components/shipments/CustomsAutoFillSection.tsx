'use client';

/**
 * CustomsAutoFillSection — presentation layer for route-based customs auto-fill.
 *
 * Architecture: Component → useCustomsAutoFill (Hook) → customsService → Backend
 */

import { useEffect } from 'react';
import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import { useCustomsAutoFill } from '@/hooks/useCustomsAutoFill';
import type {
  CustomsAutoFillField,
  CustomsFieldValues,
} from '@/types/customsDocumentation';

const INPUT_CLASS =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500';

const FIELD_LABELS: Record<CustomsAutoFillField, string> = {
  hsCode: 'HS code',
  goodsDescription: 'Goods description',
  countryOfOrigin: 'Country of origin',
};

export interface CustomsAutoFillSectionProps {
  origin?: string;
  destination?: string;
  /** Called with the user's current values so shipment submission uses them. */
  onValuesChange?: (values: CustomsFieldValues) => void;
}

export default function CustomsAutoFillSection({
  origin,
  destination,
  onValuesChange,
}: CustomsAutoFillSectionProps) {
  const {
    values,
    hsCodeSuggestions,
    isLoading,
    errorMessage,
    isEmpty,
    isDirty,
    setFieldValue,
    retry,
  } = useCustomsAutoFill({ origin, destination });

  useEffect(() => {
    onValuesChange?.(values);
  }, [values, onValuesChange]);

  const hasRoute = Boolean(origin?.trim() && destination?.trim());

  return (
    <section
      aria-label="Customs declaration"
      aria-busy={isLoading}
      className="mb-6 rounded-xl border border-slate-200 bg-white p-6"
    >
      <h2 className="text-xl font-bold text-slate-900">Customs Declaration</h2>
      <p className="mt-1 text-sm text-slate-600">
        {hasRoute
          ? 'Suggested from the shipment route. You can edit any value.'
          : 'Enter an origin and destination to get suggested customs details.'}
      </p>

      {isLoading && (
        <p
          role="status"
          className="mt-3 flex items-center gap-2 text-sm font-medium text-blue-700"
        >
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Loading customs suggestions...
        </p>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="flex-1">{errorMessage}</span>
          <button
            type="button"
            onClick={retry}
            className="inline-flex items-center gap-1 rounded-md bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            Retry
          </button>
        </div>
      )}

      {isEmpty && !isLoading && !errorMessage && (
        <p role="status" className="mt-3 text-sm text-slate-600">
          No customs suggestions are available for this route. Enter the
          details manually.
        </p>
      )}

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="customs-hs-code"
            className="mb-1 block text-sm font-medium text-slate-700"
          >
            {FIELD_LABELS.hsCode}
          </label>
          <input
            id="customs-hs-code"
            type="text"
            list="customs-hs-code-options"
            value={values.hsCode}
            onChange={(event) => setFieldValue('hsCode', event.target.value)}
            className={INPUT_CLASS}
          />
          <datalist id="customs-hs-code-options">
            {hsCodeSuggestions.map((suggestion) => (
              <option key={suggestion.code} value={suggestion.code}>
                {suggestion.description}
              </option>
            ))}
          </datalist>
          {!isDirty('hsCode') && values.hsCode && (
            <p className="mt-1 text-xs text-slate-500">Suggested</p>
          )}
        </div>

        <div>
          <label
            htmlFor="customs-country-of-origin"
            className="mb-1 block text-sm font-medium text-slate-700"
          >
            {FIELD_LABELS.countryOfOrigin}
          </label>
          <input
            id="customs-country-of-origin"
            type="text"
            value={values.countryOfOrigin}
            onChange={(event) =>
              setFieldValue('countryOfOrigin', event.target.value)
            }
            className={INPUT_CLASS}
          />
          {!isDirty('countryOfOrigin') && values.countryOfOrigin && (
            <p className="mt-1 text-xs text-slate-500">Suggested</p>
          )}
        </div>

        <div className="sm:col-span-2">
          <label
            htmlFor="customs-goods-description"
            className="mb-1 block text-sm font-medium text-slate-700"
          >
            {FIELD_LABELS.goodsDescription}
          </label>
          <input
            id="customs-goods-description"
            type="text"
            value={values.goodsDescription}
            onChange={(event) =>
              setFieldValue('goodsDescription', event.target.value)
            }
            className={INPUT_CLASS}
          />
          {!isDirty('goodsDescription') && values.goodsDescription && (
            <p className="mt-1 text-xs text-slate-500">Suggested</p>
          )}
        </div>
      </div>
    </section>
  );
}
