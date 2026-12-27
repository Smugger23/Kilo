import { putOne, deleteOne } from '../db.js';
import { compressMachinePhoto } from '../image.js';
import {
  MUSCLE_GROUPS,
  WEIGHT_MODES,
  esc,
  fmtNum,
  fmtRest,
  fmtRestLabel,
  setupIdFor,
  uid,
  weightModeShort
} from '../utils.js';

export function renderSplitsView(root, ctx) {
  const { state, render } = ctx;

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Splits & Library</h1>
        <p class="page-subtitle">Manage your rotation, exercises & machine setups</p>
      </div>
    </div>

    <div class="segmented">
      <button type="button" class="seg-btn${state.splitsSubTab === 'splits' ? ' active' : ''}" data-subtab="splits">My Splits</button>
      <button type="button" class="seg-btn${state.splitsSubTab === 'library' ? ' active' : ''}" data-subtab="library">Exercises (${state.exercises.filter((e) => !e.isArchived).length})</button>
    </div>

    <div id="splits-sub-root"></div>
  `;

  root.querySelectorAll('[data-subtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.splitsSubTab = btn.dataset.subtab;
      render();
    });
  });

  const subRoot = root.querySelector('#splits-sub-root');
  if (state.splitsSubTab === 'library') {
    renderLibraryTab(subRoot, ctx);
  } else {
    renderMySplitsTab(subRoot, ctx);
  }
}

function renderMySplitsTab(container, ctx) {
  const { state, exercisesById, openModal, render, toast } = ctx;
  const selectedSplit = state.splits.find((s) => s.id === state.selectedSplitId) || state.splits.find((s) => s.isActive) || state.splits[0] || null;
  if (selectedSplit) state.selectedSplitId = selectedSplit.id;

  const splitChips = state.splits.map((sp) => `
    <button type="button" class="chip-btn${sp.id === selectedSplit?.id ? ' active' : ''}" data-select-split="${esc(sp.id)}">
      ${esc(sp.name)}${sp.isActive ? ' · Active' : ''}
    </button>
  `).join('');

  container.innerHTML = `
    <div class="pill-scroll" style="margin-bottom:12px;">
      ${splitChips}
      <button type="button" class="chip-btn" id="btn-new-split">+ New Split</button>
    </div>

    ${!selectedSplit ? `
      <div class="card empty-state">
        <strong>No splits yet</strong>
        Create a split to organize your training days.
      </div>
    ` : `
      <div class="card">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
          <div>
            <div style="font-size:18px; font-weight:700;">${esc(selectedSplit.name)}</div>
            <div class="muted" style="font-size:12px;">${selectedSplit.days.length} ${selectedSplit.days.length === 1 ? 'day' : 'days'} rotation</div>
          </div>
          <div class="row-actions">
            ${selectedSplit.isActive
              ? `<span class="pill pill-emerald">Active</span>`
              : `<button type="button" class="btn btn-xs btn-primary" id="btn-activate-split">Set Active</button>`
            }
            <button type="button" class="btn btn-xs" id="btn-rename-split">Rename</button>
            ${state.splits.length > 1 ? `<button type="button" class="btn btn-xs btn-danger" id="btn-delete-split">Delete</button>` : ''}
          </div>
        </div>
      </div>

      ${selectedSplit.days.map((day, dIdx) => `
        <section class="card" data-day-card="${esc(day.id)}">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px;">
            <div>
              <strong style="font-size:16px;">${esc(day.name)}</strong>
              <span class="dim" style="font-size:12px; margin-left:6px;">${day.exercises.length} ${day.exercises.length === 1 ? 'exercise' : 'exercises'}</span>
            </div>
            <div class="row-actions">
              ${dIdx > 0 ? `<button type="button" class="btn btn-xs btn-ghost" data-day-up="${dIdx}" aria-label="Move day up">↑</button>` : ''}
              ${dIdx < selectedSplit.days.length - 1 ? `<button type="button" class="btn btn-xs btn-ghost" data-day-down="${dIdx}" aria-label="Move day down">↓</button>` : ''}
              <button type="button" class="btn btn-xs" data-day-rename="${dIdx}">Rename</button>
              <button type="button" class="btn btn-xs btn-danger" data-day-del="${dIdx}">×</button>
            </div>
          </div>

          ${day.exercises.length === 0 ? `<div class="dim" style="font-size:13px; padding:6px 0;">No exercises in this day yet.</div>` : `
            ${day.exercises.map((item, exIdx) => {
              const ex = exercisesById.get(item.exerciseId);
              if (!ex) return '';
              const altEx = item.altExerciseId ? exercisesById.get(item.altExerciseId) : null;
              return `
                <div class="list-row" style="flex-direction:column; align-items:stretch; gap:6px;">
                  <div style="display:flex; align-items:center; justify-content:space-between; gap:10px;">
                    <div style="min-width:0; flex:1;">
                      <div style="font-weight:600; font-size:14px;">${esc(ex.name)}</div>
                      <div class="muted" style="font-size:12px;">${esc(ex.muscleGroup)} · ${fmtRest(ex.restSeconds)} rest</div>
                    </div>
                    <div class="row-actions">
                      <button type="button" class="btn btn-xs" data-sets-minus="${dIdx}:${exIdx}" aria-label="Decrease sets">−</button>
                      <span class="mono" style="font-size:13px; min-width:22px; text-align:center;">${Number(item.targetSets) || 1}s</span>
                      <button type="button" class="btn btn-xs" data-sets-plus="${dIdx}:${exIdx}" aria-label="Increase sets">+</button>
                      ${exIdx > 0 ? `<button type="button" class="btn btn-xs btn-ghost" data-ex-up="${dIdx}:${exIdx}" aria-label="Move up">↑</button>` : ''}
                      ${exIdx < day.exercises.length - 1 ? `<button type="button" class="btn btn-xs btn-ghost" data-ex-down="${dIdx}:${exIdx}" aria-label="Move down">↓</button>` : ''}
                      <button type="button" class="btn btn-xs btn-danger" data-ex-del="${dIdx}:${exIdx}" aria-label="Remove">×</button>
                    </div>
                  </div>
                  <div class="split-alt-row">
                    ${altEx && !altEx.isArchived ? `
                      <span class="pill pill-indigo" style="max-width:100%; overflow:hidden; text-overflow:ellipsis;">2-in-1: / ${esc(altEx.name)}</span>
                      <div class="row-actions">
                        <button type="button" class="btn btn-xs btn-ghost" data-set-alt="${dIdx}:${exIdx}">Change</button>
                        <button type="button" class="btn btn-xs btn-ghost" data-clear-alt="${dIdx}:${exIdx}" aria-label="Remove alternate">×</button>
                      </div>
                    ` : `
                      <button type="button" class="btn btn-xs btn-ghost" style="padding-left:0;" data-set-alt="${dIdx}:${exIdx}">+ Add 2-in-1 alt</button>
                    `}
                  </div>
                </div>
              `;
            }).join('')}
          `}

          <button type="button" class="btn btn-sm btn-block" style="margin-top:10px;" data-add-day-ex="${dIdx}">
            + Add Exercise to ${esc(day.name)}
          </button>
        </section>
      `).join('')}

      <button type="button" class="btn btn-primary btn-block" id="btn-add-day">+ Add Workout Day</button>
    `}
  `;

  container.querySelectorAll('[data-select-split]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedSplitId = btn.dataset.selectSplit;
      render();
    });
  });

  container.querySelector('#btn-new-split')?.addEventListener('click', () => {
    openModal(`
      <div class="modal-header">
        <h2>New Split</h2>
        <button type="button" class="btn btn-xs btn-ghost" data-close>Close</button>
      </div>
      <div class="field">
        <label for="new-split-name">Split Name</label>
        <input id="new-split-name" class="input" placeholder="e.g. Push / Pull / Legs" />
      </div>
      <div class="modal-actions">
        <button type="button" class="btn" data-close>Cancel</button>
        <button type="button" class="btn btn-primary" id="save-new-split">Create</button>
      </div>
    `, (el, close) => {
      el.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
      el.querySelector('#save-new-split')?.addEventListener('click', async () => {
        const name = el.querySelector('#new-split-name').value.trim();
        if (!name) return toast('Enter a split name', 'danger');
        const split = { id: uid('split'), name, isActive: state.splits.length === 0, days: [] };
        await putOne('splits', split);
        state.splits.push(split);
        state.selectedSplitId = split.id;
        close();
        render();
        toast(`Created "${name}"`, 'success');
      });
    });
  });

  if (!selectedSplit) return;

  container.querySelector('#btn-activate-split')?.addEventListener('click', async () => {
    for (const sp of state.splits) {
      sp.isActive = sp.id === selectedSplit.id;
      await putOne('splits', sp);
    }
    render();
    toast(`${selectedSplit.name} is now active`, 'success');
  });

  container.querySelector('#btn-rename-split')?.addEventListener('click', () => {
    openModal(`
      <div class="modal-header">
        <h2>Rename Split</h2>
        <button type="button" class="btn btn-xs btn-ghost" data-close>Close</button>
      </div>
      <div class="field">
        <label for="rename-split-input">Name</label>
        <input id="rename-split-input" class="input" value="${esc(selectedSplit.name)}" />
      </div>
      <div class="modal-actions">
        <button type="button" class="btn" data-close>Cancel</button>
        <button type="button" class="btn btn-primary" id="save-rename-split">Save</button>
      </div>
    `, (el, close) => {
      el.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
      el.querySelector('#save-rename-split')?.addEventListener('click', async () => {
        const name = el.querySelector('#rename-split-input').value.trim();
        if (!name) return;
        selectedSplit.name = name;
        await putOne('splits', selectedSplit);
        close();
        render();
      });
    });
  });

  container.querySelector('#btn-delete-split')?.addEventListener('click', () => {
    openModal(`
      <div class="modal-header">
        <h2>Delete ${esc(selectedSplit.name)}?</h2>
        <button type="button" class="btn btn-xs btn-ghost" data-close>Close</button>
      </div>
      <p class="muted" style="margin:0;">Your workout history and exercises are kept safe.</p>
      <div class="modal-actions">
        <button type="button" class="btn" data-close>Cancel</button>
        <button type="button" class="btn btn-danger" id="confirm-del-split">Delete</button>
      </div>
    `, (el, close) => {
      el.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
      el.querySelector('#confirm-del-split')?.addEventListener('click', async () => {
        await deleteOne('splits', selectedSplit.id);
        state.splits = state.splits.filter((s) => s.id !== selectedSplit.id);
        if (selectedSplit.isActive && state.splits.length > 0) {
          state.splits[0].isActive = true;
          await putOne('splits', state.splits[0]);
        }
        state.selectedSplitId = state.splits[0]?.id || null;
        close();
        render();
        toast('Split deleted');
      });
    });
  });

  container.querySelector('#btn-add-day')?.addEventListener('click', () => {
    openModal(`
      <div class="modal-header">
        <h2>Add Workout Day</h2>
        <button type="button" class="btn btn-xs btn-ghost" data-close>Close</button>
      </div>
      <div class="field">
        <label for="new-day-name">Day Name</label>
        <input id="new-day-name" class="input" placeholder="e.g. Push, Pull, Legs" />
      </div>
      <div class="modal-actions">
        <button type="button" class="btn" data-close>Cancel</button>
        <button type="button" class="btn btn-primary" id="save-new-day">Add Day</button>
      </div>
    `, (el, close) => {
      el.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
      el.querySelector('#save-new-day')?.addEventListener('click', async () => {
        const name = el.querySelector('#new-day-name').value.trim();
        if (!name) return toast('Enter a day name', 'danger');
        selectedSplit.days.push({ id: uid('day'), name, exercises: [] });
        await putOne('splits', selectedSplit);
        close();
        render();
      });
    });
  });

  container.querySelectorAll('[data-day-up]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const i = Number(btn.dataset.dayUp);
      if (i <= 0) return;
      [selectedSplit.days[i - 1], selectedSplit.days[i]] = [selectedSplit.days[i], selectedSplit.days[i - 1]];
      await putOne('splits', selectedSplit);
      render();
    });
  });

  container.querySelectorAll('[data-day-down]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const i = Number(btn.dataset.dayDown);
      if (i >= selectedSplit.days.length - 1) return;
      [selectedSplit.days[i + 1], selectedSplit.days[i]] = [selectedSplit.days[i], selectedSplit.days[i + 1]];
      await putOne('splits', selectedSplit);
      render();
    });
  });

  container.querySelectorAll('[data-day-rename]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dIdx = Number(btn.dataset.dayRename);
      const day = selectedSplit.days[dIdx];
      openModal(`
        <div class="modal-header">
          <h2>Rename Day</h2>
          <button type="button" class="btn btn-xs btn-ghost" data-close>Close</button>
        </div>
        <div class="field">
          <label for="rename-day-input">Day Name</label>
          <input id="rename-day-input" class="input" value="${esc(day.name)}" />
        </div>
        <div class="modal-actions">
          <button type="button" class="btn" data-close>Cancel</button>
          <button type="button" class="btn btn-primary" id="save-rename-day">Save</button>
        </div>
      `, (el, close) => {
        el.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
        el.querySelector('#save-rename-day')?.addEventListener('click', async () => {
          const name = el.querySelector('#rename-day-input').value.trim();
          if (!name) return;
          day.name = name;
          await putOne('splits', selectedSplit);
          close();
          render();
        });
      });
    });
  });

  container.querySelectorAll('[data-day-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const dIdx = Number(btn.dataset.dayDel);
      const day = selectedSplit.days[dIdx];
      selectedSplit.days.splice(dIdx, 1);
      await putOne('splits', selectedSplit);
      render();
      toast(`Deleted ${day.name}`);
    });
  });

  const parsePair = (str) => str.split(':').map(Number);

  container.querySelectorAll('[data-sets-minus]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const [dIdx, exIdx] = parsePair(btn.dataset.setsMinus);
      const item = selectedSplit.days[dIdx].exercises[exIdx];
      item.targetSets = Math.max(1, (Number(item.targetSets) || 1) - 1);
      await putOne('splits', selectedSplit);
      render();
    });
  });

  container.querySelectorAll('[data-sets-plus]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const [dIdx, exIdx] = parsePair(btn.dataset.setsPlus);
      const item = selectedSplit.days[dIdx].exercises[exIdx];
      item.targetSets = Math.min(12, (Number(item.targetSets) || 1) + 1);
      await putOne('splits', selectedSplit);
      render();
    });
  });

  container.querySelectorAll('[data-ex-up]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const [dIdx, exIdx] = parsePair(btn.dataset.exUp);
      const list = selectedSplit.days[dIdx].exercises;
      if (exIdx <= 0) return;
      [list[exIdx - 1], list[exIdx]] = [list[exIdx], list[exIdx - 1]];
      await putOne('splits', selectedSplit);
      render();
    });
  });

  container.querySelectorAll('[data-ex-down]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const [dIdx, exIdx] = parsePair(btn.dataset.exDown);
      const list = selectedSplit.days[dIdx].exercises;
      if (exIdx >= list.length - 1) return;
      [list[exIdx + 1], list[exIdx]] = [list[exIdx], list[exIdx + 1]];
      await putOne('splits', selectedSplit);
      render();
    });
  });

  container.querySelectorAll('[data-ex-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const [dIdx, exIdx] = parsePair(btn.dataset.exDel);
      selectedSplit.days[dIdx].exercises.splice(exIdx, 1);
      await putOne('splits', selectedSplit);
      render();
    });
  });

  container.querySelectorAll('[data-clear-alt]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const [dIdx, exIdx] = parsePair(btn.dataset.clearAlt);
      const item = selectedSplit.days[dIdx]?.exercises?.[exIdx];
      if (!item) return;
      delete item.altExerciseId;
      await putOne('splits', selectedSplit);
      render();
      toast('Removed 2-in-1 alternate');
    });
  });

  container.querySelectorAll('[data-set-alt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [dIdx, exIdx] = parsePair(btn.dataset.setAlt);
      const item = selectedSplit.days[dIdx]?.exercises?.[exIdx];
      const primaryEx = item ? exercisesById.get(item.exerciseId) : null;
      if (!item || !primaryEx) return;
      openModal(`
        <div class="modal-header">
          <h2>2-in-1 Alt for ${esc(primaryEx.name)}</h2>
          <button type="button" class="btn btn-xs btn-ghost" data-close>Close</button>
        </div>
        <p class="muted" style="margin:0 0 10px; font-size:13px;">Pick 1 alternate exercise. When starting this day, Kilo picks whichever of the two you did most recently.</p>
        <div class="field">
          <input type="search" id="alt-ex-search" class="input" placeholder="Search exercises..." />
        </div>
        <div id="alt-ex-list"></div>
      `, (el, close) => {
        const listEl = el.querySelector('#alt-ex-list');
        const searchEl = el.querySelector('#alt-ex-search');
        el.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));

        function draw(q = '') {
          const term = q.trim().toLowerCase();
          const items = state.exercises.filter((ex) => {
            if (ex.isArchived || ex.id === item.exerciseId) return false;
            if (!term) return true;
            return ex.name.toLowerCase().includes(term) || ex.muscleGroup.toLowerCase().includes(term);
          });
          if (items.length === 0) {
            listEl.innerHTML = `<div class="empty-state" style="padding:14px;">No matching exercises.</div>`;
            return;
          }
          listEl.innerHTML = items.map((ex) => `
            <button type="button" class="list-row-btn" data-pick-alt="${esc(ex.id)}">
              <div>
                <div style="font-weight:600; font-size:14px;">${esc(ex.name)}</div>
                <div class="muted" style="font-size:12px;">${esc(ex.muscleGroup)} · ${fmtRest(ex.restSeconds)} rest</div>
              </div>
              <span class="pill${item.altExerciseId === ex.id ? ' pill-indigo' : ''}">${item.altExerciseId === ex.id ? 'Current' : 'Pick'}</span>
            </button>
          `).join('');
          listEl.querySelectorAll('[data-pick-alt]').forEach((b) => {
            b.addEventListener('click', async () => {
              item.altExerciseId = b.dataset.pickAlt;
              await putOne('splits', selectedSplit);
              const altName = exercisesById.get(item.altExerciseId)?.name || 'exercise';
              close();
              render();
              toast(`2-in-1 set: ${primaryEx.name} / ${altName}`, 'success');
            });
          });
        }

        searchEl?.addEventListener('input', () => draw(searchEl.value));
        draw();
      });
    });
  });

  container.querySelectorAll('[data-add-day-ex]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dIdx = Number(btn.dataset.addDayEx);
      const day = selectedSplit.days[dIdx];
      openModal(`
        <div class="modal-header">
          <h2>Add to ${esc(day.name)}</h2>
          <button type="button" class="btn btn-xs btn-ghost" data-close>Close</button>
        </div>
        <div class="field">
          <input type="search" id="day-ex-search" class="input" placeholder="Search exercises..." />
        </div>
        <div id="day-ex-list"></div>
      `, (el, close) => {
        const listEl = el.querySelector('#day-ex-list');
        const searchEl = el.querySelector('#day-ex-search');
        el.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));

        function draw(q = '') {
          const term = q.trim().toLowerCase();
          const items = state.exercises.filter((ex) => !ex.isArchived && (!term || ex.name.toLowerCase().includes(term) || ex.muscleGroup.toLowerCase().includes(term)));
          listEl.innerHTML = items.map((ex) => `
            <button type="button" class="list-row-btn" data-add-id="${esc(ex.id)}">
              <div>
                <div style="font-weight:600; font-size:14px;">${esc(ex.name)}</div>
                <div class="muted" style="font-size:12px;">${esc(ex.muscleGroup)} · ${fmtRest(ex.restSeconds)} rest</div>
              </div>
              <span class="pill">Add</span>
            </button>
          `).join('');
          listEl.querySelectorAll('[data-add-id]').forEach((b) => {
            b.addEventListener('click', async () => {
              day.exercises.push({ exerciseId: b.dataset.addId, targetSets: 1 });
              await putOne('splits', selectedSplit);
              close();
              render();
              toast('Added to day', 'success');
            });
          });
        }

        searchEl?.addEventListener('input', () => draw(searchEl.value));
        draw();
      });
    });
  });
}

function renderLibraryTab(container, ctx) {
  const { state, setupsByExerciseId, render } = ctx;
  const muscles = ['All', ...MUSCLE_GROUPS];
  function renderLibraryListHtml() {
    const term = state.libSearch.trim().toLowerCase();
    const filtered = state.exercises.filter((ex) => {
      if (ex.isArchived) return false;
      if (state.libMuscle !== 'All' && ex.muscleGroup !== state.libMuscle) return false;
      if (term && !ex.name.toLowerCase().includes(term) && !ex.muscleGroup.toLowerCase().includes(term)) return false;
      return true;
    });
    if (filtered.length === 0) {
      return `<div class="empty-state" style="padding:16px;">No exercises found.</div>`;
    }
    return filtered.map((ex) => {
      const setup = setupsByExerciseId.get(ex.id);
      const setupCount = setup?.fields?.length || 0;
      return `
        <button type="button" class="list-row-btn" data-edit-ex="${esc(ex.id)}">
          <div style="min-width:0;">
            <div style="font-weight:600; font-size:14px;">${esc(ex.name)}</div>
            <div class="muted" style="font-size:12px;">
              ${esc(ex.muscleGroup)} · ${esc(weightModeShort(ex.weightMode))} · ${fmtRestLabel(ex.restPreset, ex.restSeconds)}${setupCount ? ` · ${setupCount} setup` : ''}
            </div>
          </div>
          <span class="dim" style="font-size:18px;">›</span>
        </button>
      `;
    }).join('');
  }

  function bindListRows(listCard) {
    listCard.querySelectorAll('[data-edit-ex]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ex = state.exercises.find((x) => x.id === btn.dataset.editEx);
        if (ex) openExerciseEditorModal(ctx, ex);
      });
    });
  }

  container.innerHTML = `
    <div style="display:flex; gap:8px; margin-bottom:10px;">
      <input type="search" id="lib-search" class="input" placeholder="Search exercises..." value="${esc(state.libSearch)}" />
      <button type="button" class="btn btn-primary" id="btn-new-exercise" style="flex-shrink:0;">+ New</button>
    </div>

    <div class="pill-scroll" style="margin-bottom:12px;">
      ${muscles.map((m) => `
        <button type="button" class="chip-btn${state.libMuscle === m ? ' active' : ''}" data-muscle="${esc(m)}">${esc(m)}</button>
      `).join('')}
    </div>

    <div class="card" id="lib-list-card">
      ${renderLibraryListHtml()}
    </div>
  `;

  const listCard = container.querySelector('#lib-list-card');
  bindListRows(listCard);

  const searchInput = container.querySelector('#lib-search');
  searchInput?.addEventListener('input', () => {
    state.libSearch = searchInput.value;
    listCard.innerHTML = renderLibraryListHtml();
    bindListRows(listCard);
  });

  container.querySelectorAll('[data-muscle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.libMuscle = btn.dataset.muscle;
      container.querySelectorAll('[data-muscle]').forEach((b) => b.classList.toggle('active', b === btn));
      listCard.innerHTML = renderLibraryListHtml();
      bindListRows(listCard);
    });
  });

  container.querySelector('#btn-new-exercise')?.addEventListener('click', () => {
    openExerciseEditorModal(ctx, null);
  });
}

function openExerciseEditorModal(ctx, existingEx) {
  const { state, setupsByExerciseId, openModal, render, toast } = ctx;
  const isNew = !existingEx;
  const ex = existingEx || {
    id: uid('ex'),
    name: '',
    muscleGroup: 'Chest',
    weightMode: 'weighted',
    weightStep: 2.5,
    restPreset: 'normal',
    restSeconds: 180,
    isArchived: false
  };
  const existingSetup = (!isNew && setupsByExerciseId.get(ex.id)) || {
    id: setupIdFor(ex.id, 'default'),
    exerciseId: ex.id,
    gymId: 'default',
    fields: [],
    note: '',
    photoDataUrl: null
  };

  let draftFields = (existingSetup.fields || []).map((f) => ({ label: f.label, value: f.value }));
  let draftPhoto = existingSetup.photoDataUrl || null;
  let draftPreset = ex.restPreset || 'normal';

  openModal(`
    <div class="modal-header">
      <h2>${isNew ? 'New Exercise' : 'Edit Exercise'}</h2>
      <button type="button" class="btn btn-xs btn-ghost" data-close>Close</button>
    </div>

    <div class="field">
      <label for="ex-name">Exercise Name</label>
      <input id="ex-name" class="input" value="${esc(ex.name)}" placeholder="e.g. Incline Press" />
    </div>

    <div class="form-grid-2">
      <div class="field">
        <label for="ex-muscle">Muscle Group</label>
        <select id="ex-muscle" class="select">
          ${MUSCLE_GROUPS.map((m) => `<option value="${esc(m)}"${ex.muscleGroup === m ? ' selected' : ''}>${esc(m)}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label for="ex-mode">Weight Mode</label>
        <select id="ex-mode" class="select">
          ${WEIGHT_MODES.map((wm) => `<option value="${wm.value}"${ex.weightMode === wm.value ? ' selected' : ''}>${esc(wm.label)}</option>`).join('')}
        </select>
      </div>
    </div>

    <div class="field">
      <label for="ex-step">Stepper Increment (kg)</label>
      <select id="ex-step" class="select">
        ${[0.5, 1.25, 2.5, 5].map((s) => `<option value="${s}"${Number(ex.weightStep) === s ? ' selected' : ''}>±${fmtNum(s)} kg</option>`).join('')}
      </select>
    </div>

    <div class="field">
      <label>Rest Timer Preset</label>
      <div class="segmented" style="margin-bottom:8px;">
        <button type="button" class="seg-btn${draftPreset === 'heavy' ? ' active' : ''}" data-preset="heavy">Heavy 5:00</button>
        <button type="button" class="seg-btn${draftPreset === 'normal' ? ' active' : ''}" data-preset="normal">Normal 3:00</button>
        <button type="button" class="seg-btn${draftPreset === 'custom' ? ' active' : ''}" data-preset="custom">Custom</button>
      </div>
      <div id="custom-rest-wrap" class="${draftPreset === 'custom' ? '' : 'hidden'}">
        <input id="ex-rest-secs" type="number" min="10" max="900" class="input mono" value="${esc(ex.restSeconds ?? 180)}" placeholder="Seconds (e.g. 240)" />
        <div class="dim" style="font-size:11px; margin-top:4px;">Seconds (e.g. 120 = 2:00, 240 = 4:00)</div>
      </div>
    </div>

    <div class="field">
      <label>Machine Adjustments</label>
      <div id="ex-kv-list"></div>
      <button type="button" class="btn btn-xs" id="btn-ex-add-kv">+ Add Field</button>
    </div>

    <div class="field">
      <label for="ex-setup-note">Form / Setup Note</label>
      <textarea id="ex-setup-note" class="textarea" placeholder="Seat cues, handle used, etc.">${esc(existingSetup.note || '')}</textarea>
    </div>

    <div class="field">
      <label for="ex-setup-photo">Machine Photo</label>
      <input type="file" id="ex-setup-photo" accept="image/*" class="input" style="padding:8px;" />
      <div id="ex-photo-wrap"></div>
    </div>

    <div class="modal-actions">
      ${!isNew ? `<button type="button" class="btn btn-danger" id="btn-del-ex" style="flex:0 0 auto;">Delete</button>` : ''}
      <button type="button" class="btn" data-close>Cancel</button>
      <button type="button" class="btn btn-primary" id="btn-save-ex">Save</button>
    </div>
  `, (el, close) => {
    const kvList = el.querySelector('#ex-kv-list');
    const photoWrap = el.querySelector('#ex-photo-wrap');
    const customWrap = el.querySelector('#custom-rest-wrap');

    el.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
    el.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draftPreset = btn.dataset.preset;
        el.querySelectorAll('[data-preset]').forEach((b) => b.classList.toggle('active', b === btn));
        customWrap.classList.toggle('hidden', draftPreset !== 'custom');
      });
    });

    function drawFields() {
      if (draftFields.length === 0) {
        kvList.innerHTML = `<div class="dim" style="font-size:12px; margin-bottom:8px;">No machine settings saved.</div>`;
        return;
      }
      kvList.innerHTML = draftFields.map((f, i) => `
        <div class="kv-row">
          <input class="input" style="min-height:40px;" data-kvl="${i}" placeholder="Seat" value="${esc(f.label)}" />
          <input class="input" style="min-height:40px;" data-kvv="${i}" placeholder="5" value="${esc(f.value)}" />
          <button type="button" class="btn btn-xs btn-danger" data-kvd="${i}">×</button>
        </div>
      `).join('');
      kvList.querySelectorAll('[data-kvl]').forEach((inp) => inp.addEventListener('input', () => { draftFields[Number(inp.dataset.kvl)].label = inp.value; }));
      kvList.querySelectorAll('[data-kvv]').forEach((inp) => inp.addEventListener('input', () => { draftFields[Number(inp.dataset.kvv)].value = inp.value; }));
      kvList.querySelectorAll('[data-kvd]').forEach((btn) => btn.addEventListener('click', () => { draftFields.splice(Number(btn.dataset.kvd), 1); drawFields(); }));
    }

    function drawPhoto() {
      if (!draftPhoto) {
        photoWrap.innerHTML = '';
        return;
      }
      photoWrap.innerHTML = `
        <img src="${draftPhoto}" alt="Machine setup" class="photo-preview" />
        <button type="button" class="btn btn-xs btn-danger" id="btn-ex-rm-photo" style="margin-top:6px;">Remove Photo</button>
      `;
      photoWrap.querySelector('#btn-ex-rm-photo')?.addEventListener('click', () => {
        draftPhoto = null;
        drawPhoto();
      });
    }

    drawFields();
    drawPhoto();

    el.querySelector('#btn-ex-add-kv')?.addEventListener('click', () => {
      draftFields.push({ label: '', value: '' });
      drawFields();
    });

    el.querySelector('#ex-setup-photo')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        draftPhoto = await compressMachinePhoto(file, 800, 0.75);
        drawPhoto();
        toast('Photo compressed');
      } catch (err) {
        toast(err.message || 'Invalid image', 'danger');
      }
    });

    el.querySelector('#btn-del-ex')?.addEventListener('click', async () => {
      ex.isArchived = true;
      await putOne('exercises', ex);
      for (const sp of state.splits) {
        let changed = false;
        for (const day of sp.days) {
          const before = day.exercises.length;
          day.exercises = day.exercises.filter((item) => item.exerciseId !== ex.id);
          if (day.exercises.length !== before) changed = true;
          for (const item of day.exercises) {
            if (item.altExerciseId === ex.id) {
              delete item.altExerciseId;
              changed = true;
            }
          }
        }
        if (changed) await putOne('splits', sp);
      }
      close();
      render();
      toast(`Removed ${ex.name}`);
    });

    el.querySelector('#btn-save-ex')?.addEventListener('click', async () => {
      const name = el.querySelector('#ex-name').value.trim();
      if (!name) return toast('Enter an exercise name', 'danger');
      const restSeconds = draftPreset === 'heavy'
        ? 300
        : draftPreset === 'normal'
          ? 180
          : Math.max(10, Math.min(900, parseInt(el.querySelector('#ex-rest-secs').value, 10) || 180));

      const updatedEx = {
        ...ex,
        name,
        muscleGroup: el.querySelector('#ex-muscle').value,
        weightMode: el.querySelector('#ex-mode').value,
        weightStep: Number(el.querySelector('#ex-step').value) || 2.5,
        restPreset: draftPreset,
        restSeconds,
        isArchived: false
      };
      await putOne('exercises', updatedEx);
      if (isNew) state.exercises.push(updatedEx);
      else {
        const idx = state.exercises.findIndex((x) => x.id === updatedEx.id);
        if (idx >= 0) state.exercises[idx] = updatedEx;
      }
      state.exercises.sort((a, b) => a.name.localeCompare(b.name));

      const cleanFields = draftFields
        .map((f) => ({ label: f.label.trim(), value: f.value.trim() }))
        .filter((f) => f.label && f.value);
      const note = el.querySelector('#ex-setup-note').value.trim();
      if (cleanFields.length > 0 || note || draftPhoto || !isNew) {
        const setupRecord = {
          id: setupIdFor(updatedEx.id, 'default'),
          exerciseId: updatedEx.id,
          gymId: 'default',
          fields: cleanFields,
          note,
          photoDataUrl: draftPhoto,
          updatedAt: new Date().toISOString()
        };
        await putOne('setups', setupRecord);
        const sIdx = state.setups.findIndex((s) => s.id === setupRecord.id);
        if (sIdx >= 0) state.setups[sIdx] = setupRecord;
        else state.setups.push(setupRecord);
      }

      close();
      render();
      toast(`Saved ${name}`, 'success');
    });
  });
}
