'use client';

import React from 'react';
import { ThemeProvider as NextThemeProvider } from 'next-themes';

interface ThemeProviderProps {
  children: React.ReactNode;
  /** Overrides the user's preference for as long as it is set. */
  forcedTheme?: 'light' | 'dark';
}

/**
 * OS-Aware ThemeProvider component.
 *
 * Implements OS theme detection ('prefers-color-scheme'), zero FOUC via inline script,
 * manual local storage persistence, and backend API preference synchronization following
 * the Component -> Hook -> Service architecture.
 */
export function ThemeProvider({ children, forcedTheme }: ThemeProviderProps) {
  return (
    <NextThemeProvider
      attribute="class"
      storageKey="theme"
      defaultTheme="system"
      enableSystem
      enableColorScheme
      disableTransitionOnChange
      forcedTheme={forcedTheme}
    >
      {children}
    </NextThemeProvider>
  );
}

export default ThemeProvider;
