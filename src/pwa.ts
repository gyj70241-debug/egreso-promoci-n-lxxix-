import { registerSW } from 'virtual:pwa-register';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface PWAControlsOptions {
  installButtons: Array<HTMLButtonElement | null>;
  installModalBackdrop: HTMLElement | null;
  installModalTitle: HTMLElement | null;
  installModalSubtitle: HTMLElement | null;
  installModalSteps: HTMLOListElement | null;
  installModalOpenTabLink: HTMLAnchorElement | null;
  installModalCopyBtn: HTMLButtonElement | null;
  installModalCloseButton: HTMLButtonElement | null;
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

function detectInsideIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function detectPlatform(): {
  isIOS: boolean;
  isAndroid: boolean;
  isMacSafari: boolean;
} {
  if (typeof window === 'undefined') {
    return { isIOS: false, isAndroid: false, isMacSafari: false };
  }
  const ua = window.navigator.userAgent.toLowerCase();
  const isClassicIOS = /iphone|ipad|ipod/.test(ua);
  const isIPadOS =
    window.navigator.platform === 'MacIntel' &&
    typeof window.navigator.maxTouchPoints === 'number' &&
    window.navigator.maxTouchPoints > 1;
  const isIOS = isClassicIOS || isIPadOS;
  const isAndroid = /android/.test(ua);
  const isMacSafari =
    !isIOS &&
    /macintosh/.test(ua) &&
    /safari/.test(ua) &&
    !/chrome|chromium|edg|firefox/.test(ua);
  return { isIOS, isAndroid, isMacSafari };
}

export function initPWA(options: PWAControlsOptions): {
  isInstallGuideOpen: () => boolean;
  closeInstallGuide: () => void;
} {
  // Registrar Service Worker con actualización automática inmediata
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
  const inIframe = detectInsideIframe();
  const platform = detectPlatform();

  const buttons = options.installButtons.filter(
    (btn): btn is HTMLButtonElement => Boolean(btn)
  );

  function syncStandaloneClass(): void {
    document.body.classList.toggle('is-pwa-standalone', isInstalled);
  }

  function syncInstallButtons(): void {
    syncStandaloneClass();
    // Mostrar siempre el botón de instalación en cualquier dispositivo/navegador mientras no esté ya instalada
    const shouldShow = !isInstalled;
    buttons.forEach((btn) => {
      btn.classList.toggle('is-hidden', !shouldShow);
      btn.hidden = !shouldShow;
      const labelEl = btn.querySelector<HTMLElement>('[data-pwa-install-label]');
      if (labelEl) {
        if (!deferredPrompt && platform.isIOS) {
          labelEl.textContent = 'INSTALAR EN IOS';
        } else {
          labelEl.textContent = 'INSTALAR APP';
        }
      }
      btn.setAttribute(
        'aria-label',
        'INSTALAR APLICACIÓN NATIVA EN ESTE DISPOSITIVO'
      );
    });
  }

  function populateInstallGuide(): void {
    const titleEl = options.installModalTitle;
    const subEl = options.installModalSubtitle;
    const stepsEl = options.installModalSteps;
    const openLink = options.installModalOpenTabLink;
    const copyBtn = options.installModalCopyBtn;

    if (openLink) {
      openLink.href = window.location.href;
      openLink.classList.toggle('is-hidden', !inIframe);
      openLink.hidden = !inIframe;
    }

    if (copyBtn) {
      copyBtn.classList.toggle('is-hidden', !inIframe);
      copyBtn.hidden = !inIframe;
      copyBtn.textContent = 'COPIAR ENLACE';
    }

    if (!titleEl || !subEl || !stepsEl) return;

    const steps: string[] = [];

    if (inIframe) {
      titleEl.textContent = 'INSTALAR APLICACIÓN NATIVA';
      subEl.textContent =
        'PARA QUE EL NAVEGADOR HABILITE LA INSTALACIÓN NATIVA EN ESTE DISPOSITIVO, ABRA LA APLICACIÓN EN UNA PESTAÑA INDEPENDIENTE:';
      steps.push(
        'PULSE <strong>ABRIR EN NAVEGADOR</strong> AQUÍ ABAJO (O COPIE EL ENLACE EN CHROME, EDGE O SAFARI).'
      );
      if (platform.isIOS) {
        steps.push(
          'EN SAFARI, PULSE <strong>COMPARTIR</strong> Y SELECCIONE <strong>AGREGAR A PANTALLA DE INICIO</strong>.'
        );
      } else if (platform.isAndroid) {
        steps.push(
          'EN LA NUEVA PESTAÑA, PULSE <strong>INSTALAR APP</strong> O EN EL MENÚ <strong>⋮</strong> ELIJA <strong>INSTALAR APLICACIÓN</strong>.'
        );
      } else {
        steps.push(
          'EN LA NUEVA PESTAÑA, PULSE <strong>INSTALAR APP</strong> O EL ÍCONO DE INSTALACIÓN EN LA BARRA DE DIRECCIONES.'
        );
      }
      steps.push(
        'LA APLICACIÓN SE ABRIRÁ EN PANTALLA COMPLETA COMO UNA APP NATIVA SIN BARRAS DEL NAVEGADOR.'
      );
    } else if (platform.isIOS) {
      titleEl.textContent = 'INSTALAR EN IPHONE / IPAD';
      subEl.textContent =
        'SIGA ESTOS PASOS PARA INSTALAR PARANINFO "LIBERTAD" EN SU PANTALLA DE INICIO:';
      steps.push(
        'PULSE EL BOTÓN <strong>COMPARTIR</strong> EN LA BARRA DE SAFARI.'
      );
      steps.push(
        'DESLICE HACIA ABAJO Y SELECCIONE <strong>AGREGAR A PANTALLA DE INICIO</strong>.'
      );
      steps.push(
        'PULSE <strong>AGREGAR</strong> PARA ABRIR EL SISTEMA EN TODA LA PANTALLA COMO APP NATIVA.'
      );
    } else if (platform.isAndroid) {
      titleEl.textContent = 'INSTALAR EN ANDROID';
      subEl.textContent =
        'INSTALE LA APLICACIÓN NATIVA EN SU CELULAR O TABLET ANDROID PARA ACCESO INMEDIATO EN PANTALLA COMPLETA:';
      steps.push(
        'PULSE EL MENÚ DEL NAVEGADOR <strong>⋮</strong> EN LA ESQUINA SUPERIOR DERECHA.'
      );
      steps.push(
        'SELECCIONE <strong>INSTALAR APLICACIÓN</strong> O <strong>AGREGAR A LA PANTALLA PRINCIPAL</strong>.'
      );
      steps.push(
        'CONFIRME PULSANDO <strong>INSTALAR</strong> PARA CREAR EL ÍCONO NATIVO EN SU DISPOSITIVO.'
      );
    } else if (platform.isMacSafari) {
      titleEl.textContent = 'INSTALAR EN MACOS SAFARI';
      subEl.textContent =
        'AGREGUE ESTA APLICACIÓN AL DOCK DE SU MAC PARA EJECUTARLA EN VENTANA INDEPENDIENTE:';
      steps.push(
        'EN LA BARRA SUPERIOR DE SAFARI, ABRA EL MENÚ <strong>ARCHIVO</strong> (O EL BOTÓN <strong>COMPARTIR</strong>).'
      );
      steps.push('SELECCIONE <strong>AGREGAR AL DOCK...</strong>.');
      steps.push(
        'CONFIRME PULSANDO <strong>AGREGAR</strong> PARA CREAR LA APLICACIÓN NATIVA.'
      );
    } else {
      titleEl.textContent = 'INSTALAR EN PC O TABLET';
      subEl.textContent =
        'PUEDE INSTALAR PARANINFO "LIBERTAD" COMO APLICACIÓN DE ESCRITORIO NATIVA EN CHROME O EDGE:';
      steps.push(
        'PULSE EL ÍCONO DE <strong>INSTALAR</strong> EN EL EXTREMO DERECHO DE LA BARRA DE DIRECCIONES.'
      );
      steps.push(
        'TAMBIÉN PUEDE ABRIR EL MENÚ DEL NAVEGADOR Y ELEGIR <strong>GUARDAR Y COMPARTIR → INSTALAR PÁGINA COMO APLICACIÓN</strong> (O <strong>APLICACIONES → INSTALAR</strong> EN EDGE).'
      );
      steps.push(
        'LA APP SE EJECUTARÁ CON SU PROPIO ÍCONO Y VENTANA A PANTALLA COMPLETA.'
      );
    }

    stepsEl.innerHTML = steps.map((item) => `<li>${item}</li>`).join('');
  }

  function openInstallGuide(): void {
    if (!options.installModalBackdrop) return;
    populateInstallGuide();
    options.installModalBackdrop.classList.add('is-open');
    options.installModalBackdrop.setAttribute('aria-hidden', 'false');
    if (options.installModalCloseButton) {
      window.setTimeout(() => options.installModalCloseButton?.focus(), 20);
    }
  }

  function closeInstallGuide(): void {
    if (!options.installModalBackdrop) return;
    options.installModalBackdrop.classList.remove('is-open');
    options.installModalBackdrop.setAttribute('aria-hidden', 'true');
  }

  function isInstallGuideOpen(): boolean {
    return Boolean(options.installModalBackdrop?.classList.contains('is-open'));
  }

  async function handleInstallClick(): Promise<void> {
    if (isInstalled) return;
    if (deferredPrompt) {
      try {
        const promptEvent = deferredPrompt;
        deferredPrompt = null;
        await promptEvent.prompt();
        const { outcome } = await promptEvent.userChoice;
        if (outcome === 'accepted') {
          isInstalled = true;
          closeInstallGuide();
        }
        syncInstallButtons();
        return;
      } catch {
        deferredPrompt = null;
      }
    }
    openInstallGuide();
  }

  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      void handleInstallClick();
    });
  });

  if (options.installModalCopyBtn) {
    options.installModalCopyBtn.addEventListener('click', async () => {
      const btn = options.installModalCopyBtn;
      if (!btn) return;
      try {
        await navigator.clipboard.writeText(window.location.href);
        btn.textContent = '¡ENLACE COPIADO!';
      } catch {
        btn.textContent = 'COPIE LA URL DE LA BARRA';
      }
      window.setTimeout(() => {
        if (options.installModalCopyBtn) {
          options.installModalCopyBtn.textContent = 'COPIAR ENLACE';
        }
      }, 2400);
    });
  }

  if (options.installModalCloseButton) {
    options.installModalCloseButton.addEventListener('click', closeInstallGuide);
  }

  if (options.installModalBackdrop) {
    options.installModalBackdrop.addEventListener('click', (event) => {
      if (event.target === options.installModalBackdrop) {
        closeInstallGuide();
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
    closeInstallGuide();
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
    isInstallGuideOpen,
    closeInstallGuide,
  };
}
