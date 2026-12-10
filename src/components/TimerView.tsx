import React, { useState } from 'react';
import { FocusSession, FocusTask, Phase, PresetKey, SoundType } from '../types';
import { formatClock, formatDuration } from '../utils/storage';

interface TimerViewProps {
  preset: PresetKey;
  phase: Phase;
  customFocusMin: number;
  customBreakMin: number;
  remaining: number;
  total: number;
  running: boolean;
  awaitingConfirm: boolean;
  overtimeSec: number;
  autoNext: boolean;
  notifications: boolean;
  focusOnlyAudio: boolean;
  sound: SoundType;
  volume: number;
  hasLocalStorage: boolean;
  todaySessions: FocusSession[];
  tasks: FocusTask[];
  activeTaskId: string | null;
  onSelectPreset: (preset: PresetKey) => void;
  onSelectPhase: (phase: Phase) => void;
  onUpdateCustomDurations: (focusMin: number, breakMin: number) => void;
  onStartPauseOrConfirm: () => void;
  onReset: () => void;
  onEndSession: () => void;
  onSkip: () => void;
  onToggleAutoNext: (checked: boolean) => void;
  onToggleNotifications: (checked: boolean) => void;
  onToggleFocusOnlyAudio: (checked: boolean) => void;
  onSelectSound: (sound: SoundType) => void;
  onChangeVolume: (vol: number) => void;
  onAddTask: (text: string) => void;
  onToggleTaskDone: (id: string, done: boolean) => void;
  onSelectTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onClearAllTasks: () => void;
}

const RADIUS = 98;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const SOUND_OPTIONS: { id: SoundType; label: string; title?: string }[] = [
  { id: 'off', label: 'Off' },
  { id: 'brown', label: 'Brown Noise' },
  { id: 'pink', label: 'Pink Noise', title: 'Balanced 1/f Pink Noise' },
  { id: 'rain', label: 'Rain', title: 'Speech-Shielded Masking Rain (Office)' },
  { id: 'cabin', label: 'Airplane Cabin' },
  { id: 'fireplace', label: 'Fireplace', title: 'Warm Hearth & Crackling Fire' },
  { id: 'wind', label: 'Forest Wind', title: 'Soft Forest Breeze' },
  { id: 'binaural', label: '40Hz Focus', title: '40Hz Gamma Focus + Warm Pad (Headphones recommended)' },
  { id: 'coffee', label: 'Coffee Shop', title: 'Cozy Café Murmur & Soft Clinks' },
];

function SoundIcon({ id }: { id: SoundType }) {
  switch (id) {
    case 'off':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="1" y1="1" x2="23" y2="23" />
          <path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6" />
          <path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23" />
        </svg>
      );
    case 'brown':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 12h3l2-6 4 12 3-8 2 4h6" />
        </svg>
      );
    case 'pink':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 12h2l2-4 3 8 3-10 3 12 2-6h3" />
        </svg>
      );
    case 'rain':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242" />
          <path d="M16 14v6" />
          <path d="M8 14v6" />
          <path d="M12 16v6" />
        </svg>
      );
    case 'cabin':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z" />
        </svg>
      );
    case 'fireplace':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" />
        </svg>
      );
    case 'wind':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2" />
          <path d="M9.6 4.6A2 2 0 1 1 11 8H2" />
          <path d="M12.6 19.4A2 2 0 1 0 14 16H2" />
        </svg>
      );
    case 'binaural':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
          <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
        </svg>
      );
    case 'coffee':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17 8h1a4 4 0 1 1 0 8h-1" />
          <path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z" />
          <line x1="6" y1="2" x2="6" y2="4" />
          <line x1="10" y1="2" x2="10" y2="4" />
          <line x1="14" y1="2" x2="14" y2="4" />
        </svg>
      );
  }
}

export const TimerView: React.FC<TimerViewProps> = ({
  preset,
  phase,
  customFocusMin,
  customBreakMin,
  remaining,
  total,
  running,
  awaitingConfirm,
  overtimeSec,
  autoNext,
  notifications,
  focusOnlyAudio,
  sound,
  volume,
  hasLocalStorage,
  todaySessions,
  tasks,
  activeTaskId,
  onSelectPreset,
  onSelectPhase,
  onUpdateCustomDurations,
  onStartPauseOrConfirm,
  onReset,
  onEndSession,
  onSkip,
  onToggleAutoNext,
  onToggleNotifications,
  onToggleFocusOnlyAudio,
  onSelectSound,
  onChangeVolume,
  onAddTask,
  onToggleTaskDone,
  onSelectTask,
  onDeleteTask,
  onClearAllTasks,
}) => {
  const [newTaskText, setNewTaskText] = useState('');
  const [hoverSessionLabel, setHoverSessionLabel] = useState<string | null>(null);
  const [confirmClearTasks, setConfirmClearTasks] = useState(false);

  const isSessionLocked = running || awaitingConfirm || remaining < total;
  const clockStr = awaitingConfirm ? `+${formatClock(overtimeSec)}` : formatClock(remaining);
  const progress = awaitingConfirm ? 1 : total > 0 ? remaining / total : 0;
  const strokeDashoffset = awaitingConfirm ? 0 : CIRCUMFERENCE * (1 - progress);
  const hasElapsedFocus = phase === 'focus' && total - remaining >= 1;

  const todayCount = todaySessions.length;
  const todayMin = todaySessions.reduce((acc, s) => acc + (Number(s.durationMin) || 0), 0);
  const activeTask = activeTaskId ? tasks.find((t) => t.id === activeTaskId) || null : null;

  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();

  const handleAddTaskSubmit = () => {
    const trimmed = newTaskText.trim();
    if (!trimmed) return;
    onAddTask(trimmed);
    setNewTaskText('');
  };

  const handleClearTasksClick = () => {
    if (tasks.length === 0) {
      onClearAllTasks();
      return;
    }
    if (!confirmClearTasks) {
      setConfirmClearTasks(true);
      window.setTimeout(() => setConfirmClearTasks(false), 3000);
      return;
    }
    setConfirmClearTasks(false);
    onClearAllTasks();
  };

  return (
    <main className="view-panel">
      <section className="card timer-card">
        <div className="controls-top">
          <div className="segmented" role="group" aria-label="Timer preset">
            {(['25-5', '50-10', 'custom'] as PresetKey[]).map((key) => (
              <button
                key={key}
                type="button"
                className={`seg-btn${preset === key ? ' active' : ''}`}
                disabled={isSessionLocked}
                title={isSessionLocked ? 'End or reset the current session to change mode' : ''}
                onClick={() => onSelectPreset(key)}
              >
                {key === '25-5' ? '25 / 5 min' : key === '50-10' ? '50 / 10 min' : 'Custom'}
              </button>
            ))}
          </div>
          <div className="segmented" role="group" aria-label="Phase">
            <button
              type="button"
              className={`seg-btn${phase === 'focus' ? ' active' : ''}`}
              onClick={() => onSelectPhase('focus')}
            >
              Focus
            </button>
            <button
              type="button"
              className={`seg-btn${phase === 'break' ? ' active' : ''}`}
              onClick={() => onSelectPhase('break')}
            >
              Break
            </button>
          </div>
        </div>

        {preset === 'custom' && (
          <div className="custom-dur-row">
            <label className="inline-flex items-center gap-1.5">
              <span>Focus (m)</span>
              <input
                type="number"
                min={1}
                max={180}
                className="mini-num"
                value={customFocusMin}
                disabled={isSessionLocked}
                onChange={(e) => onUpdateCustomDurations(Number(e.target.value) || 35, customBreakMin)}
              />
            </label>
            <label className="inline-flex items-center gap-1.5">
              <span>Break (m)</span>
              <input
                type="number"
                min={1}
                max={60}
                className="mini-num"
                value={customBreakMin}
                disabled={isSessionLocked}
                onChange={(e) => onUpdateCustomDurations(customFocusMin, Number(e.target.value) || 7)}
              />
            </label>
          </div>
        )}

        <div className="ring-wrap">
          <svg className="ring-svg" viewBox="0 0 220 220" aria-hidden="true">
            <circle className="ring-track" cx="110" cy="110" r={RADIUS} />
            <circle
              className="ring-progress"
              cx="110"
              cy="110"
              r={RADIUS}
              style={{
                strokeDasharray: `${CIRCUMFERENCE} ${CIRCUMFERENCE}`,
                strokeDashoffset,
              }}
            />
          </svg>
          <div className="ring-center">
            <span className="phase-badge">
              {awaitingConfirm ? 'Overtime · Focus' : phase === 'focus' ? 'Focus' : 'Break'}
            </span>
            <div className="time-display">{clockStr}</div>
            <div className="time-sub">
              {awaitingConfirm
                ? 'Counting overtime — click to end'
                : `${todayCount} ${todayCount === 1 ? 'session' : 'sessions'} today · ${formatDuration(todayMin)}`}
            </div>
          </div>
        </div>

        <div className={`active-task-pill${activeTask ? ' has-task' : ''}`}>
          {activeTask ? (
            <>
              Focusing on:{' '}
              <strong className="text-[var(--text)] font-semibold">{activeTask.text}</strong>{' '}
              <span className="text-[#60A5FA] font-mono text-[12px] ml-1.5">
                {formatDuration(activeTask.focusMin || 0)}
              </span>
            </>
          ) : (
            'No task selected — pick one in Tasks below'
          )}
        </div>

        <div className="action-row">
          <button
            type="button"
            className="btn-icon"
            title="Reset (R)"
            aria-label="Reset timer"
            onClick={onReset}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
            </svg>
          </button>
          <button type="button" className="btn-primary" onClick={onStartPauseOrConfirm}>
            <span>{awaitingConfirm ? 'End Focus Session' : running ? 'Pause' : 'Start'}</span>
          </button>
          {hasElapsedFocus && !awaitingConfirm && (
            <button
              type="button"
              className="btn-secondary"
              title="End & log current focus session"
              onClick={onEndSession}
            >
              End Session
            </button>
          )}
          <button
            type="button"
            className="btn-icon"
            title="Skip to next phase"
            aria-label="Skip phase"
            onClick={onSkip}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="5 4 15 12 5 20 5 4" />
              <line x1="19" y1="5" x2="19" y2="19" />
            </svg>
          </button>
        </div>

        {!hasLocalStorage && (
          <div className="storage-banner">
            Preview sandbox blocks local storage. Use Export JSON in Statistics to back up your history.
          </div>
        )}

        <div className="timer-footer">
          <div className="flex items-center gap-4 flex-wrap">
            <label className="toggle-label">
              <input
                type="checkbox"
                checked={autoNext}
                onChange={(e) => onToggleAutoNext(e.target.checked)}
              />
              <span>Auto-start next phase</span>
            </label>
            <label className="toggle-label">
              <input
                type="checkbox"
                checked={notifications}
                onChange={(e) => onToggleNotifications(e.target.checked)}
              />
              <span>Desktop notifications</span>
            </label>
          </div>
          <span className="kbd-hint">
            <kbd>Space</kbd> Start/Pause &middot; <kbd>R</kbd> Reset
          </span>
        </div>
      </section>

      <section className="card today-strip-card" aria-label="Today's focus sessions timeline">
        <div className="today-strip-head">
          <span className="today-strip-title">Today&apos;s Focus Sessions</span>
          <span className="timeline-meta">
            {hoverSessionLabel || `${formatDuration(todayMin)} focused today`}
          </span>
        </div>
        <div className="timeline-bar" role="img" aria-label="24-hour focus timeline from 12 AM to 12 AM">
          {[2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22].map((h) => (
            <div key={h} className="timeline-tick" style={{ left: `${(h / 24) * 100}%` }} />
          ))}
          <div
            className="timeline-now"
            style={{ left: `${(nowMin / 1440) * 100}%` }}
            title={`Now (${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')})`}
          />
          {todaySessions.map((s) => {
            const endD = new Date(s.ts);
            const endMin = endD.getHours() * 60 + endD.getMinutes() + endD.getSeconds() / 60;
            const dur = Math.max(0.5, Number(s.durationMin) || 0);
            const startMin = Math.max(0, endMin - dur);
            const leftPct = (startMin / 1440) * 100;
            const widthPct = Math.max(0.4, ((endMin - startMin) / 1440) * 100);
            const startStr = `${String(Math.floor(startMin / 60)).padStart(2, '0')}:${String(Math.floor(startMin % 60)).padStart(2, '0')}`;
            const endStr = `${String(endD.getHours()).padStart(2, '0')}:${String(endD.getMinutes()).padStart(2, '0')}`;
            const label = `${startStr}–${endStr} · ${formatDuration(s.durationMin)} · ${s.tag || 'Focus'}`;
            return (
              <div
                key={s.id}
                className="timeline-block"
                style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                title={label}
                onMouseEnter={() => setHoverSessionLabel(label)}
                onMouseLeave={() => setHoverSessionLabel(null)}
              />
            );
          })}
        </div>
        <div className="timeline-axis" aria-hidden="true">
          <span>12a</span>
          <span>2a</span>
          <span>4a</span>
          <span>6a</span>
          <span>8a</span>
          <span>10a</span>
          <span>12p</span>
          <span>2p</span>
          <span>4p</span>
          <span>6p</span>
          <span>8p</span>
          <span>10p</span>
          <span>12a</span>
        </div>
      </section>

      <section className="card">
        <div className="section-head mb-2.5">
          <div className="section-title">Tasks</div>
          <div className="flex items-center gap-2.5">
            <span className="text-[12px] text-[var(--text-dim)]">
              Select a task to track focus time
            </span>
            <button
              type="button"
              className="btn-ghost danger"
              title="Clear all tasks"
              onClick={handleClearTasksClick}
            >
              {confirmClearTasks ? 'Confirm?' : 'Clear All'}
            </button>
          </div>
        </div>
        <div className="task-add-row">
          <input
            type="text"
            maxLength={60}
            className="tag-input"
            placeholder="Add a task for this session..."
            aria-label="New task"
            value={newTaskText}
            onChange={(e) => setNewTaskText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddTaskSubmit();
              }
            }}
          />
          <button
            type="button"
            className="btn-ghost border-[var(--border-strong)] text-[var(--text)]"
            onClick={handleAddTaskSubmit}
          >
            + Add
          </button>
        </div>
        <div className="todo-list">
          {tasks.length === 0 ? (
            <div className="today-empty text-center py-2">No tasks yet.</div>
          ) : (
            tasks.map((t) => {
              const isSelected = activeTaskId === t.id;
              return (
                <div
                  key={t.id}
                  className={`todo-item${t.done ? ' done' : ''}${isSelected ? ' selected' : ''}`}
                >
                  <div className="todo-left">
                    <input
                      type="checkbox"
                      checked={t.done}
                      aria-label="Mark task done"
                      onChange={(e) => onToggleTaskDone(t.id, e.target.checked)}
                    />
                    <span
                      className="todo-text"
                      title="Click to select this task for your focus session"
                      onClick={() => onSelectTask(t.id)}
                    >
                      {t.text}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="log-dur" title="Total focus time on this task">
                      {formatDuration(Number(t.focusMin) || 0)}
                    </span>
                    <button
                      type="button"
                      className="icon-mini-btn danger"
                      title="Delete task"
                      aria-label="Delete task"
                      onClick={() => onDeleteTask(t.id)}
                    >
                      &times;
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      <section className="card">
        <div className="section-head">
          <div className="section-title">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
            </svg>
            <span>Ambience Sound</span>
          </div>
          <label className="toggle-label text-[12px] text-[var(--text-muted)]">
            <input
              type="checkbox"
              checked={focusOnlyAudio}
              onChange={(e) => onToggleFocusOnlyAudio(e.target.checked)}
            />
            <span>Play only during Focus</span>
          </label>
        </div>

        <div className="sound-grid" role="group" aria-label="Ambience sound selection">
          {SOUND_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              title={opt.title}
              className={`sound-btn${sound === opt.id ? ' active' : ''}`}
              onClick={() => onSelectSound(opt.id)}
            >
              <SoundIcon id={opt.id} />
              <span>{opt.label}</span>
            </button>
          ))}
        </div>

        <div className="volume-row">
          <span>Volume</span>
          <input
            type="range"
            min={0}
            max={100}
            className="volume-slider"
            aria-label="Ambience volume"
            value={Math.round(volume * 100)}
            onChange={(e) => onChangeVolume(Number(e.target.value) / 100)}
          />
          <span className="min-w-[34px] text-right tabular-nums">
            {Math.round(volume * 100)}%
          </span>
        </div>
      </section>
    </main>
  );
};
