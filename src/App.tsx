import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ManualSessionModal } from './components/ManualSessionModal';
import { SettingsView } from './components/SettingsView';
import { StatsView } from './components/StatsView';
import { TimerView } from './components/TimerView';
import {
  AlarmSoundType,
  APP_ICON_URL,
  FocusSession,
  NavTab,
  PersistedSettings,
  Phase,
  PRESET_CONFIG,
  PresetKey,
  SoundType,
} from './types';
import { audioEngine } from './utils/audio';
import {
  checkLocalStorageAvailable,
  dateKey,
  formatClock,
  formatDuration,
  loadFromIDB,
  loadInitialPersistedState,
  persistState,
  sanitizeLoadedState,
  sendDesktopNotification,
  STORAGE_KEY,
} from './utils/storage';

function getPhaseDurationSeconds(
  preset: PresetKey,
  phase: Phase,
  customFocusMin: number,
  customBreakMin: number
): number {
  if (preset === 'custom') {
    return (phase === 'focus' ? customFocusMin : customBreakMin) * 60;
  }
  const cfg = PRESET_CONFIG[preset];
  return (phase === 'focus' ? cfg.focusMin : cfg.breakMin) * 60;
}

export default function App() {
  const initialLoad = useMemo(() => loadInitialPersistedState(), []);
  const hasLocalStorage = useMemo(() => checkLocalStorageAvailable(), []);

  const [settings, setSettings] = useState<PersistedSettings>(initialLoad.settings);
  const [activeTab, setActiveTab] = useState<NavTab>('timer');
  const [phase, setPhase] = useState<Phase>('focus');

  const initialTotal = getPhaseDurationSeconds(
    initialLoad.settings.preset,
    'focus',
    initialLoad.settings.customFocusMin,
    initialLoad.settings.customBreakMin
  );

  const [total, setTotal] = useState<number>(initialTotal);
  const [remaining, setRemaining] = useState<number>(initialTotal);
  const [running, setRunning] = useState<boolean>(false);
  const [awaitingConfirm, setAwaitingConfirm] = useState<boolean>(false);
  const [overtimeSec, setOvertimeSec] = useState<number>(0);

  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [editingSession, setEditingSession] = useState<FocusSession | null>(null);
  const [toastMsg, setToastMsg] = useState<string>('');
  const [toastVisible, setToastVisible] = useState<boolean>(false);
  const [todayKeyState, setTodayKeyState] = useState<string>(() => dateKey(Date.now()));

  const toastTimerRef = useRef<number | null>(null);
  const lastTickRef = useRef<number | null>(null);
  const lastOvertimeStepRef = useRef<number>(0);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setToastVisible(true);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastVisible(false);
    }, 2400);
  }, []);

  // Keep refs to latest state for interval callbacks
  const stateRef = useRef({
    settings,
    phase,
    total,
    remaining,
    running,
    awaitingConfirm,
    overtimeSec,
  });
  stateRef.current = {
    settings,
    phase,
    total,
    remaining,
    running,
    awaitingConfirm,
    overtimeSec,
  };

  // Async IDB fallback hydration on mount
  useEffect(() => {
    let mounted = true;
    loadFromIDB('app_state').then((idbData) => {
      if (!mounted || !idbData) return;
      let hasLocalRaw = false;
      try {
        hasLocalRaw = Boolean(localStorage.getItem(STORAGE_KEY));
      } catch {
        hasLocalRaw = false;
      }
      if (!hasLocalStorage || !hasLocalRaw) {
        const sanitized = sanitizeLoadedState(idbData);
        setSettings(sanitized);
        if (!stateRef.current.running && !stateRef.current.awaitingConfirm) {
          const nextTotal = getPhaseDurationSeconds(
            sanitized.preset,
            stateRef.current.phase,
            sanitized.customFocusMin,
            sanitized.customBreakMin
          );
          setTotal(nextTotal);
          setRemaining(nextTotal);
        }
      }
    });
    return () => {
      mounted = false;
    };
  }, [hasLocalStorage]);

  // Persist settings whenever they change
  useEffect(() => {
    persistState(settings);
  }, [settings]);

  // Body classes & document title
  useEffect(() => {
    document.body.classList.toggle('is-break', phase === 'break' && !awaitingConfirm);
    document.body.classList.toggle('is-overtime', awaitingConfirm);

    if (awaitingConfirm) {
      document.title = `+${formatClock(overtimeSec)} — End Focus?`;
    } else if (running) {
      const pName = phase === 'focus' ? 'Focus' : 'Break';
      document.title = `${formatClock(remaining)} — ${pName}`;
    } else {
      document.title = 'Focus · Pomodoro — Minimal Focus Timer';
    }
  }, [phase, awaitingConfirm, overtimeSec, running, remaining]);

  // Sync ambience audio
  useEffect(() => {
    audioEngine.syncAmbience({
      sound: settings.sound,
      volume: settings.volume,
      focusOnlyAudio: settings.focusOnlyAudio,
      running,
      phase,
    });
  }, [settings.sound, settings.volume, settings.focusOnlyAudio, running, phase]);

  // Midnight rollover check
  useEffect(() => {
    let activeDay = dateKey(Date.now());
    let midnightTimeoutId: number | null = null;

    const scheduleMidnight = () => {
      const now = new Date();
      const nextMidnight = new Date(now);
      nextMidnight.setHours(24, 0, 0, 50);
      const ms = Math.max(1000, nextMidnight.getTime() - now.getTime());
      midnightTimeoutId = window.setTimeout(() => {
        activeDay = dateKey(Date.now());
        setTodayKeyState(activeDay);
        showToast('New day started — daily stats reset at 12:00 AM');
        scheduleMidnight();
      }, ms);
    };

    const intervalId = window.setInterval(() => {
      const currentDay = dateKey(Date.now());
      if (currentDay !== activeDay) {
        activeDay = currentDay;
        setTodayKeyState(activeDay);
      }
    }, 15000);

    scheduleMidnight();
    return () => {
      window.clearInterval(intervalId);
      if (midnightTimeoutId !== null) window.clearTimeout(midnightTimeoutId);
    };
  }, [showToast]);

  const startTimer = useCallback(() => {
    audioEngine.ensureContext();
    if (stateRef.current.settings.notifications) {
      try {
        if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
          Notification.requestPermission().catch(() => {});
        }
      } catch {
        // Ignore
      }
    }
    lastTickRef.current = Date.now();
    setRunning(true);
  }, []);

  const stopTimer = useCallback(() => {
    setRunning(false);
    lastTickRef.current = null;
  }, []);

  const switchPhase = useCallback(
    (nextPhase: Phase, resetTimer = true) => {
      setPhase(nextPhase);
      if (resetTimer) {
        stopTimer();
        setAwaitingConfirm(false);
        setOvertimeSec(0);
        lastOvertimeStepRef.current = 0;
        const s = stateRef.current.settings;
        const nextTotal = getPhaseDurationSeconds(
          s.preset,
          nextPhase,
          s.customFocusMin,
          s.customBreakMin
        );
        setTotal(nextTotal);
        setRemaining(nextTotal);
      }
    },
    [stopTimer]
  );

  const confirmEndFocus = useCallback(() => {
    const cur = stateRef.current;
    const elapsedSec = cur.awaitingConfirm
      ? cur.total + cur.overtimeSec
      : Math.max(0, cur.total - cur.remaining);
    const mins = Math.max(0.1, Math.round((elapsedSec / 60) * 10) / 10);

    stopTimer();
    setAwaitingConfirm(false);
    setOvertimeSec(0);
    lastOvertimeStepRef.current = 0;

    setSettings((prev) => {
      const activeTask = prev.activeTaskId
        ? prev.tasks.find((t) => t.id === prev.activeTaskId) || null
        : null;
      const updatedTasks = activeTask
        ? prev.tasks.map((t) =>
            t.id === activeTask.id
              ? { ...t, focusMin: Math.round(((Number(t.focusMin) || 0) + mins) * 10) / 10 }
              : t
          )
        : prev.tasks;

      const newSession: FocusSession = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ts: Date.now(),
        durationMin: mins,
        preset: PRESET_CONFIG[prev.preset].label,
        tag: activeTask ? activeTask.text : 'Focus Session',
        taskId: activeTask ? activeTask.id : null,
      };

      return {
        ...prev,
        tasks: updatedTasks,
        sessions: [newSession, ...prev.sessions],
      };
    });

    showToast(`Focus logged: ${formatDuration(mins)}`);
    switchPhase('break', true);

    if (cur.settings.autoNext) {
      window.setTimeout(() => startTimer(), 50);
    }
  }, [showToast, startTimer, stopTimer, switchPhase]);

  const completeBreakPhase = useCallback(() => {
    const cur = stateRef.current;
    stopTimer();
    audioEngine.playAlarm(cur.settings.alarmSound, cur.settings.alarmVolume, 'break');
    sendDesktopNotification(
      cur.settings.notifications,
      'Break Complete!',
      'Ready for your next focus session.'
    );
    showToast('Break complete! Ready to focus.');
    switchPhase('focus', true);
    if (cur.settings.autoNext) {
      window.setTimeout(() => startTimer(), 50);
    }
  }, [showToast, startTimer, stopTimer, switchPhase]);

  // Main timer tick interval
  useEffect(() => {
    if (!running) return;
    lastTickRef.current = Date.now();

    const id = window.setInterval(() => {
      const now = Date.now();
      const prevTick = lastTickRef.current ?? now;
      const elapsed = (now - prevTick) / 1000;
      lastTickRef.current = now;

      const cur = stateRef.current;
      if (cur.awaitingConfirm) {
        const nextOt = cur.overtimeSec + elapsed;
        setOvertimeSec(nextOt);
        const interval = cur.settings.overtimeIntervalSec;
        if (interval > 0) {
          const otStep = Math.floor(nextOt / interval);
          if (otStep > lastOvertimeStepRef.current) {
            lastOvertimeStepRef.current = otStep;
            audioEngine.playAlarm(cur.settings.alarmSound, cur.settings.alarmVolume, 'focus');
            if (cur.settings.overtimeNotify) {
              sendDesktopNotification(
                cur.settings.notifications,
                'Focus Overtime',
                `Still focusing (+${formatClock(nextOt)}). Click End Focus Session when ready.`
              );
            }
          }
        }
        return;
      }

      const nextRem = cur.remaining - elapsed;
      if (nextRem <= 0) {
        if (cur.phase === 'focus') {
          setAwaitingConfirm(true);
          setOvertimeSec(Math.abs(nextRem));
          setRemaining(0);
          lastOvertimeStepRef.current = 0;
          audioEngine.playAlarm(cur.settings.alarmSound, cur.settings.alarmVolume, 'focus');
          sendDesktopNotification(
            cur.settings.notifications,
            'Focus Complete!',
            'Time for a break — or keep going in overtime. Click End Focus Session when ready.'
          );
          showToast('Focus complete! Counting overtime until you confirm.');
        } else {
          completeBreakPhase();
        }
      } else {
        setRemaining(nextRem);
      }
    }, 250);

    return () => window.clearInterval(id);
  }, [running, completeBreakPhase, showToast]);

  const handleReset = useCallback(() => {
    stopTimer();
    setAwaitingConfirm(false);
    setOvertimeSec(0);
    lastOvertimeStepRef.current = 0;
    const nextTotal = getPhaseDurationSeconds(
      settings.preset,
      phase,
      settings.customFocusMin,
      settings.customBreakMin
    );
    setTotal(nextTotal);
    setRemaining(nextTotal);
  }, [phase, settings.customBreakMin, settings.customFocusMin, settings.preset, stopTimer]);

  // Global keyboard shortcuts (Space / R)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (stateRef.current.awaitingConfirm) {
          confirmEndFocus();
        } else if (stateRef.current.running) {
          stopTimer();
        } else {
          startTimer();
        }
      } else if (e.key === 'r' || e.key === 'R') {
        handleReset();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [confirmEndFocus, handleReset, startTimer, stopTimer]);

  const handleSelectPreset = (nextPreset: PresetKey) => {
    if (running || awaitingConfirm || remaining < total) {
      showToast('End or reset the current session before changing mode');
      return;
    }
    stopTimer();
    setAwaitingConfirm(false);
    setOvertimeSec(0);
    lastOvertimeStepRef.current = 0;
    const nextTotal = getPhaseDurationSeconds(
      nextPreset,
      phase,
      settings.customFocusMin,
      settings.customBreakMin
    );
    setSettings((prev) => ({ ...prev, preset: nextPreset }));
    setTotal(nextTotal);
    setRemaining(nextTotal);
  };

  const handleUpdateCustomDurations = (focusMin: number, breakMin: number) => {
    const fMin = Math.max(1, Math.min(180, focusMin || 35));
    const bMin = Math.max(1, Math.min(60, breakMin || 7));
    setSettings((prev) => ({ ...prev, customFocusMin: fMin, customBreakMin: bMin }));
    if (settings.preset === 'custom' && !running && !awaitingConfirm) {
      const nextTotal = (phase === 'focus' ? fMin : bMin) * 60;
      setTotal(nextTotal);
      setRemaining(nextTotal);
    }
  };

  const handleNotificationToggle = async (wantOn: boolean) => {
    if (!wantOn) {
      setSettings((prev) => ({ ...prev, notifications: false }));
      return;
    }
    try {
      if (typeof Notification === 'undefined') {
        setSettings((prev) => ({ ...prev, notifications: false }));
        showToast('Notifications are not supported in this browser');
        return;
      }
      if (Notification.permission === 'granted') {
        setSettings((prev) => ({ ...prev, notifications: true }));
        showToast('Desktop notifications enabled');
      } else if (Notification.permission === 'denied') {
        setSettings((prev) => ({ ...prev, notifications: false }));
        showToast('Notifications blocked in browser settings');
      } else {
        const perm = await Notification.requestPermission();
        if (perm === 'granted') {
          setSettings((prev) => ({ ...prev, notifications: true }));
          showToast('Desktop notifications enabled');
        } else {
          setSettings((prev) => ({ ...prev, notifications: false }));
          showToast('Notification permission not granted');
        }
      }
    } catch {
      setSettings((prev) => ({ ...prev, notifications: false }));
      showToast('Desktop notifications require opening via localhost or HTTPS');
    }
  };

  const todaySessions = useMemo(
    () => settings.sessions.filter((s) => dateKey(s.ts) === todayKeyState),
    [settings.sessions, todayKeyState]
  );

  const activeTask = settings.activeTaskId
    ? settings.tasks.find((t) => t.id === settings.activeTaskId) || null
    : null;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <img src={APP_ICON_URL} alt="Focus Pomodoro icon" className="brand-icon" />
          <div className="brand-text">
            <div className="brand-title-row">
              <span>Focus &middot; Pomodoro</span>
              <span className="brand-dot" aria-hidden="true" />
            </div>
            <span className="brand-subtitle">Powered by HuyNDA</span>
          </div>
        </div>
        <nav className="nav-tabs" aria-label="Primary navigation">
          {(
            [
              { id: 'timer', label: 'Timer' },
              { id: 'stats', label: 'Statistics' },
              { id: 'settings', label: 'Settings' },
            ] as { id: NavTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`nav-tab${activeTab === tab.id ? ' active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </header>

      {activeTab === 'timer' && (
        <TimerView
          preset={settings.preset}
          phase={phase}
          customFocusMin={settings.customFocusMin}
          customBreakMin={settings.customBreakMin}
          remaining={remaining}
          total={total}
          running={running}
          awaitingConfirm={awaitingConfirm}
          overtimeSec={overtimeSec}
          autoNext={settings.autoNext}
          notifications={settings.notifications}
          focusOnlyAudio={settings.focusOnlyAudio}
          sound={settings.sound}
          volume={settings.volume}
          hasLocalStorage={hasLocalStorage}
          todaySessions={todaySessions}
          tasks={settings.tasks}
          activeTaskId={settings.activeTaskId}
          onSelectPreset={handleSelectPreset}
          onSelectPhase={(p) => switchPhase(p, true)}
          onUpdateCustomDurations={handleUpdateCustomDurations}
          onStartPauseOrConfirm={() => {
            if (awaitingConfirm) confirmEndFocus();
            else if (running) stopTimer();
            else startTimer();
          }}
          onReset={handleReset}
          onEndSession={() => {
            if (phase === 'focus') confirmEndFocus();
          }}
          onSkip={() => {
            if (awaitingConfirm) {
              confirmEndFocus();
              return;
            }
            stopTimer();
            switchPhase(phase === 'focus' ? 'break' : 'focus', true);
          }}
          onToggleAutoNext={(checked) =>
            setSettings((prev) => ({ ...prev, autoNext: checked }))
          }
          onToggleNotifications={(checked) => void handleNotificationToggle(checked)}
          onToggleFocusOnlyAudio={(checked) =>
            setSettings((prev) => ({ ...prev, focusOnlyAudio: checked }))
          }
          onSelectSound={(sound: SoundType) => {
            audioEngine.ensureContext();
            setSettings((prev) => ({ ...prev, sound }));
          }}
          onChangeVolume={(volume: number) =>
            setSettings((prev) => ({ ...prev, volume }))
          }
          onAddTask={(text: string) => {
            const newId = `t-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
            setSettings((prev) => ({
              ...prev,
              tasks: [{ id: newId, text, done: false, focusMin: 0 }, ...prev.tasks],
              activeTaskId: prev.activeTaskId ?? newId,
            }));
          }}
          onToggleTaskDone={(id: string, done: boolean) => {
            setSettings((prev) => ({
              ...prev,
              tasks: prev.tasks.map((t) => (t.id === id ? { ...t, done } : t)),
            }));
          }}
          onSelectTask={(id: string) => {
            const task = settings.tasks.find((t) => t.id === id);
            const nextId = settings.activeTaskId === id ? null : id;
            setSettings((prev) => ({ ...prev, activeTaskId: nextId }));
            if (nextId && task) showToast(`Active task: ${task.text}`);
          }}
          onDeleteTask={(id: string) => {
            setSettings((prev) => ({
              ...prev,
              tasks: prev.tasks.filter((t) => t.id !== id),
              activeTaskId: prev.activeTaskId === id ? null : prev.activeTaskId,
            }));
          }}
          onClearAllTasks={() => {
            if (settings.tasks.length === 0) {
              showToast('No tasks to clear');
              return;
            }
            setSettings((prev) => ({ ...prev, tasks: [], activeTaskId: null }));
            showToast('All tasks cleared');
          }}
        />
      )}

      {activeTab === 'stats' && (
        <StatsView
          sessions={settings.sessions}
          onOpenAddModal={() => {
            setEditingSession(null);
            setModalOpen(true);
          }}
          onEditSession={(session) => {
            setEditingSession(session);
            setModalOpen(true);
          }}
          onDeleteSession={(id) => {
            setSettings((prev) => ({
              ...prev,
              sessions: prev.sessions.filter((s) => s.id !== id),
            }));
            showToast('Session deleted');
          }}
          onLoadSampleData={() => {
            const now = Date.now();
            const hourMs = 3600 * 1000;
            const dayMs = 24 * hourMs;
            const tags = ['Deep Work', 'System Design', 'Code Review', 'Reading', 'Writing'];
            const sample: FocusSession[] = [];
            for (let d = 0; d < 10; d++) {
              const count = d === 0 ? 3 : d % 3 === 0 ? 4 : 2;
              const hours = [9, 14, 16, 20];
              for (let i = 0; i < count; i++) {
                const base = new Date(now - d * dayMs);
                base.setHours(hours[i % hours.length], 15, 0, 0);
                const use50 = (d + i) % 2 === 0;
                sample.push({
                  id: `sample-${d}-${i}`,
                  ts: base.getTime(),
                  durationMin: use50 ? 50 : 25,
                  preset: use50 ? '50/10' : '25/5',
                  tag: tags[(d + i) % tags.length],
                });
              }
            }
            sample.sort((a, b) => b.ts - a.ts);
            setSettings((prev) => ({ ...prev, sessions: sample }));
            showToast('Sample statistics loaded');
          }}
          onExportJson={() => {
            const blob = new Blob([JSON.stringify(settings.sessions, null, 2)], {
              type: 'application/json',
            });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `pomodoro-sessions-${dateKey(Date.now())}.json`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
            showToast('Exported sessions JSON');
          }}
          onImportJson={(imported) => {
            setSettings((prev) => ({ ...prev, sessions: imported }));
            showToast(`Imported ${imported.length} sessions`);
          }}
          onResetAllData={() => {
            setSettings((prev) => ({ ...prev, sessions: [] }));
            showToast('All saved session data has been reset');
          }}
          onNotifyToast={showToast}
        />
      )}

      {activeTab === 'settings' && (
        <SettingsView
          alarmSound={settings.alarmSound}
          alarmVolume={settings.alarmVolume}
          overtimeIntervalSec={settings.overtimeIntervalSec}
          overtimeNotify={settings.overtimeNotify}
          notifications={settings.notifications}
          autoNext={settings.autoNext}
          focusOnlyAudio={settings.focusOnlyAudio}
          onChangeAlarmSound={(alarmSound: AlarmSoundType) =>
            setSettings((prev) => ({ ...prev, alarmSound }))
          }
          onTestAlarm={() =>
            audioEngine.playAlarm(settings.alarmSound, settings.alarmVolume, phase)
          }
          onChangeAlarmVolume={(alarmVolume: number) =>
            setSettings((prev) => ({ ...prev, alarmVolume }))
          }
          onChangeOvertimeInterval={(overtimeIntervalSec: number) =>
            setSettings((prev) => ({ ...prev, overtimeIntervalSec }))
          }
          onToggleOvertimeNotify={(overtimeNotify: boolean) =>
            setSettings((prev) => ({ ...prev, overtimeNotify }))
          }
          onToggleNotifications={(checked: boolean) => void handleNotificationToggle(checked)}
          onTestNotification={() => {
            if (!settings.notifications) {
              showToast('Enable Desktop Push Notifications first');
              return;
            }
            sendDesktopNotification(
              settings.notifications,
              'Pomodoro Test Alert',
              'Notifications are working!'
            );
            showToast('Sent test notification');
          }}
          onToggleAutoNext={(autoNext: boolean) =>
            setSettings((prev) => ({ ...prev, autoNext }))
          }
          onToggleFocusOnlyAudio={(focusOnlyAudio: boolean) =>
            setSettings((prev) => ({ ...prev, focusOnlyAudio }))
          }
        />
      )}

      <ManualSessionModal
        open={modalOpen}
        editingSession={editingSession}
        defaultPresetLabel={PRESET_CONFIG[settings.preset].label}
        defaultFocusMin={
          settings.preset === 'custom'
            ? settings.customFocusMin
            : PRESET_CONFIG[settings.preset].focusMin
        }
        defaultTag={activeTask ? activeTask.text : ''}
        onClose={() => {
          setModalOpen(false);
          setEditingSession(null);
        }}
        onSave={({ ts, durationMin, preset, tag, editingId }) => {
          setSettings((prev) => {
            let nextSessions: FocusSession[];
            if (editingId) {
              nextSessions = prev.sessions.map((s) =>
                s.id === editingId ? { ...s, ts, durationMin, preset, tag } : s
              );
            } else {
              nextSessions = [
                ...prev.sessions,
                {
                  id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  ts,
                  durationMin,
                  preset,
                  tag,
                },
              ];
            }
            nextSessions.sort((a, b) => b.ts - a.ts);
            return { ...prev, sessions: nextSessions };
          });
          showToast(
            editingId ? 'Session updated' : `Added ${formatDuration(durationMin)} focus session`
          );
          setModalOpen(false);
          setEditingSession(null);
        }}
        onNotifyToast={showToast}
      />

      <div className={`toast${toastVisible ? ' show' : ''}`} role="status" aria-live="polite">
        {toastMsg}
      </div>
    </div>
  );
}
