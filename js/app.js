import { getAll, putOne, deleteOne, requestPersistentStorage } from './db.js';
import { seedIfEmpty, DEFAULT_META } from './seed.js';
import { initTimer } from './timer.js';
import { daysSince } from './utils.js';
import { renderWorkoutView } from './views/workout.js';
import { renderSplitsView } from './views/splits.js';
import { renderProgressView } from './views/progress.js';
import { renderSettingsView } from './views/settings.js';

const state = {
  tab: 'workout',
  exercises: [],
  setups: [],
  splits: [],
  sessions: [],
  activeSession: null,
  meta: { ...DEFAULT_META },
  // Transient UI state preserved across re-renders
  splitsSubTab: 'splits',
  selectedSplitId: null,
  progressSubTab: 'exercises',
  selectedExerciseId: null,
  chartMetric: 'topWeight',
  calYear: new Date().getFullYear(),
  calMonth: new Date().getMonth(),
  selectedDateISO: null,
  volumeWeekOffset: 0,
  libSearch: '',
  libMuscle: 'All'
};

let timerController = null;
let modalDialog = null;
let modalContent = null;

export function getState() {
  return state;
}

export function getExercisesById() {
  const map = new Map();
  for (const ex of state.exercises) map.set(ex.id, ex);
  return map;
}

export function getSetupsByExerciseId(gymId = 'default') {
  const map = new Map();
  for (const st of state.setups) {
    if ((st.gymId || 'default') === gymId) {
      map.set(st.exerciseId, st);
    }
  }
  return map;
}

export function getActiveSplit() {
  return state.splits.find((s) => s.isActive) || state.splits[0] || null;
}

export function isBackupOverdue() {
  const hasRealSession = state.sessions.some((s) => !s.isBaseline);
  if (!hasRealSession) return false;
  const threshold = Number(state.meta?.backupReminderDays ?? 14);
  if (!state.meta?.lastBackupAt) return true;
  const age = daysSince(state.meta.lastBackupAt);
  return age !== null && age >= threshold;
}

export function updateNavBadges() {
  const dot = document.getElementById('settings-badge');
  if (!dot) return;
  dot.classList.toggle('hidden', !isBackupOverdue());
}

export async function reloadFromDB() {
  const [exercises, setups, splits, sessions, activeList, metaList] = await Promise.all([
    getAll('exercises'),
    getAll('setups'),
    getAll('splits'),
    getAll('sessions'),
    getAll('activeSession'),
    getAll('meta')
  ]);

  state.exercises = exercises.sort((a, b) => a.name.localeCompare(b.name));
  state.setups = setups;
  state.splits = splits;
  state.sessions = sessions;
  state.activeSession = activeList.find((x) => x.id === 'current') || null;
  state.meta = { ...DEFAULT_META, ...(metaList.find((x) => x.id === 'settings') || {}) };

  if (!state.selectedSplitId) {
    state.selectedSplitId = getActiveSplit()?.id || null;
  }
  if (!state.selectedExerciseId && state.exercises.length > 0) {
    const activeSplit = getActiveSplit();
    const firstInSplit = activeSplit?.days?.[0]?.exercises?.[0]?.exerciseId;
    state.selectedExerciseId = firstInSplit || state.exercises[0].id;
  }

  timerController?.restore(state.activeSession?.timer || null);
  updateNavBadges();
}

export async function persistActiveSession() {
  if (!state.activeSession) {
    await deleteOne('activeSession', 'current');
    return;
  }
  state.activeSession.id = 'current';
  state.activeSession.timer = timerController?.getCurrent() || null;
  await putOne('activeSession', state.activeSession);
}

export async function saveMeta(patch) {
  state.meta = { ...state.meta, ...patch, id: 'settings' };
  await putOne('meta', state.meta);
  updateNavBadges();
}

export function getTimer() {
  return timerController;
}

export function toast(message, variant = 'default') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast${variant !== 'default' ? ` ${variant}` : ''}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 2400);
}

export function openModal(html, onBind) {
  if (!modalDialog || !modalContent) return;
  modalContent.innerHTML = html;
  if (typeof onBind === 'function') {
    onBind(modalContent, closeModal);
  }
  if (!modalDialog.open) {
    modalDialog.showModal();
  }
  modalContent.scrollTop = 0;
}

export function closeModal() {
  if (modalDialog?.open) {
    modalDialog.close();
  }
  if (modalContent) {
    modalContent.innerHTML = '';
  }
}

export function switchTab(tabName) {
  state.tab = tabName;
  document.querySelectorAll('#bottom-nav .nav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  render();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

export function render() {
  const root = document.getElementById('app-view');
  if (!root) return;

  const ctx = {
    state,
    exercisesById: getExercisesById(),
    setupsByExerciseId: getSetupsByExerciseId('default'),
    activeSplit: getActiveSplit(),
    timer: timerController,
    render,
    switchTab,
    persistActiveSession,
    saveMeta,
    reloadFromDB,
    openModal,
    closeModal,
    toast,
    isBackupOverdue
  };

  if (state.tab === 'workout') renderWorkoutView(root, ctx);
  else if (state.tab === 'splits') renderSplitsView(root, ctx);
  else if (state.tab === 'progress') renderProgressView(root, ctx);
  else if (state.tab === 'settings') renderSettingsView(root, ctx);

  updateNavBadges();
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Service worker registration optional on non-HTTPS dev origins
    });
  });
}

async function boot() {
  modalDialog = document.getElementById('modal-dialog');
  modalContent = document.getElementById('modal-content');

  // Light-dismiss bottom sheet modal when clicking backdrop
  modalDialog?.addEventListener('click', (event) => {
    if (event.target === modalDialog) {
      closeModal();
    }
  });

  document.querySelectorAll('#bottom-nav .nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  timerController = initTimer({
    getMeta: () => state.meta,
    onPersist: async (timerObj) => {
      if (state.activeSession) {
        state.activeSession.timer = timerObj;
        await putOne('activeSession', { ...state.activeSession, id: 'current' });
      }
    },
    onComplete: (exerciseName) => {
      toast(exerciseName ? `Rest done · ${exerciseName}` : 'Rest timer done', 'success');
    }
  });

  await seedIfEmpty();
  await reloadFromDB();
  requestPersistentStorage();
  registerServiceWorker();
  render();
}

boot().catch((err) => {
  console.error('Failed to boot Kilo:', err);
  const root = document.getElementById('app-view');
  if (root) {
    root.innerHTML = `<div class="card card-warning"><strong>Startup error</strong><p class="muted">${String(err?.message || err)}</p></div>`;
  }
});
