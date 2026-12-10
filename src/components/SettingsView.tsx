import React from 'react';
import { AlarmSoundType } from '../types';

interface SettingsViewProps {
  alarmSound: AlarmSoundType;
  alarmVolume: number;
  overtimeIntervalSec: number;
  overtimeNotify: boolean;
  notifications: boolean;
  autoNext: boolean;
  focusOnlyAudio: boolean;
  onChangeAlarmSound: (sound: AlarmSoundType) => void;
  onTestAlarm: () => void;
  onChangeAlarmVolume: (vol: number) => void;
  onChangeOvertimeInterval: (sec: number) => void;
  onToggleOvertimeNotify: (checked: boolean) => void;
  onToggleNotifications: (checked: boolean) => void;
  onTestNotification: () => void;
  onToggleAutoNext: (checked: boolean) => void;
  onToggleFocusOnlyAudio: (checked: boolean) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  alarmSound,
  alarmVolume,
  overtimeIntervalSec,
  overtimeNotify,
  notifications,
  autoNext,
  focusOnlyAudio,
  onChangeAlarmSound,
  onTestAlarm,
  onChangeAlarmVolume,
  onChangeOvertimeInterval,
  onToggleOvertimeNotify,
  onToggleNotifications,
  onTestNotification,
  onToggleAutoNext,
  onToggleFocusOnlyAudio,
}) => {
  return (
    <section className="view-panel">
      <div className="card">
        <div className="section-head">
          <div className="section-title">Notification &amp; Overtime</div>
        </div>
        <div className="settings-group">
          <div className="setting-row">
            <div className="setting-info">
              <span className="setting-name">Notification Sound</span>
              <span className="setting-desc">Sound played when a focus or break session ends</span>
            </div>
            <div className="setting-control">
              <select
                className="setting-select"
                aria-label="Notification sound"
                value={alarmSound}
                onChange={(e) => onChangeAlarmSound(e.target.value as AlarmSoundType)}
              >
                <option value="beep">Beep Beep</option>
                <option value="chime">Soft Chime</option>
                <option value="bell">Digital Bell</option>
                <option value="mute">Mute</option>
              </select>
              <button type="button" className="btn-ghost" onClick={onTestAlarm}>
                Test
              </button>
            </div>
          </div>

          <div className="setting-row">
            <div className="setting-info">
              <span className="setting-name">Alarm Volume</span>
              <span className="setting-desc">Volume level for end-of-session alerts</span>
            </div>
            <div className="setting-control min-w-[190px]">
              <input
                type="range"
                min={0}
                max={100}
                className="volume-slider"
                aria-label="Alarm volume"
                value={Math.round(alarmVolume * 100)}
                onChange={(e) => onChangeAlarmVolume(Number(e.target.value) / 100)}
              />
              <span className="min-w-[34px] text-right text-[12px] text-[var(--text-muted)] tabular-nums">
                {Math.round(alarmVolume * 100)}%
              </span>
            </div>
          </div>

          <div className="setting-row">
            <div className="setting-info">
              <span className="setting-name">Overtime Reminder Interval</span>
              <span className="setting-desc">
                How often to remind while Focus overtime is counting
              </span>
            </div>
            <div className="setting-control">
              <select
                className="setting-select"
                aria-label="Overtime reminder interval"
                value={overtimeIntervalSec}
                onChange={(e) => onChangeOvertimeInterval(Number(e.target.value))}
              >
                <option value={0}>Off (only at 00:00)</option>
                <option value={30}>Every 30 seconds</option>
                <option value={60}>Every 1 minute</option>
                <option value={120}>Every 2 minutes</option>
                <option value={300}>Every 5 minutes</option>
              </select>
            </div>
          </div>

          <div className="setting-row">
            <div className="setting-info">
              <span className="setting-name">Overtime Desktop Notification</span>
              <span className="setting-desc">
                Also send a push notification on each overtime reminder
              </span>
            </div>
            <div className="setting-control">
              <label className="toggle-label">
                <input
                  type="checkbox"
                  checked={overtimeNotify}
                  onChange={(e) => onToggleOvertimeNotify(e.target.checked)}
                />
                <span>Enabled</span>
              </label>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="section-head">
          <div className="section-title">General &amp; Audio Behavior</div>
        </div>
        <div className="settings-group">
          <div className="setting-row">
            <div className="setting-info">
              <span className="setting-name">Desktop Push Notifications</span>
              <span className="setting-desc">Show browser alert when a session reaches 00:00</span>
            </div>
            <div className="setting-control">
              <label className="toggle-label">
                <input
                  type="checkbox"
                  checked={notifications}
                  onChange={(e) => onToggleNotifications(e.target.checked)}
                />
                <span>Enabled</span>
              </label>
              <button type="button" className="btn-ghost" onClick={onTestNotification}>
                Test Alert
              </button>
            </div>
          </div>

          <div className="setting-row">
            <div className="setting-info">
              <span className="setting-name">Auto-start Next Phase</span>
              <span className="setting-desc">
                Automatically begin Break after confirming Focus, or Focus after Break
              </span>
            </div>
            <div className="setting-control">
              <label className="toggle-label">
                <input
                  type="checkbox"
                  checked={autoNext}
                  onChange={(e) => onToggleAutoNext(e.target.checked)}
                />
                <span>Enabled</span>
              </label>
            </div>
          </div>

          <div className="setting-row">
            <div className="setting-info">
              <span className="setting-name">Play Ambience Only During Focus</span>
              <span className="setting-desc">
                Automatically pause background sound during breaks or when paused
              </span>
            </div>
            <div className="setting-control">
              <label className="toggle-label">
                <input
                  type="checkbox"
                  checked={focusOnlyAudio}
                  onChange={(e) => onToggleFocusOnlyAudio(e.target.checked)}
                />
                <span>Enabled</span>
              </label>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
