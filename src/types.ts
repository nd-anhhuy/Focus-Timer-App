export type PresetKey = '25-5' | '50-10' | 'custom';
export type Phase = 'focus' | 'break';
export type SoundType =
  | 'off'
  | 'brown'
  | 'pink'
  | 'rain'
  | 'cabin'
  | 'fireplace'
  | 'wind'
  | 'binaural'
  | 'coffee';
export type AlarmSoundType = 'beep' | 'chime' | 'bell' | 'mute';
export type NavTab = 'timer' | 'stats' | 'settings';
export type HeatmapMode = 'calendar' | 'weekhour';

export interface FocusSession {
  id: string;
  ts: number;
  durationMin: number;
  preset: string;
  tag: string;
  taskId?: string | null;
}

export interface FocusTask {
  id: string;
  text: string;
  done: boolean;
  focusMin: number;
}

export interface PersistedSettings {
  preset: PresetKey;
  customFocusMin: number;
  customBreakMin: number;
  autoNext: boolean;
  notifications: boolean;
  overtimeNotify: boolean;
  overtimeIntervalSec: number;
  alarmSound: AlarmSoundType;
  alarmVolume: number;
  focusOnlyAudio: boolean;
  volume: number;
  sound: SoundType;
  activeTaskId: string | null;
  sessions: FocusSession[];
  tasks: FocusTask[];
}

export const PRESET_CONFIG: Record<PresetKey, { focusMin: number; breakMin: number; label: string }> = {
  '25-5': { focusMin: 25, breakMin: 5, label: '25/5' },
  '50-10': { focusMin: 50, breakMin: 10, label: '50/10' },
  custom: { focusMin: 35, breakMin: 7, label: 'Custom' },
};

export const APP_ICON_URL = '/assets/aistudio/flash__1__e8bda979.png';
