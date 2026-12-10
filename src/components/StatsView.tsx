import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FocusSession, HeatmapMode } from '../types';
import { dateKey, formatDuration } from '../utils/storage';

interface StatsViewProps {
  sessions: FocusSession[];
  onOpenAddModal: () => void;
  onEditSession: (session: FocusSession) => void;
  onDeleteSession: (id: string) => void;
  onLoadSampleData: () => void;
  onExportJson: () => void;
  onImportJson: (sessions: FocusSession[]) => void;
  onResetAllData: () => void;
  onNotifyToast: (msg: string) => void;
}

function getHeatLevel(mins: number): number {
  if (mins <= 0) return 0;
  if (mins < 30) return 1;
  if (mins < 60) return 2;
  if (mins < 120) return 3;
  return 4;
}

function drawBarChart(
  canvas: HTMLCanvasElement | null,
  labels: string[],
  values: number[],
  accentColor: string,
  unitSuffix: string
): void {
  if (!canvas) return;
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;

  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);

  const w = rect.width;
  const h = rect.height;
  const pad = { top: 18, right: 10, bottom: 28, left: 36 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  ctx.clearRect(0, 0, w, h);

  const maxVal = Math.max(30, ...values);
  const niceMax = Math.ceil(maxVal / 30) * 30;

  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  ctx.fillStyle = '#5c6570';
  ctx.font = '11px Inter, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';

  const steps = 3;
  for (let i = 0; i <= steps; i++) {
    const y = pad.top + plotH - (plotH * i) / steps;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(w - pad.right, y);
    ctx.stroke();
    const val = Math.round((niceMax * i) / steps);
    ctx.fillText(`${val}${unitSuffix}`, pad.left - 6, y);
  }

  const n = values.length;
  const gap = n > 14 ? 3 : 8;
  const barW = Math.max(4, (plotW - gap * (n - 1)) / n);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  values.forEach((v, i) => {
    const x = pad.left + i * (barW + gap);
    const barH = (v / niceMax) * plotH;
    const y = pad.top + plotH - barH;

    ctx.fillStyle = v > 0 ? accentColor : 'rgba(255,255,255,0.05)';
    const r = Math.min(4, barW / 2, barH);
    if (barH > 2) {
      ctx.beginPath();
      ctx.moveTo(x, y + r);
      ctx.arcTo(x, y, x + r, y, r);
      ctx.arcTo(x + barW, y, x + barW, y + r, r);
      ctx.lineTo(x + barW, pad.top + plotH);
      ctx.lineTo(x, pad.top + plotH);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillRect(x, pad.top + plotH - 2, barW, 2);
    }

    if (labels[i]) {
      ctx.fillStyle = '#8b949e';
      ctx.fillText(labels[i], x + barW / 2, pad.top + plotH + 8);
    }
  });
}

export const StatsView: React.FC<StatsViewProps> = ({
  sessions,
  onOpenAddModal,
  onEditSession,
  onDeleteSession,
  onLoadSampleData,
  onExportJson,
  onImportJson,
  onResetAllData,
  onNotifyToast,
}) => {
  const [rangeDays, setRangeDays] = useState<7 | 14>(7);
  const [heatmapMode, setHeatmapMode] = useState<HeatmapMode>('calendar');
  const [heatmapHoverInfo, setHeatmapHoverInfo] = useState('Hover a cell to inspect focus time');
  const [weeklyHoverInfo, setWeeklyHoverInfo] = useState<string | null>(null);
  const [confirmResetAll, setConfirmResetAll] = useState(false);

  const dailyCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hourlyCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stats = useMemo(() => {
    const now = new Date();
    const todayKey = dateKey(now.getTime());
    let todayMin = 0;
    let todayCount = 0;
    let weekMin = 0;
    const dayMap: Record<string, number> = {};
    const hourlyMin = new Array<number>(24).fill(0);
    const slots = { morning: 0, afternoon: 0, evening: 0, night: 0 };
    const presetCounts = { '25/5': 0, '50/10': 0 };

    const sevenDaysAgo = new Date(now);
    sevenDaysAgo.setHours(0, 0, 0, 0);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);

    sessions.forEach((s) => {
      const dk = dateKey(s.ts);
      dayMap[dk] = (dayMap[dk] || 0) + s.durationMin;
      if (dk === todayKey) {
        todayMin += s.durationMin;
        todayCount += 1;
      }
      if (s.ts >= sevenDaysAgo.getTime()) {
        weekMin += s.durationMin;
      }
      const h = new Date(s.ts).getHours();
      hourlyMin[h] += s.durationMin;
      if (h >= 6 && h < 12) slots.morning += s.durationMin;
      else if (h >= 12 && h < 18) slots.afternoon += s.durationMin;
      else if (h >= 18 && h < 22) slots.evening += s.durationMin;
      else slots.night += s.durationMin;

      if (s.preset === '25/5') presetCounts['25/5']++;
      if (s.preset === '50/10') presetCounts['50/10']++;
    });

    let streak = 0;
    const cursor = new Date(now);
    cursor.setHours(0, 0, 0, 0);
    if (!dayMap[dateKey(cursor.getTime())]) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (dayMap[dateKey(cursor.getTime())] > 0) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }

    return { todayMin, todayCount, weekMin, dayMap, hourlyMin, slots, presetCounts, streak };
  }, [sessions]);

  const dailySeries = useMemo(() => {
    const labels: string[] = [];
    const values: number[] = [];
    const now = new Date();
    for (let i = rangeDays - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const dk = dateKey(d.getTime());
      const label =
        rangeDays <= 7
          ? d.toLocaleDateString('en-US', { weekday: 'short' })
          : i % 2 === 0
            ? `${d.getMonth() + 1}/${d.getDate()}`
            : '';
      labels.push(label);
      values.push(stats.dayMap[dk] || 0);
    }
    return { labels, values };
  }, [rangeDays, stats.dayMap]);

  const hourlyLabels = useMemo(() => {
    return Array.from({ length: 24 }, (_, h) => (h % 3 === 0 ? String(h).padStart(2, '0') : ''));
  }, []);

  useEffect(() => {
    const renderCharts = () => {
      drawBarChart(dailyCanvasRef.current, dailySeries.labels, dailySeries.values, '#3B82F6', 'm');
      drawBarChart(hourlyCanvasRef.current, hourlyLabels, stats.hourlyMin, '#4ecdc4', 'm');
    };
    renderCharts();
    window.addEventListener('resize', renderCharts);
    return () => window.removeEventListener('resize', renderCharts);
  }, [dailySeries, hourlyLabels, stats.hourlyMin]);

  const maxHourVal = Math.max(...stats.hourlyMin);
  const peakHourText =
    maxHourVal > 0
      ? `Peak: ${String(stats.hourlyMin.indexOf(maxHourVal)).padStart(2, '0')}:00 (${formatDuration(maxHourVal)})`
      : 'Peak: —';

  const weeklyTimeline = useMemo(() => {
    const now = new Date();
    const todayMidnight = new Date(now);
    todayMidnight.setHours(0, 0, 0, 0);
    const dow = (todayMidnight.getDay() + 6) % 7;
    const weekStart = new Date(todayMidnight);
    weekStart.setDate(weekStart.getDate() - dow);

    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);
    const rangeStr = `${weekStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${weekEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;

    const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const byDay: FocusSession[][] = Array.from({ length: 7 }, () => []);
    let weekTotalMin = 0;

    sessions.forEach((s) => {
      const d = new Date(s.ts);
      const sDay = new Date(d);
      sDay.setHours(0, 0, 0, 0);
      const diffDays = Math.round((sDay.getTime() - weekStart.getTime()) / (24 * 3600 * 1000));
      if (diffDays >= 0 && diffDays < 7) {
        byDay[diffDays].push(s);
        weekTotalMin += Number(s.durationMin) || 0;
      }
    });

    const days = dayNames.map((name, i) => {
      const rowDate = new Date(weekStart);
      rowDate.setDate(rowDate.getDate() + i);
      const isToday = rowDate.getTime() === todayMidnight.getTime();
      const daySessions = byDay[i];
      const dayMin = daySessions.reduce((acc, s) => acc + (Number(s.durationMin) || 0), 0);
      return { name, isToday, daySessions, dayMin };
    });

    return { rangeStr, weekTotalMin, days, nowMin: now.getHours() * 60 + now.getMinutes() };
  }, [sessions]);

  const tagBreakdown = useMemo(() => {
    const totals: Record<string, number> = {};
    let grandTotalMin = 0;
    sessions.forEach((s) => {
      const key = (s.tag || 'Focus Session').trim() || 'Focus Session';
      const d = Number(s.durationMin) || 0;
      totals[key] = (totals[key] || 0) + d;
      grandTotalMin += d;
    });
    const entries = Object.entries(totals).sort((a, b) => b[1] - a[1]);
    return { entries, grandTotalMin };
  }, [sessions]);

  const calendarHeatmap = useMemo(() => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const todayDow = (now.getDay() + 6) % 7;
    const start = new Date(now);
    start.setDate(start.getDate() - todayDow - 11 * 7);

    const headers: string[] = [];
    for (let w = 0; w < 12; w++) {
      const wDate = new Date(start);
      wDate.setDate(wDate.getDate() + w * 7);
      headers.push(
        w === 0 || wDate.getDate() <= 7
          ? wDate.toLocaleDateString('en-US', { month: 'short' })
          : ''
      );
    }

    const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const rows = dayNames.map((name, r) => {
      const cells = Array.from({ length: 12 }, (_, w) => {
        const cellDate = new Date(start);
        cellDate.setDate(cellDate.getDate() + w * 7 + r);
        const dk = dateKey(cellDate.getTime());
        const mins = stats.dayMap[dk] || 0;
        const isFuture = cellDate.getTime() > now.getTime();
        const lvl = isFuture ? 0 : getHeatLevel(mins);
        const dateLabel = cellDate.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        });
        const info = isFuture ? `${dateLabel} — upcoming` : `${dateLabel} — ${formatDuration(mins)}`;
        return { key: `${r}-${w}`, lvl, isFuture, info };
      });
      return { label: r % 2 === 0 ? name : '', cells };
    });

    return { headers, rows };
  }, [stats.dayMap]);

  const weekHourMatrix = useMemo(() => {
    const matrix = Array.from({ length: 7 }, () => new Array<number>(24).fill(0));
    sessions.forEach((s) => {
      const d = new Date(s.ts);
      const dow = (d.getDay() + 6) % 7;
      const hr = d.getHours();
      matrix[dow][hr] += s.durationMin;
    });
    const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    return { matrix, dayNames };
  }, [sessions]);

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (Array.isArray(parsed)) {
          const valid = parsed.filter(
            (s) => s && typeof s.ts === 'number' && typeof s.durationMin === 'number'
          ) as FocusSession[];
          onImportJson(valid);
        } else {
          onNotifyToast('Invalid JSON format');
        }
      } catch {
        onNotifyToast('Could not parse JSON file');
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    reader.readAsText(file);
  };

  const handleResetAllClick = () => {
    if (!confirmResetAll) {
      setConfirmResetAll(true);
      window.setTimeout(() => setConfirmResetAll(false), 3000);
      return;
    }
    setConfirmResetAll(false);
    onResetAllData();
  };

  return (
    <section className="view-panel">
      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">Today</span>
          <span className="kpi-value">{formatDuration(stats.todayMin)}</span>
          <span className="kpi-sub">
            {stats.todayCount} {stats.todayCount === 1 ? 'session' : 'sessions'}
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Last 7 Days</span>
          <span className="kpi-value">{formatDuration(stats.weekMin)}</span>
          <span className="kpi-sub">{formatDuration(stats.weekMin / 7)} avg/day</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Current Streak</span>
          <span className="kpi-value">{stats.streak}d</span>
          <span className="kpi-sub">consecutive days</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Preferred Mode</span>
          <span className="kpi-value">
            {sessions.length === 0
              ? '—'
              : stats.presetCounts['50/10'] > stats.presetCounts['25/5']
                ? '50/10'
                : '25/5'}
          </span>
          <span className="kpi-sub">
            {sessions.length} total {sessions.length === 1 ? 'session' : 'sessions'}
          </span>
        </div>
      </div>

      <div className="charts-grid">
        <div className="card">
          <div className="section-head">
            <div className="section-title">Daily Focus Time</div>
            <div className="segmented" role="group" aria-label="Day range">
              <button
                type="button"
                className={`seg-btn${rangeDays === 7 ? ' active' : ''}`}
                onClick={() => setRangeDays(7)}
              >
                7 Days
              </button>
              <button
                type="button"
                className={`seg-btn${rangeDays === 14 ? ' active' : ''}`}
                onClick={() => setRangeDays(14)}
              >
                14 Days
              </button>
            </div>
          </div>
          <div className="chart-box">
            <canvas ref={dailyCanvasRef} className="chart-canvas" />
          </div>
        </div>

        <div className="card">
          <div className="section-head">
            <div className="section-title">
              This Week&apos;s Focus Timeline ({weeklyTimeline.rangeStr})
            </div>
            <span className="timeline-meta">
              {weeklyHoverInfo || `${formatDuration(weeklyTimeline.weekTotalMin)} this week`}
            </span>
          </div>
          <div className="weekly-timeline-list">
            {weeklyTimeline.days.map((day) => (
              <div key={day.name} className={`weekly-day-row${day.isToday ? ' is-today' : ''}`}>
                <span className="weekly-day-label">{day.name}</span>
                <div className="timeline-bar weekly-day-bar">
                  {[2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22].map((h) => (
                    <div key={h} className="timeline-tick" style={{ left: `${(h / 24) * 100}%` }} />
                  ))}
                  {day.isToday && (
                    <div
                      className="timeline-now"
                      style={{ left: `${(weeklyTimeline.nowMin / 1440) * 100}%` }}
                    />
                  )}
                  {day.daySessions.map((s) => {
                    const endD = new Date(s.ts);
                    const endMin = endD.getHours() * 60 + endD.getMinutes() + endD.getSeconds() / 60;
                    const dur = Math.max(0.5, Number(s.durationMin) || 0);
                    const startMin = Math.max(0, endMin - dur);
                    const leftPct = (startMin / 1440) * 100;
                    const widthPct = Math.max(0.45, ((endMin - startMin) / 1440) * 100);
                    const startStr = `${String(Math.floor(startMin / 60)).padStart(2, '0')}:${String(Math.floor(startMin % 60)).padStart(2, '0')}`;
                    const endStr = `${String(endD.getHours()).padStart(2, '0')}:${String(endD.getMinutes()).padStart(2, '0')}`;
                    const info = `${day.name} ${startStr}–${endStr} · ${formatDuration(s.durationMin)} · ${s.tag || 'Focus'}`;
                    return (
                      <div
                        key={s.id}
                        className="timeline-block"
                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                        title={info}
                        onMouseEnter={() => setWeeklyHoverInfo(info)}
                        onMouseLeave={() => setWeeklyHoverInfo(null)}
                      />
                    );
                  })}
                </div>
                <span className="weekly-day-total">{formatDuration(day.dayMin)}</span>
              </div>
            ))}
          </div>
          <div className="weekly-axis-row">
            <span />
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
            <span />
          </div>
        </div>

        <div className="card">
          <div className="section-head">
            <div className="section-title">Focus Time by Hour of Day</div>
            <span className="text-[12px] text-[var(--text-muted)]">{peakHourText}</span>
          </div>
          <div className="chart-box">
            <canvas ref={hourlyCanvasRef} className="chart-canvas" />
          </div>
          <div className="slot-grid">
            <div className="slot-item">
              <span className="slot-name">Morning</span>
              <span className="slot-hours">06:00 – 11:59</span>
              <span className="slot-val">{formatDuration(stats.slots.morning)}</span>
            </div>
            <div className="slot-item">
              <span className="slot-name">Afternoon</span>
              <span className="slot-hours">12:00 – 17:59</span>
              <span className="slot-val">{formatDuration(stats.slots.afternoon)}</span>
            </div>
            <div className="slot-item">
              <span className="slot-name">Evening</span>
              <span className="slot-hours">18:00 – 21:59</span>
              <span className="slot-val">{formatDuration(stats.slots.evening)}</span>
            </div>
            <div className="slot-item">
              <span className="slot-name">Night</span>
              <span className="slot-hours">22:00 – 05:59</span>
              <span className="slot-val">{formatDuration(stats.slots.night)}</span>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="section-head">
            <div className="section-title">Focus Heatmap</div>
            <div className="segmented" role="group" aria-label="Heatmap mode">
              <button
                type="button"
                className={`seg-btn${heatmapMode === 'calendar' ? ' active' : ''}`}
                onClick={() => {
                  setHeatmapMode('calendar');
                  setHeatmapHoverInfo('Hover a cell to inspect focus time');
                }}
              >
                12 Weeks
              </button>
              <button
                type="button"
                className={`seg-btn${heatmapMode === 'weekhour' ? ' active' : ''}`}
                onClick={() => {
                  setHeatmapMode('weekhour');
                  setHeatmapHoverInfo('Hover a cell to inspect focus time');
                }}
              >
                Day &times; Hour
              </button>
            </div>
          </div>
          <div className="heatmap-wrap">
            {heatmapMode === 'calendar' ? (
              <div className="heatmap-grid-cal">
                <div />
                {calendarHeatmap.headers.map((lbl, idx) => (
                  <div key={idx} className="hm-col-head">
                    {lbl}
                  </div>
                ))}
                {calendarHeatmap.rows.map((row, rIdx) => (
                  <React.Fragment key={rIdx}>
                    <div className="hm-label">{row.label}</div>
                    {row.cells.map((cell) => (
                      <div
                        key={cell.key}
                        className={`hm-cell${cell.lvl > 0 ? ` lvl-${cell.lvl}` : ''}`}
                        style={cell.isFuture ? { opacity: 0.25 } : undefined}
                        title={cell.info}
                        onMouseEnter={() => setHeatmapHoverInfo(cell.info)}
                      />
                    ))}
                  </React.Fragment>
                ))}
              </div>
            ) : (
              <div className="heatmap-grid-week">
                <div />
                {Array.from({ length: 24 }, (_, h) => (
                  <div key={h} className="hm-col-head">
                    {h % 3 === 0 ? String(h).padStart(2, '0') : ''}
                  </div>
                ))}
                {weekHourMatrix.dayNames.map((dayName, r) => (
                  <React.Fragment key={dayName}>
                    <div className="hm-label">{dayName}</div>
                    {weekHourMatrix.matrix[r].map((mins, h) => {
                      const lvl = getHeatLevel(mins);
                      const info = `${dayName} ${String(h).padStart(2, '0')}:00 — ${formatDuration(mins)}`;
                      return (
                        <div
                          key={`${r}-${h}`}
                          className={`hm-cell${lvl > 0 ? ` lvl-${lvl}` : ''}`}
                          title={info}
                          onMouseEnter={() => setHeatmapHoverInfo(info)}
                        />
                      );
                    })}
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>
          <div className="hm-footer">
            <span>{heatmapHoverInfo}</span>
            <div className="hm-legend">
              <span>Less</span>
              <span className="hm-legend-box" />
              <span className="hm-legend-box lvl-1" />
              <span className="hm-legend-box lvl-2" />
              <span className="hm-legend-box lvl-3" />
              <span className="hm-legend-box lvl-4" />
              <span>More</span>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="section-head">
          <div className="section-title">Focus Time by Tag</div>
          <span className="text-[12px] text-[var(--text-muted)]">
            {tagBreakdown.entries.length} {tagBreakdown.entries.length === 1 ? 'tag' : 'tags'}
          </span>
        </div>
        <div className="tag-breakdown-list">
          {tagBreakdown.entries.length === 0 ? (
            <div className="empty-note py-3">No tagged sessions yet.</div>
          ) : (
            tagBreakdown.entries.slice(0, 8).map(([name, mins]) => {
              const pct =
                tagBreakdown.grandTotalMin > 0
                  ? Math.round((mins / tagBreakdown.grandTotalMin) * 100)
                  : 0;
              return (
                <div key={name} className="tag-bar-row">
                  <div className="tag-bar-meta">
                    <span>{name}</span>
                    <span className="text-[var(--text-muted)] tabular-nums">
                      {formatDuration(mins)} ({pct}%)
                    </span>
                  </div>
                  <div className="tag-bar-track">
                    <div className="tag-bar-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="card">
        <div className="section-head">
          <div className="section-title">Recent Focus Sessions</div>
          <div className="flex gap-2 flex-wrap">
            <button
              type="button"
              className="btn-ghost border-[#3B82F6] text-[#60A5FA]"
              onClick={onOpenAddModal}
            >
              + Add Time
            </button>
            <button type="button" className="btn-ghost" onClick={onLoadSampleData}>
              Load Sample Data
            </button>
            <button type="button" className="btn-ghost" onClick={onExportJson}>
              Export JSON
            </button>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => fileInputRef.current?.click()}
            >
              Import JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleImportFile}
            />
            <button
              type="button"
              className="btn-ghost danger"
              title="Reset all saved sessions and focus time"
              onClick={handleResetAllClick}
            >
              {confirmResetAll ? 'Confirm Reset All?' : 'Reset All'}
            </button>
          </div>
        </div>
        <div className="log-list">
          {sessions.length === 0 ? (
            <div className="empty-note">
              No focus sessions recorded yet. Complete a session or load sample data to preview charts.
            </div>
          ) : (
            sessions.slice(0, 30).map((s) => {
              const dt = new Date(s.ts);
              const timeStr = dt.toLocaleString('en-US', {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
                hour12: false,
              });
              return (
                <div key={s.id} className="log-item">
                  <div className="log-left">
                    <span className="log-tag">{s.tag || 'Focus Session'}</span>
                    <span className="log-meta">
                      {timeStr} &middot; {s.preset}
                    </span>
                  </div>
                  <div className="log-right">
                    <span className="log-dur">{formatDuration(s.durationMin)}</span>
                    <button
                      type="button"
                      className="icon-mini-btn"
                      title="Edit session"
                      aria-label="Edit session"
                      onClick={() => onEditSession(s)}
                    >
                      &#9998;
                    </button>
                    <button
                      type="button"
                      className="icon-mini-btn danger"
                      title="Delete session"
                      aria-label="Delete session"
                      onClick={() => onDeleteSession(s.id)}
                    >
                      &times;
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
};
