'use client';

import { useEffect, useState } from 'react';
import { themeService } from '@/services/themeService';
import { useAuthStore } from '@/store/authStore';

type ForcedTheme = 'light' | 'dark';

/**
 * useForcedTheme — the theme the backend enforces for the signed-in user.
 *
 * Returns `undefined` when nothing is enforced, so the user's own preference
 * applies. Signed-out visitors have no preferences to read, so no request is
 * made for them.
 */
export function useForcedTheme(): { forcedTheme: ForcedTheme | undefined } {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const [forcedTheme, setForcedTheme] = useState<ForcedTheme | undefined>();

  useEffect(() => {
    if (!isAuthenticated) return;

    let cancelled = false;
    themeService
      .getThemePreference()
      .then(({ forcedTheme: enforced }) => {
        if (cancelled) return;
        setForcedTheme(
          enforced === 'light' || enforced === 'dark' ? enforced : undefined,
        );
      })
      .catch(() => {
        // Without an answer from the API, the user's own preference applies.
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  return { forcedTheme: isAuthenticated ? forcedTheme : undefined };
}
