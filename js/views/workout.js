import { putOne, deleteOne } from '../db.js';
import {
  didBeatLast,
  getExerciseHistory,
  getExercisePRs,
  getLastPerformance,
  getNextSuggestedDayIndex,
  isSetPR,
  pickMostRecentOption
} from '../analytics.js';
import { renderLineChart } from '../components/charts.js';
import { compressMachinePhoto } from '../image.js';
import {
  esc,
  fmtNum,
  fmtRest,
  fmtRestLabel,
  fmtSetShort,
  fmtWeight,
  groupSetsForDisplay,
  formatDateShort,
  parseDecimal,
  parseReps,
  roundWeight,
  setupIdFor,
  toDateISO,
  uid,
  weightInputLabel
} from '../utils.js';

function buildEntryFromExercise(exercise, targetSets, sessions) {
  const last = getLastPerformance(exercise.id, sessions);
  const count = Math.max(1, Number(targetSets) || 1);
  const sets = [];
  for (let i = 0; i < count; i++) {
    const prev = last?.sets?.[i] || last?.sets?.[last.sets.length - 1] || null;
    sets.push({
      weight: exercise.weightMode === 'bw' ? 0 : (prev ? Number(prev.weight ?? 0) : 0),
      reps: prev ? Number(prev.reps ?? 0) : 0,
      completed: false,
      beatLast: false,
      isPR: false,
      prevWeight: prev ? Number(prev.weight ?? 0) : null,
      prevReps: prev ? Number(prev.reps ?? 0) : null,
      prevIsBaseline: Boolean(last?.isBaseline)
    });
  }
  return {
    id: uid('ent'),
    exerciseId: exercise.id,
    exerciseName: exercise.name,
    weightMode: exercise.weightMode,
    sessionNote: '',
    collapsed: false,
    prevNote: last?.note || '',
    prevNoteDate: last?.note ? last.dateISO : null,
    sets
  };
}

function getPrevSetForRow(set, entry, idx, sessions) {
  if (set.prevReps !== null && set.prevReps !== undefined) {
    return { weight: set.prevWeight ?? 0, reps: set.prevReps };
  }
  const last = getLastPerformance(entry.exerciseId, sessions);
  if (!last || !last.sets.length) return null;
  return last.sets[idx] || last.sets[last.sets.length - 1] || null;
}

function evaluateSetBadges(set, entry, idx, sessions) {
  if (!set.completed) {
    set.beatLast = false;
    set.isPR = false;
    return;
  }
  const prev = getPrevSetForRow(set, entry, idx, sessions);
  set.beatLast = prev ? didBeatLast(set, prev, entry.weightMode) : false;
  set.isPR = isSetPR(set, sessions, entry.exerciseId, entry.weightMode);
}

export function renderWorkoutView(root, ctx) {
  const { state, activeSplit } = ctx;
  if (state.activeSession) {
    renderActiveWorkout(root, ctx);
  } else {
    renderIdleWorkout(root, ctx);
  }
}

function renderIdleWorkout(root, ctx) {
  const { state, activeSplit, exercisesById, openModal, toast, persistActiveSession, render } = ctx;
  const days = activeSplit?.days || [];
  const nextIdx = getNextSuggestedDayIndex(activeSplit, state.sessions);
  const nextDay = days[nextIdx] || null;

  const lastReal = [...state.sessions]
    .filter((s) => !s.isBaseline)
    .sort((a, b) => new Date(b.completedAt || b.dateISO).getTime() - new Date(a.completedAt || a.dateISO).getTime())[0] || null;

  const dayButtons = days
    .map((d, i) => `
      <button type="button" class="chip-btn${i === nextIdx ? ' active' : ''}" data-start-day-id="${esc(d.id)}">
        ${esc(d.name)} <span class="dim">(${d.exercises.length})</span>
      </button>
    `).join('');

  const exCount = nextDay ? nextDay.exercises.length : 0;
  const setCount = nextDay ? nextDay.exercises.reduce((sum, x) => sum + (Number(x.targetSets) || 1), 0) : 0;
  const lastRealSetCount = lastReal ? lastReal.entries.reduce((acc, e) => acc + (e.sets || []).filter((s) => s.completed).length, 0) : 0;

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Kilo</h1>
        <p class="page-subtitle">${activeSplit ? `Active split: ${esc(activeSplit.name)}` : 'No active split yet'}</p>
      </div>
      <span class="pill pill-indigo">Offline</span>
    </div>

    ${nextDay ? `
      <section class="card card-hero">
        <div class="section-label">Next Up</div>
        <div style="display:flex; justify-content:space-between; align-items:flex-end; gap:12px; margin-bottom:14px;">
          <div>
            <div style="font-size:26px; font-weight:800; letter-spacing:-0.03em; line-height:1.1;">${esc(nextDay.name)}</div>
            <div class="muted" style="font-size:13px; margin-top:4px;">
              ${exCount} ${exCount === 1 ? 'exercise' : 'exercises'} · ${setCount} working ${setCount === 1 ? 'set' : 'sets'}
            </div>
          </div>
          <span class="pill pill-emerald">Suggested</span>
        </div>
        <button type="button" class="btn btn-primary btn-block" id="btn-start-suggested">
          Start ${esc(nextDay.name)}
        </button>
      </section>
    ` : `
      <section class="card">
        <div class="empty-state" style="padding:14px 8px;">
          <strong>No split configured</strong>
          Create a split in the Splits tab or start a blank workout below.
        </div>
      </section>
    `}

    <section class="card">
      <div class="section-label">Choose Workout</div>
      <div class="pill-row">
        ${dayButtons}
        <button type="button" class="chip-btn" id="btn-start-blank">+ Blank Workout</button>
      </div>
    </section>

    ${lastReal ? `
      <section class="card">
        <div class="section-label">Last Session</div>
        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px;">
          <div>
            <div style="font-weight:700;">${esc(lastReal.splitDayName || 'Workout')}</div>
            <div class="muted" style="font-size:13px;">${esc(formatDateShort(lastReal.dateISO))} · ${lastRealSetCount} ${lastRealSetCount === 1 ? 'set' : 'sets'} done</div>
          </div>
          <button type="button" class="btn btn-sm" id="btn-view-last-history">View</button>
        </div>
      </section>
    ` : `
      <section class="card">
        <div class="section-label">Baseline Ready</div>
        <p class="muted" style="margin:0; font-size:13px;">
          Your Google Sheet lifts and machine settings are pre-loaded as a Day-0 baseline. Beat any number on your first workout to light it up green.
        </p>
      </section>
    `}

    ${nextDay ? `
      <section class="card">
        <div class="section-label">${esc(nextDay.name)} Preview</div>
        ${nextDay.exercises.slice(0, 6).map((item) => {
          const primaryEx = exercisesById.get(item.exerciseId);
          if (!primaryEx) return '';
          const altEx = item.altExerciseId ? exercisesById.get(item.altExerciseId) : null;
          const validAlt = altEx && !altEx.isArchived ? altEx : null;
          const chosenId = validAlt ? pickMostRecentOption(primaryEx.id, validAlt.id, state.sessions) : primaryEx.id;
          const ex = (chosenId === validAlt?.id ? validAlt : primaryEx) || primaryEx;
          const last = getLastPerformance(ex.id, state.sessions);
          const groups = last?.sets?.length ? groupSetsForDisplay(last.sets, ex.weightMode) : [];
          const lastHtml = groups.length
            ? groups.map((g) => `
                <div class="mono" style="text-align:right; line-height:1.25;">
                  <span style="font-weight:700; color:var(--text);">${esc(g.weightLabel)}</span>
                  <span class="muted" style="margin-left:6px;">${esc(g.setsRepsLabel)}</span>
                </div>
              `).join('')
            : `<span class="mono muted" style="font-size:12px;">No history</span>`;
          const titleHtml = validAlt
            ? `${esc(primaryEx.name)} <span class="dim">/</span> ${esc(validAlt.name)}`
            : esc(ex.name);
          const subHtml = validAlt
            ? `Next: ${esc(ex.name)} · ${fmtRest(ex.restSeconds)} rest`
            : `${esc(ex.muscleGroup)} · ${fmtRest(ex.restSeconds)} rest`;
          return `
            <div class="list-row">
              <div style="min-width:0;">
                <div style="font-weight:600; font-size:14px;">${titleHtml}</div>
                <div class="muted" style="font-size:12px;">${subHtml}</div>
              </div>
              <div style="flex-shrink:0; font-size:12px;">${lastHtml}</div>
            </div>
          `;
        }).join('')}
        ${nextDay.exercises.length > 6 ? `<div class="dim" style="font-size:12px; margin-top:8px;">+ ${nextDay.exercises.length - 6} more exercises</div>` : ''}
      </section>
    ` : ''}
  `;

  async function startWorkoutForDay(day) {
    const entries = [];
    for (const item of day?.exercises || []) {
      const primaryEx = exercisesById.get(item.exerciseId);
      if (!primaryEx) continue;
      const altEx = item.altExerciseId ? exercisesById.get(item.altExerciseId) : null;
      const validAlt = altEx && !altEx.isArchived ? altEx : null;
      const chosenId = validAlt ? pickMostRecentOption(primaryEx.id, validAlt.id, state.sessions) : primaryEx.id;
      const chosenEx = (chosenId === validAlt?.id ? validAlt : primaryEx) || primaryEx;
      const ent = buildEntryFromExercise(chosenEx, item.targetSets, state.sessions);
      ent.slotOptions = validAlt ? [primaryEx.id, validAlt.id] : null;
      entries.push(ent);
    }
    state.activeSession = {
      id: 'current',
      splitId: activeSplit?.id || null,
      splitDayId: day?.id || null,
      splitDayName: day?.name || 'Custom Workout',
      startedAt: new Date().toISOString(),
      entries,
      timer: null
    };
    await persistActiveSession();
    render();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  root.querySelector('#btn-start-suggested')?.addEventListener('click', () => {
    if (nextDay) startWorkoutForDay(nextDay);
  });

  root.querySelectorAll('[data-start-day-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const day = days.find((d) => d.id === btn.dataset.startDayId);
      if (day) startWorkoutForDay(day);
    });
  });

  root.querySelector('#btn-start-blank')?.addEventListener('click', async () => {
    state.activeSession = {
      id: 'current',
      splitId: null,
      splitDayId: null,
      splitDayName: 'Custom Workout',
      startedAt: new Date().toISOString(),
      entries: [],
      timer: null
    };
    await persistActiveSession();
    render();
    openExercisePickerModal(ctx, { mode: 'add' });
  });

  root.querySelector('#btn-view-last-history')?.addEventListener('click', () => {
    if (!lastReal) return;
    state.progressSubTab = 'calendar';
    state.selectedDateISO = lastReal.dateISO;
    const d = new Date(lastReal.dateISO + 'T00:00:00');
    state.calYear = d.getFullYear();
    state.calMonth = d.getMonth();
    ctx.switchTab('progress');
  });

  // Unused imports guard
  void openModal;
  void toast;
}

function renderActiveWorkout(root, ctx) {
  const { state, exercisesById, setupsByExerciseId, timer, persistActiveSession, openModal, closeModal, toast, render } = ctx;
  const session = state.activeSession;

  let totalSets = 0;
  let doneSets = 0;
  for (const ent of session.entries) {
    totalSets += ent.sets.length;
    doneSets += ent.sets.filter((s) => s.completed).length;
  }

  const cardsHtml = session.entries.map((entry, eIdx) => {
    const ex = exercisesById.get(entry.exerciseId);
    const muscle = ex?.muscleGroup || 'Other';
    const step = ex?.weightStep ?? 2.5;
    const restSec = ex?.restSeconds ?? 180;
    const restPreset = ex?.restPreset ?? 'normal';
    const setup = setupsByExerciseId.get(entry.exerciseId);
    const hasFields = setup && Array.isArray(setup.fields) && setup.fields.length > 0;
    const hasNote = Boolean(setup?.note?.trim());
    const hasPhoto = Boolean(setup?.photoDataUrl);

    const setRowsHtml = entry.sets.map((set, sIdx) => {
      const prev = getPrevSetForRow(set, entry, sIdx, state.sessions);
      const lastLabel = prev ? `Last: ${fmtSetShort(prev, entry.weightMode)}` : 'No prior log';
      const rowClasses = ['set-row'];
      if (set.completed) rowClasses.push('completed');
      if (set.completed && set.beatLast) rowClasses.push('beat-last');

      const wMode = entry.weightMode || 'weighted';
      const wVal = set.weight === '' ? '' : fmtNum(set.weight ?? 0);

      return `
        <div class="${rowClasses.join(' ')}" data-entry-idx="${eIdx}" data-set-idx="${sIdx}">
          <div class="set-row-top">
            <div class="set-row-meta">
              <span class="set-num">Set ${sIdx + 1}</span>
              <span class="set-last mono">${esc(lastLabel)}</span>
              ${set.completed && set.isPR ? '<span class="pr-badge">PR</span>' : ''}
            </div>
            ${entry.sets.length > 1 ? `<button type="button" class="del-set-btn" data-action="del-set" aria-label="Delete set">×</button>` : ''}
          </div>
          <div class="set-controls">
            ${wMode !== 'bw' ? `
              <div class="stepper-group">
                <span class="stepper-label">${esc(weightInputLabel(wMode))}</span>
                <div class="stepper">
                  <button type="button" class="step-btn" data-action="w-minus" data-step="${step}" aria-label="Decrease weight">−</button>
                  <input class="step-input" type="text" inputmode="decimal" data-field="weight" value="${esc(wVal)}" aria-label="Weight" />
                  <button type="button" class="step-btn" data-action="w-plus" data-step="${step}" aria-label="Increase weight">+</button>
                </div>
              </div>
            ` : `
              <div class="stepper-group" style="max-width:90px;">
                <span class="stepper-label">Load</span>
                <div class="stepper" style="align-items:center; justify-content:center;">
                  <span class="mono muted" style="font-size:13px; font-weight:700;">BW</span>
                </div>
              </div>
            `}
            <div class="stepper-group">
              <span class="stepper-label">Reps</span>
              <div class="stepper">
                <button type="button" class="step-btn" data-action="r-minus" aria-label="Decrease reps">−</button>
                <input class="step-input" type="text" inputmode="numeric" data-field="reps" value="${esc(set.reps === '' ? '' : String(set.reps ?? 0))}" aria-label="Reps" />
                <button type="button" class="step-btn" data-action="r-plus" aria-label="Increase reps">+</button>
              </div>
            </div>
            <button type="button" class="check-btn${set.completed ? ' done' : ''}" data-action="toggle-done" aria-label="Complete set">
              ✓
            </button>
          </div>
        </div>
      `;
    }).join('');

    const slotPair = Array.isArray(entry.slotOptions) && entry.slotOptions.length === 2
      ? entry.slotOptions.map((id) => exercisesById.get(id)).filter((x) => x && !x.isArchived)
      : [];
    const slotToggleHtml = slotPair.length === 2 ? `
      <div class="slot-toggle" role="group" aria-label="Choose exercise">
        ${slotPair.map((opt) => `
          <button
            type="button"
            class="slot-opt${opt.id === entry.exerciseId ? ' active' : ''}"
            data-action="switch-slot"
            data-eidx="${eIdx}"
            data-target-ex="${esc(opt.id)}"
            title="${esc(opt.name)}"
          >${esc(opt.name)}</button>
        `).join('')}
      </div>
    ` : '';

    const allDone = entry.sets.length > 0 && entry.sets.every((s) => s.completed);
    if (entry.collapsed && allDone) {
      const doneSetsOnly = entry.sets.filter((s) => s.completed);
      const anyPR = doneSetsOnly.some((s) => s.isPR);
      const groups = groupSetsForDisplay(doneSetsOnly, entry.weightMode);
      const hasTodayNote = Boolean((entry.sessionNote || '').trim());
      return `
        <button type="button" class="exercise-card collapsed" data-action="expand-ex" data-eidx="${eIdx}">
          <div class="collapsed-left">
            <span class="collapsed-check" aria-hidden="true">✓</span>
            <span class="collapsed-name">${esc(entry.exerciseName)}</span>
            ${anyPR ? '<span class="pr-badge">PR</span>' : ''}
            ${hasTodayNote ? '<span class="dim" style="font-size:11px;" title="Has session note">✎</span>' : ''}
          </div>
          <div class="collapsed-right mono">
            <div class="collapsed-summary">
              ${groups.map((g) => `
                <div>
                  <span style="font-weight:700; color:var(--text);">${esc(g.weightLabel)}</span>
                  <span class="muted" style="margin-left:5px;">${esc(g.setsRepsLabel)}</span>
                </div>
              `).join('')}
            </div>
            <span class="dim" aria-hidden="true" style="font-size:12px;">▾</span>
          </div>
        </button>
      `;
    }

    const prevNote = (entry.prevNote || '').trim();
    const todayNote = (entry.sessionNote || '').trim();

    return `
      <article class="exercise-card" data-entry-card="${eIdx}">
        ${slotToggleHtml}
        <div class="exercise-head">
          <div class="exercise-title-wrap">
            <button type="button" class="exercise-name-btn" data-action="peek-history" data-eidx="${eIdx}" title="View history & PRs">
              <span class="exercise-name">${esc(entry.exerciseName)}</span>
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M3 17l6-6 4 4 8-8"/>
                <path d="M17 7h4v4"/>
              </svg>
            </button>
            <div class="exercise-tags">
              <span class="pill">${esc(muscle)}</span>
              <button type="button" class="rest-chip" data-action="start-rest" data-eidx="${eIdx}" title="Tap to start rest timer">
                ⏱ ${esc(fmtRestLabel(restPreset, restSec))}
              </button>
            </div>
          </div>
          <div class="exercise-menu-btns">
            ${allDone ? `<button type="button" class="btn btn-xs btn-ghost" data-action="fold-ex" data-eidx="${eIdx}">Fold ▴</button>` : ''}
            <button type="button" class="btn btn-xs" data-action="swap-ex" data-eidx="${eIdx}">Swap</button>
            <button type="button" class="btn btn-xs btn-ghost" data-action="remove-ex" data-eidx="${eIdx}" aria-label="Remove exercise">×</button>
          </div>
        </div>

        <div class="setup-strip">
          <div class="setup-strip-main">
            ${hasFields ? `
              <div class="setup-chips">
                ${setup.fields.map((f) => `<span class="setup-chip"><span>${esc(f.label)}:</span> ${esc(f.value)}</span>`).join('')}
              </div>
            ` : (!hasNote && !hasPhoto ? `<span class="dim" style="font-size:12px;">No machine setup saved</span>` : '')}
            ${hasNote ? `<p class="setup-note">${esc(setup.note)}</p>` : ''}
          </div>
          ${hasPhoto ? `<img src="${setup.photoDataUrl}" alt="Machine setup" class="setup-thumb" data-action="zoom-photo" data-eidx="${eIdx}" />` : ''}
          <button type="button" class="btn btn-xs" data-action="edit-setup" data-eidx="${eIdx}">
            ${hasFields || hasNote || hasPhoto ? 'Edit' : '+ Setup'}
          </button>
        </div>

        ${prevNote ? `
          <div class="last-note-banner">
            <span class="muted">Last note${entry.prevNoteDate ? ` (${esc(formatDateShort(entry.prevNoteDate))})` : ''}:</span> ${esc(prevNote)}
          </div>
        ` : ''}

        <div class="set-list">
          ${setRowsHtml}
        </div>

        ${todayNote ? `
          <button type="button" class="today-note-strip" data-action="edit-session-note" data-eidx="${eIdx}">
            <span><strong>Today:</strong> ${esc(todayNote)}</span>
            <span class="dim" style="font-size:11px; flex-shrink:0;">Edit</span>
          </button>
        ` : ''}

        <div class="exercise-footer">
          <div class="row-actions">
            <button type="button" class="btn btn-xs" data-action="add-set" data-eidx="${eIdx}">+ Add Set</button>
            <button type="button" class="btn btn-xs btn-ghost" data-action="edit-session-note" data-eidx="${eIdx}">${todayNote ? 'Note ✎' : '+ Note'}</button>
          </div>
          <span class="dim mono" style="font-size:11px;">Step ${fmtNum(step)} kg</span>
        </div>
      </article>
    `;
  }).join('');

  root.innerHTML = `
    <div class="workout-header">
      <div class="workout-header-title">
        <h1>${esc(session.splitDayName)}</h1>
        <div class="meta-line mono" id="workout-progress-count">${doneSets} / ${totalSets} sets done · Auto-saved</div>
      </div>
      <div class="workout-header-actions">
        <button type="button" class="btn btn-sm btn-ghost" id="btn-discard-workout">Discard</button>
        <button type="button" class="btn btn-sm btn-primary" id="btn-finish-workout">Finish</button>
      </div>
    </div>

    ${session.entries.length === 0 ? `
      <div class="card empty-state">
        <strong>Empty workout</strong>
        Add an exercise to start logging sets.
      </div>
    ` : cardsHtml}

    <button type="button" class="btn btn-block" id="btn-add-exercise" style="margin-bottom:10px;">
      + Add Exercise
    </button>
  `;

  function updateProgressHeader() {
    let t = 0;
    let d = 0;
    for (const ent of session.entries) {
      t += ent.sets.length;
      d += ent.sets.filter((s) => s.completed).length;
    }
    const el = root.querySelector('#workout-progress-count');
    if (el) el.textContent = `${d} / ${t} sets done · Auto-saved`;
  }

  function syncSetRowDOM(rowEl, entry, set, sIdx) {
    const prev = getPrevSetForRow(set, entry, sIdx, state.sessions);
    rowEl.classList.toggle('completed', Boolean(set.completed));
    rowEl.classList.toggle('beat-last', Boolean(set.completed && set.beatLast));
    const checkBtn = rowEl.querySelector('[data-action="toggle-done"]');
    checkBtn?.classList.toggle('done', Boolean(set.completed));

    const meta = rowEl.querySelector('.set-row-meta');
    if (meta) {
      const lastLabel = prev ? `Last: ${fmtSetShort(prev, entry.weightMode)}` : 'No prior log';
      meta.innerHTML = `
        <span class="set-num">Set ${sIdx + 1}</span>
        <span class="set-last mono">${esc(lastLabel)}</span>
        ${set.completed && set.isPR ? '<span class="pr-badge">PR</span>' : ''}
      `;
    }
    updateProgressHeader();
  }

  // Bind Discard & Finish
  root.querySelector('#btn-discard-workout')?.addEventListener('click', () => {
    openModal(`
      <div class="modal-header">
        <h2>Discard workout?</h2>
        <button type="button" class="btn btn-xs btn-ghost" data-close>Close</button>
      </div>
      <p class="muted" style="margin:0;">All sets logged in this unfinished session will be removed. Your saved history is untouched.</p>
      <div class="modal-actions">
        <button type="button" class="btn" data-close>Keep Lifting</button>
        <button type="button" class="btn btn-danger" id="confirm-discard">Discard</button>
      </div>
    `, (el, close) => {
      el.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
      el.querySelector('#confirm-discard')?.addEventListener('click', async () => {
        timer?.clear();
        state.activeSession = null;
        await deleteOne('activeSession', 'current');
        close();
        render();
        toast('Workout discarded');
      });
    });
  });

  root.querySelector('#btn-finish-workout')?.addEventListener('click', () => {
    const completedEntries = session.entries
      .map((ent) => ({
        exerciseId: ent.exerciseId,
        exerciseName: ent.exerciseName,
        weightMode: ent.weightMode,
        sessionNote: (ent.sessionNote || '').trim(),
        sets: ent.sets
          .filter((s) => s.completed && Number(s.reps) > 0)
          .map((s) => ({
            weight: ent.weightMode === 'bw' ? 0 : Number(s.weight ?? 0),
            reps: Number(s.reps ?? 0),
            completed: true,
            beatLast: Boolean(s.beatLast),
            isPR: Boolean(s.isPR)
          }))
      }))
      .filter((ent) => ent.sets.length > 0);

    if (completedEntries.length === 0) {
      toast('Complete at least 1 set before finishing', 'danger');
      return;
    }

    const totalDone = completedEntries.reduce((s, e) => s + e.sets.length, 0);
    const prsHit = [];
    for (const ent of completedEntries) {
      for (const s of ent.sets) {
        if (s.isPR) prsHit.push(`${ent.exerciseName}: ${fmtSetShort(s, ent.weightMode)}`);
      }
    }

    openModal(`
      <div class="modal-header">
        <h2>Finish ${esc(session.splitDayName)}?</h2>
        <button type="button" class="btn btn-xs btn-ghost" data-close>Close</button>
      </div>
      <div class="stats-grid" style="grid-template-columns:1fr 1fr;">
        <div class="stat-box">
          <div class="stat-label">Completed Sets</div>
          <div class="stat-value">${totalDone}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">PRs Hit</div>
          <div class="stat-value" style="color:${prsHit.length ? 'var(--success)' : 'var(--text)'};">${prsHit.length}</div>
        </div>
      </div>
      ${prsHit.length > 0 ? `
        <div class="card" style="background:var(--success-soft); border-color:var(--success-border); margin-bottom:0;">
          <div class="section-label" style="color:var(--success);">Personal Records</div>
          ${prsHit.map((line) => `<div class="mono" style="font-size:13px; margin-bottom:3px;">• ${esc(line)}</div>`).join('')}
        </div>
      ` : ''}
      <div class="modal-actions">
        <button type="button" class="btn" data-close>Back</button>
        <button type="button" class="btn btn-primary" id="confirm-finish">Save Workout</button>
      </div>
    `, (el, close) => {
      el.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
      el.querySelector('#confirm-finish')?.addEventListener('click', async () => {
        const finished = {
          id: uid('sess'),
          splitId: session.splitId,
          splitDayId: session.splitDayId,
          splitDayName: session.splitDayName,
          dateISO: toDateISO(new Date()),
          completedAt: new Date().toISOString(),
          isBaseline: false,
          entries: completedEntries
        };
        await putOne('sessions', finished);
        state.sessions.push(finished);

        if (session.splitId && session.splitDayId) {
          const split = state.splits.find((sp) => sp.id === session.splitId);
          const idx = split?.days?.findIndex((d) => d.id === session.splitDayId) ?? -1;
          if (idx >= 0) await ctx.saveMeta({ lastCompletedDayIndex: idx });
        }

        timer?.clear();
        state.activeSession = null;
        await deleteOne('activeSession', 'current');
        close();
        render();
        toast(`Saved ${totalDone} ${totalDone === 1 ? 'set' : 'sets'}${prsHit.length ? ` · ${prsHit.length} PR!` : ''}`, 'success');
      });
    });
  });

  root.querySelector('#btn-add-exercise')?.addEventListener('click', () => {
    openExercisePickerModal(ctx, { mode: 'add' });
  });

  // Card action delegation
  async function applySlotSwitch(eIdx, targetExId) {
    const entry = session.entries[eIdx];
    const targetEx = exercisesById.get(targetExId);
    if (!entry || !targetEx || entry.exerciseId === targetExId) return;
    const setCount = Math.max(1, entry.sets?.length || 1);
    const nextEntry = buildEntryFromExercise(targetEx, setCount, state.sessions);
    nextEntry.slotOptions = Array.isArray(entry.slotOptions) ? [...entry.slotOptions] : null;
    session.entries[eIdx] = nextEntry;
    await persistActiveSession();
    render();
    toast(`Switched to ${targetEx.name}`);
  }

  root.querySelectorAll('[data-action="switch-slot"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const eIdx = Number(btn.dataset.eidx);
      const targetExId = btn.dataset.targetEx;
      const entry = session.entries[eIdx];
      const targetEx = exercisesById.get(targetExId);
      if (!entry || !targetEx || entry.exerciseId === targetExId) return;
      const hasCompleted = (entry.sets || []).some((s) => s.completed);
      if (!hasCompleted) {
        applySlotSwitch(eIdx, targetExId);
        return;
      }
      openModal(`
        <div class="modal-header">
          <h2>Switch to ${esc(targetEx.name)}?</h2>
          <button type="button" class="btn btn-xs btn-ghost" data-close>Close</button>
        </div>
        <p class="muted" style="margin:0;">Completed sets logged on <strong>${esc(entry.exerciseName)}</strong> in this slot will be cleared.</p>
        <div class="modal-actions">
          <button type="button" class="btn" data-close>Cancel</button>
          <button type="button" class="btn btn-primary" id="confirm-slot-switch">Switch</button>
        </div>
      `, (el, close) => {
        el.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
        el.querySelector('#confirm-slot-switch')?.addEventListener('click', async () => {
          close();
          await applySlotSwitch(eIdx, targetExId);
        });
      });
    });
  });

  root.querySelectorAll('[data-action="start-rest"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const entry = session.entries[Number(btn.dataset.eidx)];
      const ex = exercisesById.get(entry?.exerciseId);
      if (!entry) return;
      timer?.start(ex?.restSeconds ?? 180, entry.exerciseName);
    });
  });

  root.querySelectorAll('[data-action="expand-ex"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const entry = session.entries[Number(btn.dataset.eidx)];
      if (!entry) return;
      entry.collapsed = false;
      await persistActiveSession();
      render();
    });
  });

  root.querySelectorAll('[data-action="fold-ex"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const entry = session.entries[Number(btn.dataset.eidx)];
      if (!entry) return;
      entry.collapsed = true;
      await persistActiveSession();
      render();
    });
  });

  root.querySelectorAll('[data-action="peek-history"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const entry = session.entries[Number(btn.dataset.eidx)];
      if (!entry) return;
      openExerciseHistoryPeekModal(ctx, entry.exerciseId);
    });
  });

  root.querySelectorAll('[data-action="edit-session-note"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openSessionNoteModal(ctx, Number(btn.dataset.eidx));
    });
  });

  root.querySelectorAll('[data-action="swap-ex"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openExercisePickerModal(ctx, { mode: 'swap', entryIndex: Number(btn.dataset.eidx) });
    });
  });

  root.querySelectorAll('[data-action="remove-ex"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const eIdx = Number(btn.dataset.eidx);
      const entry = session.entries[eIdx];
      if (!entry) return;
      session.entries.splice(eIdx, 1);
      await persistActiveSession();
      render();
      toast(`Removed ${entry.exerciseName}`);
    });
  });

  root.querySelectorAll('[data-action="add-set"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const eIdx = Number(btn.dataset.eidx);
      const entry = session.entries[eIdx];
      if (!entry) return;
      const lastInEntry = entry.sets[entry.sets.length - 1];
      const prevHist = getLastPerformance(entry.exerciseId, state.sessions);
      const prevSet = prevHist?.sets?.[entry.sets.length] || prevHist?.sets?.[prevHist.sets.length - 1] || null;
      entry.collapsed = false;
      entry.sets.push({
        weight: entry.weightMode === 'bw' ? 0 : (lastInEntry ? Number(lastInEntry.weight ?? 0) : (prevSet ? Number(prevSet.weight ?? 0) : 0)),
        reps: lastInEntry ? Number(lastInEntry.reps ?? 0) : (prevSet ? Number(prevSet.reps ?? 0) : 0),
        completed: false,
        beatLast: false,
        isPR: false,
        prevWeight: prevSet ? Number(prevSet.weight ?? 0) : null,
        prevReps: prevSet ? Number(prevSet.reps ?? 0) : null,
        prevIsBaseline: Boolean(prevHist?.isBaseline)
      });
      await persistActiveSession();
      render();
    });
  });

  root.querySelectorAll('[data-action="edit-setup"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const entry = session.entries[Number(btn.dataset.eidx)];
      if (!entry) return;
      openSetupEditorModal(ctx, entry.exerciseId, entry.exerciseName);
    });
  });

  root.querySelectorAll('[data-action="zoom-photo"]').forEach((img) => {
    img.addEventListener('click', () => {
      const entry = session.entries[Number(img.dataset.eidx)];
      const setup = setupsByExerciseId.get(entry?.exerciseId);
      if (!setup?.photoDataUrl) return;
      openModal(`
        <div class="modal-header">
          <h2>${esc(entry.exerciseName)} Setup</h2>
          <button type="button" class="btn btn-xs btn-ghost" data-close>Close</button>
        </div>
        <img src="${setup.photoDataUrl}" alt="Machine setup photo" class="photo-zoom" />
      `, (el, close) => {
        el.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
      });
    });
  });

  // Set row interactions
  root.querySelectorAll('.set-row').forEach((rowEl) => {
    const eIdx = Number(rowEl.dataset.entryIdx);
    const sIdx = Number(rowEl.dataset.setIdx);
    const entry = session.entries[eIdx];
    const set = entry?.sets?.[sIdx];
    if (!entry || !set) return;

    const wInput = rowEl.querySelector('[data-field="weight"]');
    const rInput = rowEl.querySelector('[data-field="reps"]');

    wInput?.addEventListener('input', () => {
      const raw = wInput.value.trim();
      if (raw === '' || raw === '.') return;
      const parsed = parseDecimal(raw);
      if (parsed === null) return;
      set.weight = roundWeight(parsed);
      evaluateSetBadges(set, entry, sIdx, state.sessions);
      syncSetRowDOM(rowEl, entry, set, sIdx);
      persistActiveSession();
    });

    wInput?.addEventListener('blur', () => {
      const parsed = parseDecimal(wInput.value);
      set.weight = parsed === null ? 0 : roundWeight(parsed);
      wInput.value = fmtNum(set.weight);
      evaluateSetBadges(set, entry, sIdx, state.sessions);
      syncSetRowDOM(rowEl, entry, set, sIdx);
      persistActiveSession();
    });

    rInput?.addEventListener('input', () => {
      const raw = rInput.value.trim();
      if (raw === '') return;
      const parsed = parseReps(raw);
      if (parsed === null) return;
      set.reps = parsed;
      evaluateSetBadges(set, entry, sIdx, state.sessions);
      syncSetRowDOM(rowEl, entry, set, sIdx);
      persistActiveSession();
    });

    rInput?.addEventListener('blur', () => {
      const parsed = parseReps(rInput.value);
      set.reps = parsed === null ? 0 : parsed;
      rInput.value = String(set.reps);
      evaluateSetBadges(set, entry, sIdx, state.sessions);
      syncSetRowDOM(rowEl, entry, set, sIdx);
      persistActiveSession();
    });

    rowEl.querySelector('[data-action="w-minus"]')?.addEventListener('click', (e) => {
      const step = Number(e.currentTarget.dataset.step) || 2.5;
      const current = Number(set.weight) || 0;
      set.weight = roundWeight(Math.max(0, current - step));
      if (wInput) wInput.value = fmtNum(set.weight);
      evaluateSetBadges(set, entry, sIdx, state.sessions);
      syncSetRowDOM(rowEl, entry, set, sIdx);
      persistActiveSession();
    });

    rowEl.querySelector('[data-action="w-plus"]')?.addEventListener('click', (e) => {
      const step = Number(e.currentTarget.dataset.step) || 2.5;
      const current = Number(set.weight) || 0;
      set.weight = roundWeight(current + step);
      if (wInput) wInput.value = fmtNum(set.weight);
      evaluateSetBadges(set, entry, sIdx, state.sessions);
      syncSetRowDOM(rowEl, entry, set, sIdx);
      persistActiveSession();
    });

    rowEl.querySelector('[data-action="r-minus"]')?.addEventListener('click', () => {
      set.reps = Math.max(0, (Number(set.reps) || 0) - 1);
      if (rInput) rInput.value = String(set.reps);
      evaluateSetBadges(set, entry, sIdx, state.sessions);
      syncSetRowDOM(rowEl, entry, set, sIdx);
      persistActiveSession();
    });

    rowEl.querySelector('[data-action="r-plus"]')?.addEventListener('click', () => {
      set.reps = (Number(set.reps) || 0) + 1;
      if (rInput) rInput.value = String(set.reps);
      evaluateSetBadges(set, entry, sIdx, state.sessions);
      syncSetRowDOM(rowEl, entry, set, sIdx);
      persistActiveSession();
    });

    rowEl.querySelector('[data-action="toggle-done"]')?.addEventListener('click', () => {
      if (wInput) {
        const pw = parseDecimal(wInput.value);
        if (pw !== null) set.weight = roundWeight(pw);
      }
      if (rInput) {
        const pr = parseReps(rInput.value);
        if (pr !== null) set.reps = pr;
      }
      const nextDone = !set.completed;
      if (nextDone && (Number(set.reps) || 0) <= 0) {
        toast('Enter reps first', 'danger');
        return;
      }
      set.completed = nextDone;
      evaluateSetBadges(set, entry, sIdx, state.sessions);
      syncSetRowDOM(rowEl, entry, set, sIdx);
      if (nextDone && state.meta?.autoStartTimer) {
        const ex = exercisesById.get(entry.exerciseId);
        timer?.start(ex?.restSeconds ?? 180, entry.exerciseName);
      }
      const allNowDone = entry.sets.length > 0 && entry.sets.every((s) => s.completed);
      if (nextDone && allNowDone) {
        entry.collapsed = true;
        persistActiveSession();
        render();
        return;
      }
      if (!nextDone) {
        entry.collapsed = false;
      }
      persistActiveSession();
    });

    rowEl.querySelector('[data-action="del-set"]')?.addEventListener('click', async () => {
      if (entry.sets.length <= 1) return;
      entry.sets.splice(sIdx, 1);
      await persistActiveSession();
      render();
    });
  });

  void closeModal;
}

export function openSetupEditorModal(ctx, exerciseId, exerciseName) {
  const { state, setupsByExerciseId, openModal, render, toast } = ctx;
  const existing = setupsByExerciseId.get(exerciseId) || {
    id: setupIdFor(exerciseId, 'default'),
    exerciseId,
    gymId: 'default',
    fields: [],
    note: '',
    photoDataUrl: null
  };

  let draftFields = (existing.fields || []).map((f) => ({ label: f.label, value: f.value }));
  let draftPhoto = existing.photoDataUrl || null;

  openModal(`
    <div class="modal-header">
      <h2>Setup · ${esc(exerciseName)}</h2>
      <button type="button" class="btn btn-xs btn-ghost" data-close>Close</button>
    </div>
    <div class="field">
      <label>Machine Adjustments</label>
      <div id="setup-kv-list"></div>
      <button type="button" class="btn btn-xs" id="btn-add-kv">+ Add Field (e.g. Seat, Back, Pin)</button>
    </div>
    <div class="field">
      <label for="setup-note-input">Form / Setup Note</label>
      <textarea id="setup-note-input" class="textarea" placeholder="Cue, handle attachment, foot position...">${esc(existing.note || '')}</textarea>
    </div>
    <div class="field">
      <label for="setup-photo-input">Machine Photo (auto-compressed)</label>
      <input type="file" id="setup-photo-input" accept="image/*" class="input" style="padding:8px;" />
      <div id="setup-photo-wrap"></div>
    </div>
    <div class="modal-actions">
      <button type="button" class="btn" data-close>Cancel</button>
      <button type="button" class="btn btn-primary" id="btn-save-setup">Save Setup</button>
    </div>
  `, (el, close) => {
    const kvList = el.querySelector('#setup-kv-list');
    const photoWrap = el.querySelector('#setup-photo-wrap');

    function drawFields() {
      if (draftFields.length === 0) {
        kvList.innerHTML = `<div class="dim" style="font-size:12px; margin-bottom:8px;">No fields yet.</div>`;
        return;
      }
      kvList.innerHTML = draftFields.map((f, i) => `
        <div class="kv-row">
          <input class="input" style="min-height:40px;" data-kv-label="${i}" placeholder="Label (Seat)" value="${esc(f.label)}" />
          <input class="input" style="min-height:40px;" data-kv-value="${i}" placeholder="Value (5)" value="${esc(f.value)}" />
          <button type="button" class="btn btn-xs btn-danger" data-kv-del="${i}" aria-label="Remove field">×</button>
        </div>
      `).join('');
      kvList.querySelectorAll('[data-kv-label]').forEach((inp) => {
        inp.addEventListener('input', () => {
          draftFields[Number(inp.dataset.kvLabel)].label = inp.value;
        });
      });
      kvList.querySelectorAll('[data-kv-value]').forEach((inp) => {
        inp.addEventListener('input', () => {
          draftFields[Number(inp.dataset.kvValue)].value = inp.value;
        });
      });
      kvList.querySelectorAll('[data-kv-del]').forEach((btn) => {
        btn.addEventListener('click', () => {
          draftFields.splice(Number(btn.dataset.kvDel), 1);
          drawFields();
        });
      });
    }

    function drawPhoto() {
      if (!draftPhoto) {
        photoWrap.innerHTML = '';
        return;
      }
      photoWrap.innerHTML = `
        <img src="${draftPhoto}" alt="Preview" class="photo-preview" />
        <button type="button" class="btn btn-xs btn-danger" id="btn-remove-photo" style="margin-top:6px;">Remove Photo</button>
      `;
      photoWrap.querySelector('#btn-remove-photo')?.addEventListener('click', () => {
        draftPhoto = null;
        drawPhoto();
      });
    }

    drawFields();
    drawPhoto();

    el.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
    el.querySelector('#btn-add-kv')?.addEventListener('click', () => {
      draftFields.push({ label: '', value: '' });
      drawFields();
    });

    el.querySelector('#setup-photo-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        draftPhoto = await compressMachinePhoto(file, 800, 0.75);
        drawPhoto();
        toast('Photo compressed & ready');
      } catch (err) {
        toast(err.message || 'Could not process photo', 'danger');
      }
    });

    el.querySelector('#btn-save-setup')?.addEventListener('click', async () => {
      const cleanFields = draftFields
        .map((f) => ({ label: f.label.trim(), value: f.value.trim() }))
        .filter((f) => f.label && f.value);
      const record = {
        id: setupIdFor(exerciseId, 'default'),
        exerciseId,
        gymId: 'default',
        fields: cleanFields,
        note: el.querySelector('#setup-note-input')?.value.trim() || '',
        photoDataUrl: draftPhoto,
        updatedAt: new Date().toISOString()
      };
      await putOne('setups', record);
      const idx = state.setups.findIndex((s) => s.id === record.id);
      if (idx >= 0) state.setups[idx] = record;
      else state.setups.push(record);
      close();
      render();
      toast('Setup saved', 'success');
    });
  });
}

function openExercisePickerModal(ctx, { mode, entryIndex = -1 }) {
  const { state, persistActiveSession, openModal, render, toast } = ctx;
  const session = state.activeSession;
  if (!session) return;

  const hasSplitDay = Boolean(session.splitId && session.splitDayId);
  const split = hasSplitDay ? state.splits.find((s) => s.id === session.splitId) : null;
  const day = split?.days?.find((d) => d.id === session.splitDayId) || null;
  const currentEntry = mode === 'swap' ? session.entries[entryIndex] : null;

  openModal(`
    <div class="modal-header">
      <h2>${mode === 'swap' ? `Swap ${esc(currentEntry?.exerciseName || '')}` : 'Add Exercise'}</h2>
      <button type="button" class="btn btn-xs btn-ghost" data-close>Close</button>
    </div>
    ${day ? `
      <div class="segmented" style="margin-bottom:10px;">
        <button type="button" class="seg-btn active" data-scope="today">Just for today</button>
        <button type="button" class="seg-btn" data-scope="split">Update ${esc(day.name)} split</button>
      </div>
    ` : ''}
    <div class="field">
      <input type="search" id="picker-search" class="input" placeholder="Search exercises or muscles..." />
    </div>
    <div id="picker-list"></div>
  `, (el, close) => {
    let scope = 'today';
    const listEl = el.querySelector('#picker-list');
    const searchEl = el.querySelector('#picker-search');

    el.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
    el.querySelectorAll('[data-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        scope = btn.dataset.scope;
        el.querySelectorAll('[data-scope]').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    function drawList(query = '') {
      const q = query.trim().toLowerCase();
      const filtered = state.exercises.filter((ex) => {
        if (ex.isArchived) return false;
        if (!q) return true;
        return ex.name.toLowerCase().includes(q) || ex.muscleGroup.toLowerCase().includes(q);
      });
      if (filtered.length === 0) {
        listEl.innerHTML = `<div class="empty-state" style="padding:14px;">No matching exercises.</div>`;
        return;
      }
      listEl.innerHTML = filtered.map((ex) => {
        const last = getLastPerformance(ex.id, state.sessions);
        const groups = last?.sets?.length ? groupSetsForDisplay(last.sets, ex.weightMode) : [];
        const lastHtml = groups.length
          ? groups.map((g) => `
              <div class="mono" style="text-align:right; font-size:12px; line-height:1.25;">
                <span style="font-weight:700; color:var(--text);">${esc(g.weightLabel)}</span>
                <span class="muted" style="margin-left:6px;">${esc(g.setsRepsLabel)}</span>
              </div>
            `).join('')
          : `<span class="mono muted" style="font-size:12px;">New</span>`;
        return `
          <button type="button" class="list-row-btn" data-pick-ex="${esc(ex.id)}">
            <div>
              <div style="font-weight:600; font-size:14px;">${esc(ex.name)}</div>
              <div class="muted" style="font-size:12px;">${esc(ex.muscleGroup)} · ${fmtRest(ex.restSeconds)} rest</div>
            </div>
            <div style="flex-shrink:0;">${lastHtml}</div>
          </button>
        `;
      }).join('');

      listEl.querySelectorAll('[data-pick-ex]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const ex = state.exercises.find((x) => x.id === btn.dataset.pickEx);
          if (!ex) return;

          if (mode === 'swap' && entryIndex >= 0) {
            const old = session.entries[entryIndex];
            const setCount = old?.sets?.length || 1;
            const nextEntry = buildEntryFromExercise(ex, setCount, state.sessions);

            if (Array.isArray(old?.slotOptions) && old.slotOptions.length === 2) {
              const updatedOpts = old.slotOptions.map((id) => (id === old.exerciseId ? ex.id : id));
              nextEntry.slotOptions = updatedOpts[0] === updatedOpts[1] ? null : updatedOpts;
            } else {
              nextEntry.slotOptions = null;
            }

            session.entries[entryIndex] = nextEntry;

            if (scope === 'split' && split && day && old) {
              const sIdx = day.exercises.findIndex(
                (item) => item.exerciseId === old.exerciseId || item.altExerciseId === old.exerciseId
              );
              if (sIdx >= 0) {
                const slot = day.exercises[sIdx];
                if (slot.exerciseId === old.exerciseId) {
                  slot.exerciseId = ex.id;
                } else {
                  slot.altExerciseId = ex.id;
                }
                if (slot.altExerciseId && slot.altExerciseId === slot.exerciseId) {
                  delete slot.altExerciseId;
                }
              } else {
                day.exercises.push({ exerciseId: ex.id, targetSets: setCount });
              }
              await putOne('splits', split);
            }
            toast(`Swapped to ${ex.name}${scope === 'split' && day ? ` (+ updated ${day.name})` : ''}`, 'success');
          } else {
            session.entries.push(buildEntryFromExercise(ex, 1, state.sessions));
            if (scope === 'split' && split && day) {
              day.exercises.push({ exerciseId: ex.id, targetSets: 1 });
              await putOne('splits', split);
            }
            toast(`Added ${ex.name}${scope === 'split' && day ? ` to ${day.name}` : ''}`, 'success');
          }

          await persistActiveSession();
          close();
          render();
        });
      });
    }

        searchEl?.addEventListener('input', () => drawList(searchEl.value));
    drawList();
  });
}

function openSessionNoteModal(ctx, eIdx) {
  const { state, persistActiveSession, openModal, render, toast } = ctx;
  const entry = state.activeSession?.entries?.[eIdx];
  if (!entry) return;

  openModal(`
    <div class="modal-header">
      <h2>Note · ${esc(entry.exerciseName)}</h2>
      <button type="button" class="btn btn-xs btn-ghost" data-close>Close</button>
    </div>
    <p class="muted" style="margin:0 0 10px; font-size:13px;">Saved with today's session and shown next time you do this exercise.</p>
    <div class="field">
      <textarea id="session-note-textarea" class="textarea" placeholder="e.g. felt easy, jump +5 kg next time / shoulder tight">${esc(entry.sessionNote || '')}</textarea>
    </div>
    <div class="modal-actions">
      ${entry.sessionNote ? `<button type="button" class="btn btn-danger" id="btn-clear-session-note" style="flex:0 0 auto;">Clear</button>` : ''}
      <button type="button" class="btn" data-close>Cancel</button>
      <button type="button" class="btn btn-primary" id="btn-save-session-note">Save Note</button>
    </div>
  `, (el, close) => {
    const textarea = el.querySelector('#session-note-textarea');
    el.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
    el.querySelector('#btn-clear-session-note')?.addEventListener('click', async () => {
      entry.sessionNote = '';
      await persistActiveSession();
      close();
      render();
      toast('Note cleared');
    });
    el.querySelector('#btn-save-session-note')?.addEventListener('click', async () => {
      entry.sessionNote = textarea?.value.trim() || '';
      await persistActiveSession();
      close();
      render();
      toast(entry.sessionNote ? 'Session note saved' : 'Note cleared', 'success');
    });
  });
}

function openExerciseHistoryPeekModal(ctx, exerciseId) {
  const { state, exercisesById, openModal } = ctx;
  const ex = exercisesById.get(exerciseId);
  if (!ex) return;

  const history = getExerciseHistory(ex.id, state.sessions, ex.weightMode);
  const prs = getExercisePRs(ex.id, state.sessions, ex.weightMode);
  const isBW = ex.weightMode === 'bw';
  let metric = 'topWeight';

  openModal(`
    <div class="modal-header">
      <h2>${esc(ex.name)}</h2>
      <button type="button" class="btn btn-xs btn-ghost" data-close>Close</button>
    </div>
    <div class="stats-grid">
      <div class="stat-box">
        <div class="stat-label">${isBW ? 'Mode' : (ex.weightMode === 'bw_minus' ? 'Least Assist' : 'Best Weight')}</div>
        <div class="stat-value">${prs.bestWeight !== null ? esc(isBW ? 'BW' : fmtWeight(prs.bestWeight, ex.weightMode)) : '—'}</div>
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
    <div class="card" style="background:var(--bg); margin-bottom:12px;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
        <span class="section-label" style="margin:0;" id="peek-chart-title">${isBW ? 'Top Reps Trend' : 'Top Weight Trend'}</span>
        ${!isBW && ex.weightMode !== 'bw_minus' ? `
          <div class="row-actions">
            <button type="button" class="btn btn-xs btn-primary" data-peek-metric="topWeight">Weight</button>
            <button type="button" class="btn btn-xs" data-peek-metric="topE1RM">e1RM</button>
          </div>
        ` : ''}
      </div>
      <div id="peek-chart-container"></div>
    </div>
    <div class="section-label">Recent Sessions (${Math.min(history.length, 10)})</div>
    <div>
      ${history.length === 0 ? `<div class="dim" style="font-size:13px;">No past sessions yet.</div>` : [...history].reverse().slice(0, 10).map((item) => `
        <div class="list-row">
          <div style="min-width:0;">
            <div style="font-weight:600; font-size:13px;">
              ${esc(formatDateShort(item.dateISO))}
              ${item.isBaseline ? `<span class="pill" style="margin-left:5px;">Baseline</span>` : ''}
            </div>
            <div class="muted" style="font-size:12px;">${esc(item.splitDayName)}</div>
            ${item.note ? `<div class="muted" style="font-size:12px; margin-top:3px; font-style:italic;">“${esc(item.note)}”</div>` : ''}
          </div>
          <div class="mono" style="text-align:right; font-size:12px; flex-shrink:0;">
            ${groupSetsForDisplay(item.sets, ex.weightMode).map((g) => `
              <div>
                <span style="font-weight:700; color:var(--text);">${esc(g.setsRepsLabel)}</span>
                <span class="muted" style="margin-left:5px;">${esc(g.weightLabel)}</span>
                ${g.hasPR ? ' <span class="pr-badge">PR</span>' : ''}
              </div>
            `).join('')}
          </div>
        </div>
      `).join('')}
    </div>
  `, (el, close) => {
    const chartBox = el.querySelector('#peek-chart-container');
    const titleEl = el.querySelector('#peek-chart-title');
    el.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));

    function drawChart() {
      if (titleEl) {
        titleEl.textContent = isBW ? 'Top Reps Trend' : (metric === 'topE1RM' ? 'Est. 1RM Trend' : 'Top Weight Trend');
      }
      chartBox.innerHTML = renderLineChart(history, {
        valueKey: metric,
        unit: isBW ? 'reps' : 'kg',
        emptyText: `No logs for ${ex.name}`
      });
      chartBox.querySelectorAll('.chart-dot').forEach((dot) => {
        dot.addEventListener('click', () => {
          const idx = Number(dot.dataset.chartIdx);
          const pt = history[idx];
          const readout = chartBox.querySelector('#chart-readout');
          if (!pt || !readout) return;
          readout.textContent = `${formatDateShort(pt.dateISO)}${pt.isBaseline ? ' (Baseline)' : ''}: ${fmtNum(pt[metric])} ${isBW ? 'reps' : 'kg'}`;
        });
      });
    }

    el.querySelectorAll('[data-peek-metric]').forEach((btn) => {
      btn.addEventListener('click', () => {
        metric = btn.dataset.peekMetric;
        el.querySelectorAll('[data-peek-metric]').forEach((b) => {
          b.classList.toggle('btn-primary', b === btn);
        });
        drawChart();
      });
    });

    drawChart();
  });
}
