'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import {
  pushNotificationService,
  type PushPromptChoice,
} from '@/services/pushNotificationService';

const subscribeToBrowserCapability = () => () => undefined;
const getServerCapability = () => false;
const getBrowserCapability = () => pushNotificationService.isSupported();

function toMessage(caught: unknown, fallback: string): string {
  return caught instanceof Error ? caught.message : fallback;
}

export function usePushNotifications() {
  const isSupported = useSyncExternalStore(
    subscribeToBrowserCapability,
    getBrowserCapability,
    getServerCapability,
  );
  const [permission, setPermission] =
    useState<NotificationPermission>('default');
  const [promptChoice, setPromptChoice] = useState<PushPromptChoice | null>(
    null,
  );
  const [isStateResolved, setIsStateResolved] = useState(false);
  const [registration, setRegistration] =
    useState<ServiceWorkerRegistration | null>(null);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [isEnabling, setIsEnabling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Read browser permission and the saved prompt choice after mount so the
  // server render and first client render agree.
  useEffect(() => {
    if (!isSupported) return;
    const timer = window.setTimeout(() => {
      setPermission(pushNotificationService.getPermission());
      setPromptChoice(pushNotificationService.readPromptChoice());
      setIsStateResolved(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isSupported]);

  useEffect(() => {
    if (!isSupported) return;

    let active = true;
    void (async () => {
      try {
        const registeredWorker =
          await pushNotificationService.registerServiceWorker();
        if (!active) return;
        setRegistration(registeredWorker);

        // Permission was granted earlier: reuse the existing subscription,
        // or establish one without prompting again.
        if (pushNotificationService.getPermission() !== 'granted') return;
        const existing =
          await pushNotificationService.getExistingSubscription(
            registeredWorker,
          );
        if (!active) return;
        if (existing) {
          setIsSubscribed(true);
          return;
        }
        const subscription =
          await pushNotificationService.subscribe(registeredWorker);
        await pushNotificationService.saveSubscription(subscription);
        if (active) setIsSubscribed(true);
      } catch (registrationError: unknown) {
        if (active) {
          setError(
            toMessage(registrationError, 'Unable to register notifications'),
          );
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [isSupported]);

  const saveChoice = useCallback((choice: PushPromptChoice) => {
    pushNotificationService.writePromptChoice(choice);
    setPromptChoice(choice);
  }, []);

  const enable = useCallback(async () => {
    if (!isSupported) return;
    setIsEnabling(true);
    setError(null);

    try {
      const nextPermission = await pushNotificationService.requestPermission();
      setPermission(nextPermission);
      saveChoice(nextPermission === 'granted' ? 'enabled' : 'declined');
      if (nextPermission !== 'granted') {
        throw new Error('Notification permission was not granted');
      }

      const activeRegistration =
        registration ??
        (await pushNotificationService.registerServiceWorker());
      setRegistration(activeRegistration);
      const subscription = await pushNotificationService.subscribe(
        activeRegistration,
      );
      await pushNotificationService.saveSubscription(subscription);
      setIsSubscribed(true);
    } catch (enableError) {
      setError(toMessage(enableError, 'Unable to enable notifications'));
    } finally {
      setIsEnabling(false);
    }
  }, [isSupported, registration, saveChoice]);

  const decline = useCallback(() => saveChoice('declined'), [saveChoice]);

  const shouldShowPrompt =
    isSupported &&
    isStateResolved &&
    permission === 'default' &&
    promptChoice === null;

  return {
    isSupported,
    permission,
    isSubscribed,
    isEnabling,
    error,
    shouldShowPrompt,
    enable,
    decline,
  };
}
