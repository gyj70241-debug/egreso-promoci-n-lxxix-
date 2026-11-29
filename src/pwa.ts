import { registerSW } from 'virtual:pwa-register';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface PWAControlsOptions {
  installButtons: Array<HTMLButtonElement | null>;
  iosModalBackdrop: HTMLElement | null;
  iosModalCloseButton: HTMLButtonElement | null;
  offlineBanner: HTMLElement | null;
}

function detectStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    nav.standalone === true
  );
}

function detectIOSDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent.toLowerCase();
  const isClassicIOS = /iphone|ipad|ipod/.test(ua);
  const isIPadOS =
    window.navigator.platform === 'MacIntel' &&
    typeof window.navigator.maxTouchPoints === 'number' &&
    window.navigator.maxTouchPoints > 1;
  return isClassicIOS || isIPadOS;
}

export function initPWA(options: PWAControlsOptions): {
  isIosGuideOpen: () => boolean;
  closeIosGuide: () => void;
} {
  // Registrar Service Worker con actualización automática
  try {
    registerSW({
      immediate: true,
      onRegisterError() {
        // Silencioso en entornos sin soporte de Service Worker
      },
    });
  } catch {
    // Continuar sin interrumpir la aplicación
  }

  let deferredPrompt: BeforeInstallPromptEvent | null = null;
  let isInstalled = detectStandaloneMode();
  const isIOS = detectIOSDevice();

  const buttons = options.installButtons.filter(
    (btn): btn is HTMLButtonElement => Boolean(btn)
  );

  function syncStandaloneClass(): void {
    document.body.classList.toggle('is-pwa-standalone', isInstalled);
  }

  function syncInstallButtons(): void {
    syncStandaloneClass();
    const shouldShow = !isInstalled && (Boolean(deferredPrompt) || isIOS);
    buttons.forEach((btn) => {
      btn.classList.toggle('is-hidden', !shouldShow);
      btn.hidden = !shouldShow;
      const labelEl = btn.querySelector<HTMLElement>('[data-pwa-install-label]');
      if (labelEl) {
        labelEl.textContent =
          !deferredPrompt && isIOS ? 'INSTALAR EN IOS' : 'INSTALAR APP';
      }
      btn.setAttribute(
        'aria-label',
        !deferredPrompt && isIOS
          ? 'INSTRUCCIONES PARA INSTALAR EN IPHONE O IPAD'
          : 'INSTALAR APLICACIÓN NATIVA EN ESTE DISPOSITIVO'
      );
    });
  }

  function openIosGuide(): void {
    if (!options.iosModalBackdrop) return;
    options.iosModalBackdrop.classList.add('is-open');
    options.iosModalBackdrop.setAttribute('aria-hidden', 'false');
    if (options.iosModalCloseButton) {
      window.setTimeout(() => options.iosModalCloseButton?.focus(), 20);
    }
  }

  function closeIosGuide(): void {
    if (!options.iosModalBackdrop) return;
    options.iosModalBackdrop.classList.remove('is-open');
    options.iosModalBackdrop.setAttribute('aria-hidden', 'true');
  }

  function isIosGuideOpen(): boolean {
    return Boolean(options.iosModalBackdrop?.classList.contains('is-open'));
  }

  async function handleInstallClick(): Promise<void> {
    if (isInstalled) return;
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === 'accepted') {
          isInstalled = true;
          deferredPrompt = null;
          syncInstallButtons();
        }
      } catch {
        // Usuario canceló o el navegador bloqueó el cuadro
      }
      return;
    }
    if (isIOS) {
      openIosGuide();
    }
  }

  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      void handleInstallClick();
    });
  });

  if (options.iosModalCloseButton) {
    options.iosModalCloseButton.addEventListener('click', closeIosGuide);
  }

  if (options.iosModalBackdrop) {
    options.iosModalBackdrop.addEventListener('click', (event) => {
      if (event.target === options.iosModalBackdrop) {
        closeIosGuide();
      }
    });
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    syncInstallButtons();
  });

  window.addEventListener('appinstalled', () => {
    isInstalled = true;
    deferredPrompt = null;
    closeIosGuide();
    syncInstallButtons();
  });

  const standaloneMedia = window.matchMedia('(display-mode: standalone)');
  if (typeof standaloneMedia.addEventListener === 'function') {
    standaloneMedia.addEventListener('change', () => {
      isInstalled = detectStandaloneMode();
      syncInstallButtons();
    });
  }

  // Indicador de estado sin conexión (Offline Mode)
  function syncOnlineStatus(): void {
    if (!options.offlineBanner) return;
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    options.offlineBanner.classList.toggle('is-visible', offline);
    options.offlineBanner.setAttribute('aria-hidden', offline ? 'false' : 'true');
  }

  window.addEventListener('online', syncOnlineStatus);
  window.addEventListener('offline', syncOnlineStatus);

  syncInstallButtons();
  syncOnlineStatus();

  return {
    isIosGuideOpen,
    closeIosGuide,
  };
}
