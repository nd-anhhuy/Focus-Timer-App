import { PersistedSettings, PRESET_CONFIG } from '../types';

export const STORAGE_KEY = 'minimal_pomodoro_v1';

export const DEFAULT_PERSISTED: PersistedSettings = {
  preset: '25-5',
  customFocusMin: 35,
  customBreakMin: 7,
  autoNext: false,
  notifications: false,
  overtimeNotify: false,
  overtimeIntervalSec: 60,
  alarmSound: 'beep',
  alarmVolume: 0.7,
  focusOnlyAudio: false,
  volume: 0.45,
  sound: 'off',
  activeTaskId: null,
  sessions: [],
  tasks: [],
};

export function checkLocalStorageAvailable(): boolean {
  try {
    const testKey = '__pomo_test__';
    localStorage.setItem(testKey, '1');
    localStorage.removeItem(testKey);
    return true;
  } catch {
    return false;
  }
}

function openIDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    try {
      if (typeof indexedDB === 'undefined') return reject(new Error('No IDB'));
      const req = indexedDB.open('minimal_pomodoro_db', 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('store')) {
          db.createObjectStore('store');
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    } catch (e) {
      reject(e);
    }
  });
}

export async function saveToIDB(key: string, val: PersistedSettings): Promise<void> {
  try {
    const db = await openIDB();
    const tx = db.transaction('store', 'readwrite');
    tx.objectStore('store').put(val, key);
  } catch {
    // Ignore IDB errors in restricted sandboxes
  }
}

export async function loadFromIDB(key: string): Promise<Partial<PersistedSettings> | null> {
  try {
    const db = await openIDB();
    return await new Promise((resolve) => {
      const tx = db.transaction('store', 'readonly');
      const req = tx.objectStore('store').get(key);
      req.onsuccess = () => resolve((req.result as Partial<PersistedSettings>) || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export function sanitizeLoadedState(
  parsed: Partial<PersistedSettings> | null | undefined
): PersistedSettings {
  const next: PersistedSettings = { ...DEFAULT_PERSISTED };
  if (!parsed || typeof parsed !== 'object') return next;

  if (Array.isArray(parsed.sessions)) next.sessions = parsed.sessions;
  if (Array.isArray(parsed.tasks)) next.tasks = parsed.tasks;
  if (typeof parsed.customFocusMin === 'number') {
    next.customFocusMin = Math.max(1, Math.min(180, parsed.customFocusMin));
  }
  if (typeof parsed.customBreakMin === 'number') {
    next.customBreakMin = Math.max(1, Math.min(60, parsed.customBreakMin));
  }
  if (parsed.preset && PRESET_CONFIG[parsed.preset]) {
    next.preset = parsed.preset;
  }
  if (typeof parsed.autoNext === 'boolean') next.autoNext = parsed.autoNext;
  if (typeof parsed.notifications === 'boolean') next.notifications = parsed.notifications;
  if (typeof parsed.overtimeNotify === 'boolean') next.overtimeNotify = parsed.overtimeNotify;
  if (typeof parsed.overtimeIntervalSec === 'number') {
    next.overtimeIntervalSec = parsed.overtimeIntervalSec;
  }
  if (typeof parsed.alarmSound === 'string') next.alarmSound = parsed.alarmSound;
  if (typeof parsed.alarmVolume === 'number') {
    next.alarmVolume = Math.min(1, Math.max(0, parsed.alarmVolume));
  }
  if (typeof parsed.focusOnlyAudio === 'boolean') next.focusOnlyAudio = parsed.focusOnlyAudio;
  if (typeof parsed.volume === 'number') {
    next.volume = Math.min(1, Math.max(0, parsed.volume));
  }
  if (typeof parsed.sound === 'string') next.sound = parsed.sound;
  if (typeof parsed.activeTaskId === 'string' || parsed.activeTaskId === null) {
    next.activeTaskId = parsed.activeTaskId;
  }

  return next;
}

export function loadInitialPersistedState(): {
  settings: PersistedSettings;
  hadLocalStorage: boolean;
} {
  let rawParsed: Partial<PersistedSettings> | null = null;
  let hadLocalStorage = false;

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      rawParsed = JSON.parse(raw) as Partial<PersistedSettings>;
      hadLocalStorage = true;
    }
  } catch {
    // Fallback below
  }

  if (!rawParsed) {
    try {
      if (window.name && window.name.startsWith('POMO_STATE:')) {
        rawParsed = JSON.parse(window.name.slice('POMO_STATE:'.length)) as Partial<PersistedSettings>;
      }
    } catch {
      // Ignore
    }
  }

  return {
    settings: sanitizeLoadedState(rawParsed),
    hadLocalStorage,
  };
}

export function persistState(payload: PersistedSettings): void {
  const payloadStr = JSON.stringify(payload, null, 2);
  try {
    localStorage.setItem(STORAGE_KEY, payloadStr);
  } catch {
    // Ignore storage quota / sandbox restrictions
  }
  try {
    window.name = 'POMO_STATE:' + JSON.stringify(payload);
  } catch {
    // Ignore
  }
  void saveToIDB('app_state', payload);
}

export function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function formatDuration(mins: number): string {
  if (!mins || mins <= 0) return '00m';
  if (mins < 1) return `${(Math.round(mins * 10) / 10).toFixed(1)}m`;
  const totalMins = Math.round(mins);
  if (totalMins < 60) {
    return `${String(totalMins).padStart(2, '0')}m`;
  }
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function dateKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function toLocalDateStr(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function toLocalTimeStr(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function sendDesktopNotification(enabled: boolean, title: string, body: string): void {
  if (!enabled) return;
  try {
    if (typeof Notification === 'undefined') return;
    if (Notification.permission === 'granted') {
      const n = new Notification(title, { body });
      n.onclick = () => {
        try {
          window.focus();
        } catch {
          // Ignore
        }
        n.close();
      };
    }
  } catch {
    // Ignore
  }
}
