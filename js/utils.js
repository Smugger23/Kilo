export const MUSCLE_GROUPS = [
  'Chest',
  'Lats',
  'Upper Back',
  'Shoulders',
  'Biceps',
  'Triceps',
  'Forearms',
  'Quads',
  'Hamstrings',
  'Glutes',
  'Calves',
  'Abs'
];

export const WEIGHT_MODES = [
  { value: 'weighted', label: 'Weighted (kg)' },
  { value: 'bw', label: 'Bodyweight (reps only)' },
  { value: 'bw_plus', label: 'BW + Added (+kg)' },
  { value: 'bw_minus', label: 'Assisted (-kg)' }
];

export function uid(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function roundWeight(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 1000) / 1000;
}

export function parseDecimal(raw) {
  if (raw === '' || raw === null || raw === undefined) return null;
  const cleaned = String(raw).trim().replace(',', '.');
  if (!/^-?\d*\.?\d+$/.test(cleaned)) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.abs(num) : null;
}

export function parseReps(raw) {
  if (raw === '' || raw === null || raw === undefined) return null;
  const cleaned = String(raw).trim();
  if (!/^\d+$/.test(cleaned)) return null;
  const num = parseInt(cleaned, 10);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

export function fmtNum(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return '0';
  return String(roundWeight(n));
}

export function fmtWeight(weight, weightMode = 'weighted') {
  if (weightMode === 'bw') return 'BW';
  const w = fmtNum(weight ?? 0);
  if (weightMode === 'bw_plus') return `+${w} kg`;
  if (weightMode === 'bw_minus') return `-${w} kg`;
  return `${w} kg`;
}

export function fmtSetShort(set, weightMode = 'weighted') {
  const reps = Number(set?.reps ?? 0);
  const repWord = reps === 1 ? 'rep' : 'reps';
  if (weightMode === 'bw') return `BW · ${reps} ${repWord}`;
  const w = fmtNum(set?.weight ?? 0);
  if (weightMode === 'bw_plus') return `+${w} kg · ${reps} ${repWord}`;
  if (weightMode === 'bw_minus') return `-${w} kg · ${reps} ${repWord}`;
  return `${w} kg · ${reps} ${repWord}`;
}

export function groupSetsForDisplay(sets, weightMode = 'weighted') {
  const groups = [];
  for (const s of sets || []) {
    const w = weightMode === 'bw' ? 0 : roundWeight(Number(s?.weight ?? 0));
    const r = Number(s?.reps ?? 0);
    const key = `${w}::${r}`;
    const existing = groups.find((g) => g.key === key);
    if (existing) {
      existing.setsCount += 1;
      existing.setsRepsLabel = `${existing.setsCount} × ${r}`;
      if (s?.isPR) existing.hasPR = true;
    } else {
      groups.push({
        key,
        setsCount: 1,
        weight: w,
        reps: r,
        weightLabel: fmtWeight(w, weightMode),
        setsRepsLabel: `1 × ${r}`,
        hasPR: Boolean(s?.isPR)
      });
    }
  }
  return groups;
}

export function fmtRest(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export function fmtRestLabel(preset, seconds) {
  if (preset === 'heavy') return `Heavy ${fmtRest(seconds)}`;
  if (preset === 'normal') return `Normal ${fmtRest(seconds)}`;
  return fmtRest(seconds);
}

export function toDateISO(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseDateISO(dateISO) {
  const [y, m, d] = String(dateISO).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function getWeekStartISO(date = new Date()) {
  const d = typeof date === 'string' ? parseDateISO(date) : new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day; // Monday start
  d.setDate(d.getDate() + diff);
  return toDateISO(d);
}

export function addDaysISO(dateISO, days) {
  const d = parseDateISO(dateISO);
  d.setDate(d.getDate() + days);
  return toDateISO(d);
}

export function formatDateShort(dateISO) {
  if (!dateISO) return '';
  const d = parseDateISO(dateISO);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatDateLong(dateISO) {
  if (!dateISO) return '';
  const d = parseDateISO(dateISO);
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

export function daysSince(isoTimestamp) {
  if (!isoTimestamp) return null;
  const ms = Date.now() - new Date(isoTimestamp).getTime();
  return Math.max(0, Math.floor(ms / (1000 * 60 * 60 * 24)));
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function setupIdFor(exerciseId, gymId = 'default') {
  return `${gymId}::${exerciseId}`;
}

export function weightModeShort(mode) {
  if (mode === 'bw') return 'BW';
  if (mode === 'bw_plus') return 'BW+';
  if (mode === 'bw_minus') return 'Assisted';
  return 'Weighted';
}

export function weightInputLabel(mode) {
  if (mode === 'bw_plus') return 'Added kg';
  if (mode === 'bw_minus') return 'Assist kg';
  return 'Weight kg';
}
