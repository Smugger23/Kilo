import { esc, fmtNum, formatDateShort } from '../utils.js';

export function renderLineChart(points, { valueKey = 'topWeight', unit = 'kg', emptyText = 'No data yet.' } = {}) {
  if (!points || points.length === 0) {
    return `<div class="empty-state"><strong>${esc(emptyText)}</strong>Log a session to see your trend line.</div>`;
  }

  const w = 360;
  const h = 190;
  const padL = 42;
  const padR = 16;
  const padT = 18;
  const padB = 28;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const vals = points.map((p) => Number(p[valueKey] ?? 0));
  let minVal = Math.min(...vals);
  let maxVal = Math.max(...vals);
  if (minVal === maxVal) {
    const pad = Math.max(2.5, Math.abs(minVal) * 0.1 || 5);
    minVal = Math.max(0, minVal - pad);
    maxVal = maxVal + pad;
  } else {
    const span = maxVal - minVal;
    minVal = Math.max(0, minVal - span * 0.15);
    maxVal = maxVal + span * 0.15;
  }

  const xOf = (idx) => {
    if (points.length === 1) return padL + plotW / 2;
    return padL + (idx / (points.length - 1)) * plotW;
  };
  const yOf = (val) => {
    const ratio = (val - minVal) / (maxVal - minVal || 1);
    return padT + plotH - ratio * plotH;
  };

  const coords = points.map((p, i) => ({
    x: xOf(i),
    y: yOf(Number(p[valueKey] ?? 0)),
    val: Number(p[valueKey] ?? 0),
    dateISO: p.dateISO,
    isBaseline: p.isBaseline,
    reps: p.topReps
  }));

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)} L${coords[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

  const gridLines = [0, 0.5, 1].map((t) => {
    const gy = padT + plotH * (1 - t);
    const gv = minVal + (maxVal - minVal) * t;
    return `
      <line x1="${padL}" y1="${gy.toFixed(1)}" x2="${w - padR}" y2="${gy.toFixed(1)}" stroke="#27272A" stroke-width="1" />
      <text x="${padL - 6}" y="${(gy + 4).toFixed(1)}" text-anchor="end" fill="#71717A" font-size="10" font-family="ui-monospace, monospace">${esc(fmtNum(gv))}</text>
    `;
  }).join('');

  const xLabels = points.length === 1
    ? `<text x="${coords[0].x.toFixed(1)}" y="${h - 8}" text-anchor="middle" fill="#71717A" font-size="10">${esc(formatDateShort(coords[0].dateISO))}</text>`
    : `
      <text x="${padL}" y="${h - 8}" text-anchor="start" fill="#71717A" font-size="10">${esc(formatDateShort(coords[0].dateISO))}</text>
      <text x="${w - padR}" y="${h - 8}" text-anchor="end" fill="#71717A" font-size="10">${esc(formatDateShort(coords[coords.length - 1].dateISO))}</text>
    `;

  const dots = coords.map((c, i) => `
    <circle
      class="chart-dot"
      data-chart-idx="${i}"
      cx="${c.x.toFixed(1)}"
      cy="${c.y.toFixed(1)}"
      r="${i === coords.length - 1 ? 5.5 : 4.2}"
      fill="${c.isBaseline ? '#A1A1AA' : '#34D399'}"
      stroke="#09090B"
      stroke-width="2"
      style="cursor:pointer"
    />
  `).join('');

  const latest = coords[coords.length - 1];
  const latestLabel = `${formatDateShort(latest.dateISO)}${latest.isBaseline ? ' (Baseline)' : ''}: ${fmtNum(latest.val)} ${unit}`;

  return `
    <div class="chart-wrap">
      <svg viewBox="0 0 ${w} ${h}" width="100%" height="190" role="img" aria-label="Progress line chart">
        <defs>
          <linearGradient id="kilo-area-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#6366F1" stop-opacity="0.34" />
            <stop offset="100%" stop-color="#6366F1" stop-opacity="0.02" />
          </linearGradient>
        </defs>
        ${gridLines}
        ${points.length > 1 ? `<path d="${areaPath}" fill="url(#kilo-area-grad)" />` : ''}
        ${points.length > 1 ? `<path d="${linePath}" fill="none" stroke="#6366F1" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />` : ''}
        ${dots}
        ${xLabels}
      </svg>
      <div class="chart-selected-readout mono" id="chart-readout">${esc(latestLabel)}</div>
    </div>
  `;
}

export function renderVolumeBars(volumeMap) {
  const entries = Object.entries(volumeMap || {}).sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) {
    return `<div class="empty-state"><strong>No working sets this week</strong>Finish a workout to see weekly volume per muscle group.</div>`;
  }
  const max = Math.max(...entries.map(([, v]) => v), 1);
  return entries.map(([muscle, sets]) => {
    const pct = Math.max(6, (sets / max) * 100);
    return `
      <div class="vol-row">
        <div class="vol-head">
          <span>${esc(muscle)}</span>
          <span class="mono muted">${sets} ${sets === 1 ? 'set' : 'sets'}</span>
        </div>
        <div class="vol-track">
          <div class="vol-fill" style="width:${pct.toFixed(1)}%"></div>
        </div>
      </div>
    `;
  }).join('');
}
