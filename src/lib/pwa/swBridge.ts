/**
 * Reactive Service Worker Lifecycle Bridge for Thiên Mệnh AI.
 * Decouples Vite's virtual:pwa-register callback from React UI so users receive
 * calm, zero-data-loss automatic update notifications and 1-tap instant refresh.
 */

export type SWStatusState = {
  needRefresh: boolean;
  offlineReady: boolean;
  checking: boolean;
  upToDateCheckedAt: number | null;
  supported: boolean;
};

type Listener = (state: SWStatusState) => void;

let state: SWStatusState = {
  needRefresh: false,
  offlineReady: false,
  checking: false,
  upToDateCheckedAt: null,
  supported: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
};

const listeners = new Set<Listener>();
let registrationRef: ServiceWorkerRegistration | null = null;
let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let hasReloadedForUpdate = false;
let userApprovedUpdate = false;

function emit() {
  for (const listener of listeners) {
    listener(state);
  }
}

export function subscribeSWStatus(listener: Listener): () => void {
  listeners.add(listener);
  listener(state);
  return () => {
    listeners.delete(listener);
  };
}

export function getSWStatus(): SWStatusState {
  return state;
}

export function attachSWHandlers(params: {
  registration: ServiceWorkerRegistration | null;
  updateSW: (reloadPage?: boolean) => Promise<void>;
}) {
  registrationRef = params.registration;
  updateSWFn = params.updateSW;

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hasReloadedForUpdate) return;
      if (userApprovedUpdate) {
        hasReloadedForUpdate = true;
        window.location.reload();
      }
    });
  }
}

export function notifyNeedRefresh() {
  state = { ...state, needRefresh: true, checking: false };
  emit();
}

export function notifyOfflineReady() {
  state = { ...state, offlineReady: true, checking: false };
  emit();
}

export function dismissOfflineReady() {
  state = { ...state, offlineReady: false };
  emit();
}

export function dismissNeedRefresh() {
  state = { ...state, needRefresh: false };
  emit();
}

export async function applyPendingUpdate(): Promise<void> {
  hasReloadedForUpdate = false;
  userApprovedUpdate = true;
  if (updateSWFn) {
    try {
      await updateSWFn(true);
      return;
    } catch {
      // fall back to direct reload below
    }
  }
  if (registrationRef?.waiting) {
    registrationRef.waiting.postMessage({ type: 'SKIP_WAITING' });
    setTimeout(() => {
      if (!hasReloadedForUpdate) {
        hasReloadedForUpdate = true;
        window.location.reload();
      }
    }, 600);
    return;
  }
  window.location.reload();
}

export async function checkForUpdateNow(): Promise<'update-available' | 'up-to-date' | 'unsupported'> {
  if (!registrationRef) {
    state = { ...state, upToDateCheckedAt: Date.now(), checking: false };
    emit();
    return state.supported ? 'up-to-date' : 'unsupported';
  }
  state = { ...state, checking: true };
  emit();
  try {
    await registrationRef.update();
    if (registrationRef.waiting || state.needRefresh) {
      state = { ...state, needRefresh: true, checking: false };
      emit();
      return 'update-available';
    }
    state = { ...state, checking: false, upToDateCheckedAt: Date.now() };
    emit();
    return 'up-to-date';
  } catch {
    state = { ...state, checking: false, upToDateCheckedAt: Date.now() };
    emit();
    return 'up-to-date';
  }
}
