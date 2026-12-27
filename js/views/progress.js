import { putOne, deleteOne } from '../db.js';
import { getExerciseHistory, getExercisePRs, getWeeklyMuscleVolume } from '../analytics.js';
import { renderLineChart, renderVolumeBars } from '../components/charts.js';
import {
  addDaysISO,
  esc,
  fmtNum,
  fmtWeight,
  groupSetsForDisplay,
  formatDateLong,
  formatDateShort,
  getWeekStartISO,
  parseDecimal,
  parseReps,
  roundWeight,
  toDateISO
} from '../utils.js';

export function renderProgressView(root, ctx) {
  const { state, render } = ctx;

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Progress</h1>
        <p class="page-subtitle">Charts, PRs, workout calendar & weekly sets</p>
      </div>
    </div>

    <div class="segmented">
      <button type="button" class="seg-btn${state.progressSubTab === 'exercises' ? ' active' : ''}" data-ptab="exercises">Exercises</button>
      <button type="button" class="seg-btn${state.progressSubTab === 'calendar' ? ' active' : ''}" data-ptab="calendar">Calendar</button>
      <button type="button" class="seg-btn${state.progressSubTab === 'volume' ? ' active' : ''}" data-ptab="volume">Volume</button>
    </div>

    <div id="progress-sub-root"></div>
  `;

  root.querySelectorAll('[data-ptab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.progressSubTab = btn.dataset.ptab;
      render();
    });
  });

  const subRoot = root.querySelector('#progress-sub-root');
  if (state.progressSubTab === 'calendar') renderCalendarTab(subRoot, ctx);
  else if (state.progressSubTab === 'volume') renderVolumeTab(subRoot, ctx);
  else renderExerciseProgressTab(subRoot, ctx);
}

function renderExerciseProgressTab(container, ctx) {
  const { state, exercisesById, render } = ctx;
  const activeExercises = state.exercises.filter((e) => !e.isArchived);
  const selectedEx = exercisesById.get(state.selectedExerciseId) || activeExercises[0] || null;
  if (selectedEx) state.selectedExerciseId = selectedEx.id;

  if (!selectedEx) {
    container.innerHTML = `<div class="card empty-state"><strong>No exercises yet</strong></div>`;
    return;
  }

  const history = getExerciseHistory(selectedEx.id, state.sessions, selectedEx.weightMode);
  const prs = getExercisePRs(selectedEx.id, state.sessions, selectedEx.weightMode);
  const isBW = selectedEx.weightMode === 'bw';
  const metric = isBW ? 'topWeight' : (state.chartMetric || 'topWeight');

  container.innerHTML = `
    <div class="field">
      <label for="prog-ex-select">Exercise</label>
      <select id="prog-ex-select" class="select">
        ${activeExercises.map((ex) => `<option value="${esc(ex.id)}"${ex.id === selectedEx.id ? ' selected' : ''}>${esc(ex.name)} (${esc(ex.muscleGroup)})</option>`).join('')}
      </select>
    </div>

    <div class="stats-grid">
      <div class="stat-box">
        <div class="stat-label">${isBW ? 'Mode' : (selectedEx.weightMode === 'bw_minus' ? 'Least Assist' : 'Best Weight')}</div>
        <div class="stat-value">${prs.bestWeight !== null ? esc(isBW ? 'BW' : fmtWeight(prs.bestWeight, selectedEx.weightMode)) : '—'}</div>
      </div>
      <div class="stat-box">
        <div class="stat-label">Best Reps</div>
        <div class="stat-value">${prs.bestReps !== null ? prs.bestReps : '—'}</div>
      </div>
      <div class="stat-box">
        <div class="stat-label">Est. 1RM</div>
        <div class="stat-value">${prs.bestE1RM !== null ? `${esc(fmtNum(prs.bestE1RM))} kg` : '—'}</div>
      </div>
    </div>

    <section class="card">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
        <span class="section-label" style="margin:0;">${isBW ? 'Top Reps Trend' : (metric === 'topE1RM' ? 'Est. 1RM Trend' : 'Top Weight Trend')}</span>
        ${!isBW && selectedEx.weightMode !== 'bw_minus' ? `
          <div class="row-actions">
            <button type="button" class="btn btn-xs${metric === 'topWeight' ? ' btn-primary' : ''}" data-metric="topWeight">Weight</button>
            <button type="button" class="btn btn-xs${metric === 'topE1RM' ? ' btn-primary' : ''}" data-metric="topE1RM">e1RM</button>
          </div>
        ` : ''}
      </div>
      ${renderLineChart(history, {
        valueKey: metric,
        unit: isBW ? 'reps' : 'kg',
        emptyText: `No logs for ${selectedEx.name}`
      })}
    </section>

    <section class="card">
      <div class="section-label">History (${history.length})</div>
      ${history.length === 0 ? `<div class="dim" style="font-size:13px;">No sessions recorded yet.</div>` : [...history].reverse().map((item) => `
        <div class="list-row">
          <div>
            <div style="font-weight:600; font-size:14px;">
              ${esc(formatDateShort(item.dateISO))}
              ${item.isBaseline ? `<span class="pill" style="margin-left:5px;">Baseline</span>` : ''}
            </div>
            <div class="muted" style="font-size:12px;">${esc(item.splitDayName)}</div>
            ${item.note ? `<div class="muted" style="font-size:12px; margin-top:3px; font-style:italic;">“${esc(item.note)}”</div>` : ''}
          </div>
          <div class="mono" style="text-align:right; font-size:13px;">
            ${groupSetsForDisplay(item.sets, selectedEx.weightMode).map((g) => `
              <div>
                <span style="font-weight:700; color:var(--text);">${esc(g.setsRepsLabel)}</span>
                <span class="muted" style="margin-left:6px;">${esc(g.weightLabel)}</span>
                ${g.hasPR ? ' <span class="pr-badge">PR</span>' : ''}
              </div>
            `).join('')}
          </div>
        </div>
      `).join('')}
    </section>
  `;

  container.querySelector('#prog-ex-select')?.addEventListener('change', (e) => {
    state.selectedExerciseId = e.target.value;
    render();
  });

  container.querySelectorAll('[data-metric]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.chartMetric = btn.dataset.metric;
      render();
    });
  });

  container.querySelectorAll('.chart-dot').forEach((dot) => {
    dot.addEventListener('click', () => {
      const idx = Number(dot.dataset.chartIdx);
      const pt = history[idx];
      const readout = container.querySelector('#chart-readout');
      if (!pt || !readout) return;
      const val = pt[metric];
      readout.textContent = `${formatDateShort(pt.dateISO)}${pt.isBaseline ? ' (Baseline)' : ''}: ${fmtNum(val)} ${isBW ? 'reps' : 'kg'}`;
    });
  });
}

function renderCalendarTab(container, ctx) {
  const { state, openModal, render, toast } = ctx;
  const year = state.calYear;
  const month = state.calMonth;
  const todayISO = toDateISO(new Date());

  const realSessions = state.sessions.filter((s) => !s.isBaseline);
  const byDate = new Map();
  for (const s of realSessions) {
    if (!byDate.has(s.dateISO)) byDate.set(s.dateISO, []);
    byDate.get(s.dateISO).push(s);
  }

  const firstOfMonth = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startOffset = (firstOfMonth.getDay() + 6) % 7; // Monday = 0
  const monthLabel = firstOfMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  const cells = [];
  for (let i = 0; i < startOffset; i++) {
    cells.push(`<div class="cal-day empty"></div>`);
  }
  for (let day = 1; day <= daysInMonth; day++) {
    const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const trained = byDate.has(iso);
    const cls = ['cal-day'];
    if (iso === todayISO) cls.push('today');
    if (trained) cls.push('trained');
    if (iso === state.selectedDateISO) cls.push('selected');
    cells.push(`
      <button type="button" class="${cls.join(' ')}" data-cal-date="${iso}">
        <span>${day}</span>
        ${trained ? '<span class="cal-dot"></span>' : ''}
      </button>
    `);
  }

  const selectedSessions = state.selectedDateISO ? (byDate.get(state.selectedDateISO) || []) : [];

  container.innerHTML = `
    <section class="card">
      <div class="cal-header">
        <button type="button" class="btn btn-xs" id="cal-prev" aria-label="Previous month">‹ Prev</button>
        <strong>${esc(monthLabel)}</strong>
        <button type="button" class="btn btn-xs" id="cal-next" aria-label="Next month">Next ›</button>
      </div>
      <div class="cal-grid">
        ${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => `<div class="cal-weekday">${d}</div>`).join('')}
        ${cells.join('')}
      </div>
    </section>

    <section class="card">
      <div class="section-label">
        ${state.selectedDateISO ? esc(formatDateLong(state.selectedDateISO)) : 'Recent Workouts'}
      </div>
      ${state.selectedDateISO ? (
        selectedSessions.length === 0
          ? `<div class="dim" style="font-size:13px;">No workout logged on this date.</div>`
          : selectedSessions.map((sess) => renderSessionSummaryRow(sess)).join('')
      ) : (
        realSessions.length === 0
          ? `<div class="empty-state" style="padding:14px;"><strong>No finished workouts yet</strong>Finish a session to see it on your calendar.</div>`
          : [...realSessions]
              .sort((a, b) => new Date(b.completedAt || b.dateISO).getTime() - new Date(a.completedAt || a.dateISO).getTime())
              .slice(0, 8)
              .map((sess) => renderSessionSummaryRow(sess)).join('')
      )}
    </section>
  `;

  container.querySelector('#cal-prev')?.addEventListener('click', () => {
    if (state.calMonth === 0) { state.calMonth = 11; state.calYear--; }
    else state.calMonth--;
    render();
  });

  container.querySelector('#cal-next')?.addEventListener('click', () => {
    if (state.calMonth === 11) { state.calMonth = 0; state.calYear++; }
    else state.calMonth++;
    render();
  });

  container.querySelectorAll('[data-cal-date]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const iso = btn.dataset.calDate;
      state.selectedDateISO = state.selectedDateISO === iso ? null : iso;
      render();
    });
  });

  container.querySelectorAll('[data-open-session]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sess = state.sessions.find((s) => s.id === btn.dataset.openSession);
      if (sess) openSessionEditorModal(ctx, sess);
    });
  });

  void openModal;
  void toast;
}

function renderSessionSummaryRow(sess) {
  const setCount = sess.entries.reduce((sum, e) => sum + (e.sets || []).filter((s) => s.completed).length, 0);
  return `
    <button type="button" class="list-row-btn" data-open-session="${esc(sess.id)}">
      <div>
        <div style="font-weight:700; font-size:14px;">${esc(sess.splitDayName || 'Workout')}</div>
        <div class="muted" style="font-size:12px;">${esc(formatDateShort(sess.dateISO))} · ${sess.entries.length} ${sess.entries.length === 1 ? 'exercise' : 'exercises'} · ${setCount} ${setCount === 1 ? 'set' : 'sets'}</div>
      </div>
      <span class="pill">Edit</span>
    </button>
  `;
}

function openSessionEditorModal(ctx, session) {
  const { state, openModal, render, toast } = ctx;
  const draft = JSON.parse(JSON.stringify(session));

  openModal(`
    <div class="modal-header">
      <h2>${esc(draft.splitDayName)} · ${esc(formatDateShort(draft.dateISO))}</h2>
      <button type="button" class="btn btn-xs btn-ghost" data-close>Close</button>
    </div>
    <div id="edit-session-body"></div>
    <div class="modal-actions">
      <button type="button" class="btn btn-danger" id="btn-del-session" style="flex:0 0 auto;">Delete</button>
      <button type="button" class="btn" data-close>Cancel</button>
      <button type="button" class="btn btn-primary" id="btn-save-session">Save</button>
    </div>
  `, (el, close) => {
    const body = el.querySelector('#edit-session-body');
    el.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));

    function draw() {
      if (draft.entries.length === 0) {
        body.innerHTML = `<div class="dim" style="font-size:13px;">No exercises left in this session.</div>`;
        return;
      }
      body.innerHTML = draft.entries.map((ent, eIdx) => `
        <div class="card" style="background:var(--bg); padding:10px; margin-bottom:8px;">
          <div style="font-weight:700; font-size:14px; margin-bottom:6px;">${esc(ent.exerciseName)}</div>
          ${ent.sets.map((s, sIdx) => `
            <div style="display:grid; grid-template-columns:auto 1fr 1fr auto; gap:6px; align-items:center; margin-bottom:6px;">
              <span class="dim mono" style="font-size:12px;">#${sIdx + 1}</span>
              ${ent.weightMode === 'bw'
                ? `<span class="mono muted" style="font-size:13px; text-align:center;">BW</span>`
                : `<input class="input mono" style="min-height:38px; padding:6px 8px;" type="text" inputmode="decimal" data-sw="${eIdx}:${sIdx}" value="${esc(fmtNum(s.weight ?? 0))}" aria-label="Weight" />`
              }
              <input class="input mono" style="min-height:38px; padding:6px 8px;" type="text" inputmode="numeric" data-sr="${eIdx}:${sIdx}" value="${esc(String(s.reps ?? 0))}" aria-label="Reps" />
              <button type="button" class="btn btn-xs btn-danger" data-sdel="${eIdx}:${sIdx}" aria-label="Delete set">×</button>
            </div>
          `).join('')}
          <input class="input" style="min-height:36px; padding:6px 10px; font-size:12px; margin-top:4px;" type="text" data-snote="${eIdx}" value="${esc(ent.sessionNote || '')}" placeholder="Session note (optional)" aria-label="Session note" />
        </div>
      `).join('');

      body.querySelectorAll('[data-sw]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const [eIdx, sIdx] = inp.dataset.sw.split(':').map(Number);
          const p = parseDecimal(inp.value);
          if (p !== null) draft.entries[eIdx].sets[sIdx].weight = roundWeight(p);
        });
      });
      body.querySelectorAll('[data-sr]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const [eIdx, sIdx] = inp.dataset.sr.split(':').map(Number);
          const p = parseReps(inp.value);
          if (p !== null) draft.entries[eIdx].sets[sIdx].reps = p;
        });
      });
      body.querySelectorAll('[data-sdel]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const [eIdx, sIdx] = btn.dataset.sdel.split(':').map(Number);
          draft.entries[eIdx].sets.splice(sIdx, 1);
          if (draft.entries[eIdx].sets.length === 0) draft.entries.splice(eIdx, 1);
          draw();
        });
      });
      body.querySelectorAll('[data-snote]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const eIdx = Number(inp.dataset.snote);
          if (draft.entries[eIdx]) draft.entries[eIdx].sessionNote = inp.value;
        });
      });
    }

    draw();

    el.querySelector('#btn-del-session')?.addEventListener('click', async () => {
      await deleteOne('sessions', session.id);
      state.sessions = state.sessions.filter((s) => s.id !== session.id);
      close();
      render();
      toast('Workout deleted');
    });

    el.querySelector('#btn-save-session')?.addEventListener('click', async () => {
      draft.entries = draft.entries.filter((e) => e.sets.length > 0);
      await putOne('sessions', draft);
      const idx = state.sessions.findIndex((s) => s.id === draft.id);
      if (idx >= 0) state.sessions[idx] = draft;
      close();
      render();
      toast('Session updated', 'success');
    });
  });
}

function renderVolumeTab(container, ctx) {
  const { state, exercisesById, render } = ctx;
  const currentWeekStart = getWeekStartISO(new Date());
  const offset = Number(state.volumeWeekOffset) || 0;
  const weekStart = addDaysISO(currentWeekStart, offset * 7);
  const weekEnd = addDaysISO(weekStart, 6);

  const volumeMap = getWeeklyMuscleVolume(state.sessions, exercisesById, weekStart);
  const totalSets = Object.values(volumeMap).reduce((sum, n) => sum + n, 0);

  const label = offset === 0
    ? 'This Week'
    : (offset === -1 ? 'Last Week' : `${formatDateShort(weekStart)} – ${formatDateShort(weekEnd)}`);

  container.innerHTML = `
    <section class="card">
      <div class="cal-header">
        <button type="button" class="btn btn-xs" id="vol-prev">‹ Prev</button>
        <div style="text-align:center;">
          <strong style="display:block;">${esc(label)}</strong>
          <span class="dim" style="font-size:11px;">${esc(formatDateShort(weekStart))} – ${esc(formatDateShort(weekEnd))}</span>
        </div>
        <button type="button" class="btn btn-xs" id="vol-next"${offset >= 0 ? ' disabled style="opacity:0.4;"' : ''}>Next ›</button>
      </div>
      <div style="text-align:center; padding-top:4px;">
        <div class="mono" style="font-size:28px; font-weight:800;">${totalSets}</div>
        <div class="muted" style="font-size:12px;">Total working sets (baseline excluded)</div>
      </div>
    </section>

    <section class="card">
      <div class="section-label">Sets per Muscle Group</div>
      ${renderVolumeBars(volumeMap)}
    </section>
  `;

  container.querySelector('#vol-prev')?.addEventListener('click', () => {
    state.volumeWeekOffset = offset - 1;
    render();
  });

  container.querySelector('#vol-next')?.addEventListener('click', () => {
    if (offset >= 0) return;
    state.volumeWeekOffset = offset + 1;
    render();
  });
}
