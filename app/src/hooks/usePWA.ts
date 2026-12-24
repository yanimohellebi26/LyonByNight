"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISSED_KEY = "pwa-install-dismissed";

const never = () => () => {};

/** Opened from the home screen, not in a browser tab */
const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  ("standalone" in navigator && (navigator as { standalone?: boolean }).standalone === true);

function wasDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISSED_KEY) !== null;
  } catch {
    return false;
  }
}

export function usePWA() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const standalone = useSyncExternalStore(never, isStandalone, () => false);
  const dismissedBefore = useSyncExternalStore(never, wasDismissed, () => false);
  const [installedNow, setIsInstalled] = useState(false);
  const [dismissedNow, setIsDismissed] = useState(false);
  const isInstalled = standalone || installedNow;
  const isDismissed = dismissedBefore || dismissedNow;

  useEffect(() => {
    if (standalone) return;

    function handlePrompt(e: Event) {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    }

    function handleInstalled() {
      setIsInstalled(true);
      setDeferredPrompt(null);
    }

    window.addEventListener("beforeinstallprompt", handlePrompt);
    window.addEventListener("appinstalled", handleInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handlePrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, [standalone]);

  const canInstall = !!deferredPrompt && !isInstalled && !isDismissed;

  const promptInstall = useCallback(async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setIsInstalled(true);
    }
    setDeferredPrompt(null);
  }, [deferredPrompt]);

  const dismiss = useCallback(() => {
    setIsDismissed(true);
    localStorage.setItem(DISMISSED_KEY, "1");
  }, []);

  const isIOS = typeof navigator !== "undefined" && !isDismissed && /iPad|iPhone|iPod/.test(navigator.userAgent);

  return { canInstall, isInstalled, isIOS, promptInstall, dismiss };
}
