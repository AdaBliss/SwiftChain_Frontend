'use client';

/**
 * useCustomsAutoFill — Hook layer for route-based customs auto-fill.
 *
 * Architecture: Component → useCustomsAutoFill (Hook) → customsService → Backend
 *
 * Requests customs suggestions for an origin and destination and pre-fills the
 * customs fields. Values the user has edited are tracked as dirty and are never
 * overwritten by a suggestion.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { customsService } from '@/services/customsService';
import {
  CUSTOMS_AUTOFILL_FIELDS,
  type CustomsAutoFillField,
  type CustomsFieldValues,
  type HsCodeSuggestion,
} from '@/types/customsDocumentation';

const EMPTY_VALUES: CustomsFieldValues = {
  hsCode: '',
  goodsDescription: '',
  countryOfOrigin: '',
};

export interface UseCustomsAutoFillParams {
  origin?: string;
  destination?: string;
}

export interface UseCustomsAutoFillReturn {
  values: CustomsFieldValues;
  hsCodeSuggestions: HsCodeSuggestion[];
  isLoading: boolean;
  errorMessage: string | null;
  /** True when a route is present but the backend had no suggestion for it. */
  isEmpty: boolean;
  isDirty: (field: CustomsAutoFillField) => boolean;
  setFieldValue: (field: CustomsAutoFillField, value: string) => void;
  retry: () => void;
}

export function useCustomsAutoFill({
  origin,
  destination,
}: UseCustomsAutoFillParams): UseCustomsAutoFillReturn {
  const normalizedOrigin = origin?.trim() ?? '';
  const normalizedDestination = destination?.trim() ?? '';
  const hasRoute = Boolean(normalizedOrigin && normalizedDestination);
  const routeKey = hasRoute
    ? `${normalizedOrigin}\u0000${normalizedDestination}`
    : '';

  const [values, setValues] = useState<CustomsFieldValues>(EMPTY_VALUES);
  const [hsCodeSuggestions, setHsCodeSuggestions] = useState<
    HsCodeSuggestion[]
  >([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isEmpty, setIsEmpty] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  // Fields the user edited; kept in a ref so a suggestion arriving later reads
  // the latest value without re-triggering the request effect.
  const dirtyRef = useRef<Set<CustomsAutoFillField>>(new Set());
  const [, forceRender] = useState(0);

  useEffect(() => {
    if (!routeKey) {
      // Route incomplete: drop auto-filled values from the previous route but
      // keep anything the user typed.
      const timer = window.setTimeout(() => {
        setValues((previous) => {
          const next = { ...previous };
          for (const field of CUSTOMS_AUTOFILL_FIELDS) {
            if (!dirtyRef.current.has(field)) next[field] = '';
          }
          return next;
        });
        setHsCodeSuggestions([]);
        setIsLoading(false);
        setErrorMessage(null);
        setIsEmpty(false);
      }, 0);
      return () => window.clearTimeout(timer);
    }

    // Aborting the previous request and ignoring its result guards against a
    // slow earlier response overwriting a newer route's suggestion.
    const controller = new AbortController();
    let isCurrent = true;
    const [routeOrigin, routeDestination] = routeKey.split('\u0000');

    const timer = window.setTimeout(() => {
      setIsLoading(true);
      setErrorMessage(null);
      setIsEmpty(false);

      customsService
        .getCustomsSuggestions(routeOrigin, routeDestination, controller.signal)
        .then((suggestion) => {
          if (!isCurrent) return;
          setHsCodeSuggestions(suggestion.hsCodes);
          setIsEmpty(
            suggestion.hsCodes.length === 0 &&
              Object.keys(suggestion.fields).length === 0
          );
          setValues((previous) => {
            const next = { ...previous };
            for (const field of CUSTOMS_AUTOFILL_FIELDS) {
              if (!dirtyRef.current.has(field)) {
                next[field] = suggestion.fields[field] ?? '';
              }
            }
            return next;
          });
        })
        .catch((error: unknown) => {
          if (!isCurrent) return;
          setErrorMessage(
            error instanceof Error
              ? error.message
              : 'Failed to retrieve customs suggestions'
          );
        })
        .finally(() => {
          if (isCurrent) setIsLoading(false);
        });
    }, 0);

    return () => {
      isCurrent = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [routeKey, retryCount]);

  const setFieldValue = useCallback(
    (field: CustomsAutoFillField, value: string) => {
      dirtyRef.current.add(field);
      setValues((previous) => ({ ...previous, [field]: value }));
      forceRender((count) => count + 1);
    },
    []
  );

  const isDirty = useCallback(
    (field: CustomsAutoFillField) => dirtyRef.current.has(field),
    []
  );

  const retry = useCallback(() => setRetryCount((count) => count + 1), []);

  return {
    values,
    hsCodeSuggestions,
    isLoading,
    errorMessage,
    isEmpty,
    isDirty,
    setFieldValue,
    retry,
  };
}
