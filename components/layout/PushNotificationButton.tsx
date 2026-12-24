'use client';

import { Bell, BellOff, BellRing, Loader2 } from 'lucide-react';
import { usePushNotifications } from '@/hooks/usePushNotifications';

const BLOCKED_MESSAGE =
  'Notifications are blocked in your browser. Change the site permission in your browser settings to enable them.';

export function PushNotificationButton() {
  const {
    isSupported,
    permission,
    isSubscribed,
    isEnabling,
    error,
    shouldShowPrompt,
    enable,
    decline,
  } = usePushNotifications();

  if (!isSupported) return null;

  const isEnabled = isSubscribed;
  const isBlocked = permission === 'denied';
  const label = isEnabled
    ? 'Shipment notifications enabled'
    : isBlocked
      ? 'Shipment notifications blocked in browser settings'
      : 'Enable shipment notifications';

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={label}
        aria-pressed={isEnabled}
        title={isBlocked ? BLOCKED_MESSAGE : (error ?? label)}
        disabled={isEnabling || isEnabled || isBlocked}
        onClick={() => void enable()}
        className={`flex h-10 w-10 items-center justify-center rounded-lg border shadow-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
          isEnabled
            ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
            : error
              ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
        } disabled:cursor-not-allowed`}
      >
        {isEnabling ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : isEnabled ? (
          <BellRing className="h-4 w-4" aria-hidden="true" />
        ) : isBlocked ? (
          <BellOff className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Bell className="h-4 w-4" aria-hidden="true" />
        )}
      </button>

      {isBlocked && (
        <p className="sr-only" role="status">
          {BLOCKED_MESSAGE}
        </p>
      )}

      {shouldShowPrompt && (
        <div
          role="dialog"
          aria-modal="false"
          aria-labelledby="push-prompt-title"
          aria-describedby="push-prompt-description"
          className="absolute right-0 top-12 z-50 w-72 max-w-[calc(100vw-2rem)] rounded-lg border border-slate-200 bg-white p-4 shadow-lg dark:border-slate-700 dark:bg-slate-900 sm:w-80"
        >
          <h2
            id="push-prompt-title"
            className="text-sm font-semibold text-slate-900 dark:text-white"
          >
            Stay updated on your shipments
          </h2>
          <p
            id="push-prompt-description"
            className="mt-1 text-sm text-slate-600 dark:text-slate-300"
          >
            Get notified when a driver accepts your delivery, when it is in
            transit, and when it arrives. You can change this later in your
            browser settings.
          </p>
          {error && (
            <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-300">
              {error}
            </p>
          )}
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={isEnabling}
              onClick={() => void enable()}
              className="flex-1 rounded-md bg-blue-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:bg-gray-400"
            >
              {isEnabling ? 'Enabling...' : 'Enable notifications'}
            </button>
            <button
              type="button"
              disabled={isEnabling}
              onClick={decline}
              className="rounded-md border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Not now
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
