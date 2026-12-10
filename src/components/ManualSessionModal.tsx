import React, { useEffect, useMemo, useState } from 'react';
import { FocusSession } from '../types';
import { formatDuration, toLocalDateStr, toLocalTimeStr } from '../utils/storage';

interface ManualSessionModalProps {
  open: boolean;
  editingSession: FocusSession | null;
  defaultPresetLabel: string;
  defaultFocusMin: number;
  defaultTag: string;
  onClose: () => void;
  onSave: (payload: {
    ts: number;
    durationMin: number;
    preset: string;
    tag: string;
    editingId: string | null;
  }) => void;
  onNotifyToast: (msg: string) => void;
}

export const ManualSessionModal: React.FC<ManualSessionModalProps> = ({
  open,
  editingSession,
  defaultPresetLabel,
  defaultFocusMin,
  defaultTag,
  onClose,
  onSave,
  onNotifyToast,
}) => {
  const [dateStr, setDateStr] = useState('');
  const [fromStr, setFromStr] = useState('');
  const [toStr, setToStr] = useState('');
  const [preset, setPreset] = useState('25/5');
  const [tag, setTag] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingSession) {
      const endMs = editingSession.ts;
      const startMs = endMs - (Number(editingSession.durationMin) || 25) * 60000;
      setDateStr(toLocalDateStr(endMs));
      setFromStr(toLocalTimeStr(startMs));
      setToStr(toLocalTimeStr(endMs));
      setPreset(editingSession.preset || 'Manual');
      setTag(editingSession.tag || '');
    } else {
      const endMs = Date.now();
      const startMs = endMs - defaultFocusMin * 60000;
      setDateStr(toLocalDateStr(endMs));
      setFromStr(toLocalTimeStr(startMs));
      setToStr(toLocalTimeStr(endMs));
      setPreset(defaultPresetLabel);
      setTag(defaultTag);
    }
  }, [open, editingSession, defaultPresetLabel, defaultFocusMin, defaultTag]);

  const computedRange = useMemo(() => {
    if (!dateStr || !fromStr || !toStr) return null;
    const startMs = new Date(`${dateStr}T${fromStr}`).getTime();
    const endMs = new Date(`${dateStr}T${toStr}`).getTime();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return null;
    return {
      startMs,
      endMs,
      mins: Math.round(((endMs - startMs) / 60000) * 10) / 10,
    };
  }, [dateStr, fromStr, toStr]);

  if (!open) return null;

  const applyQuickMinutes = (mins: number) => {
    const dStr = dateStr || toLocalDateStr(Date.now());
    const tStr = toStr || toLocalTimeStr(Date.now());
    const endMs = new Date(`${dStr}T${tStr}`).getTime();
    if (!Number.isFinite(endMs)) return;
    const startMs = endMs - mins * 60000;
    const dayStartMs = new Date(`${dStr}T00:00`).getTime();
    if (startMs >= dayStartMs) {
      setFromStr(toLocalTimeStr(startMs));
    } else {
      setFromStr('00:00');
      setToStr(toLocalTimeStr(dayStartMs + mins * 60000));
    }
  };

  const handleSave = () => {
    if (!computedRange || computedRange.mins <= 0) {
      onNotifyToast('Please select a valid From – To time range');
      return;
    }
    onSave({
      ts: computedRange.endMs,
      durationMin: computedRange.mins,
      preset: preset || 'Manual',
      tag: tag.trim() || (editingSession ? 'Focus Session' : 'Manual Session'),
      editingId: editingSession ? editingSession.id : null,
    });
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manualModalTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div className="modal-head">
          <span id="manualModalTitle" className="modal-title">
            {editingSession ? 'Edit Focus Session' : 'Add Focus Time'}
          </span>
          <button type="button" className="btn-ghost" aria-label="Close modal" onClick={onClose}>
            &times;
          </button>
        </div>
        <div className="form-field">
          <label className="form-label" htmlFor="manualDateInput">
            Date
          </label>
          <input
            id="manualDateInput"
            type="date"
            className="form-input"
            value={dateStr}
            onChange={(e) => setDateStr(e.target.value)}
          />
        </div>
        <div className="time-range-grid">
          <div className="form-field">
            <label className="form-label" htmlFor="manualFromInput">
              From (HH:MM)
            </label>
            <input
              id="manualFromInput"
              type="time"
              className="form-input"
              value={fromStr}
              onChange={(e) => setFromStr(e.target.value)}
            />
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="manualToInput">
              To (HH:MM)
            </label>
            <input
              id="manualToInput"
              type="time"
              className="form-input"
              value={toStr}
              onChange={(e) => setToStr(e.target.value)}
            />
          </div>
        </div>
        <div className="form-field">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="form-label">Quick duration</span>
            <span
              className="text-[12px] font-mono"
              style={{ color: computedRange ? '#60A5FA' : '#ff7b72' }}
            >
              {computedRange
                ? `Duration: ${formatDuration(computedRange.mins)}`
                : 'Invalid range (To must be after From)'}
            </span>
          </div>
          <div className="quick-mins">
            {[15, 25, 50, 90].map((m) => (
              <button
                key={m}
                type="button"
                className="btn-ghost"
                onClick={() => applyQuickMinutes(m)}
              >
                {m}m
              </button>
            ))}
          </div>
        </div>
        <div className="form-field">
          <label className="form-label" htmlFor="manualPresetSelect">
            Mode
          </label>
          <select
            id="manualPresetSelect"
            className="form-input"
            value={preset}
            onChange={(e) => setPreset(e.target.value)}
          >
            <option value="25/5">25/5</option>
            <option value="50/10">50/10</option>
            <option value="Custom">Custom</option>
            <option value="Manual">Manual</option>
          </select>
        </div>
        <div className="form-field">
          <label className="form-label" htmlFor="manualTagInput">
            Label (optional)
          </label>
          <input
            id="manualTagInput"
            type="text"
            maxLength={60}
            className="form-input"
            placeholder="e.g. Deep Work, Reading"
            value={tag}
            onChange={(e) => setTag(e.target.value)}
          />
        </div>
        <div className="modal-actions">
          <button type="button" className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-primary px-[18px] py-[9px] text-[13px]"
            onClick={handleSave}
          >
            Save Session
          </button>
        </div>
      </div>
    </div>
  );
};
