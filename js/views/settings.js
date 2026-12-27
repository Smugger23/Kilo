import {
  clearAllStores,
  estimateStorageBytes,
  exportAllData,
  importAllData,
  validateBackupPayload
} from '../db.js';
import { seedIfEmpty } from '../seed.js';
import { daysSince, esc, formatBytes, formatDateLong, toDateISO } from '../utils.js';

export function renderSettingsView(root, ctx) {
  const { state, saveMeta, reloadFromDB, openModal, render, toast, isBackupOverdue, timer } = ctx;
  const overdue = isBackupOverdue();
  const lastBackupDays = daysSince(state.meta?.lastBackupAt);
  const realSessionsCount = state.sessions.filter((s) => !s.isBaseline).length;

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Settings</h1>
        <p class="page-subtitle">Timer preferences, local backups & storage</p>
      </div>
    </div>

    ${overdue ? `
      <section class="card card-warning">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px;">
          <div>
            <strong style="color:var(--warning); font-size:14px;">Backup reminder</strong>
            <div style="font-size:12px; color:#FDE68A;">
              ${state.meta?.lastBackupAt
                ? `Last backup was ${lastBackupDays} days ago.`
                : `You have ${realSessionsCount} saved ${realSessionsCount === 1 ? 'workout' : 'workouts'} with no backup yet.`
              }
            </div>
          </div>
          <button type="button" class="btn btn-sm" id="btn-banner-export" style="border-color:rgba(251,191,36,0.45);">Backup</button>
        </div>
      </section>
    ` : ''}

    <section class="card">
      <div class="section-label">Rest Timer</div>
      <div class="toggle-row">
        <div class="toggle-info">
          <strong>Auto-start rest timer</strong>
          <span>Starts the exercise's rest timer when you tick a set</span>
        </div>
        <label class="switch">
          <input type="checkbox" id="toggle-autostart"${state.meta.autoStartTimer ? ' checked' : ''} />
          <span class="switch-track"></span>
        </label>
      </div>
      <div class="toggle-row">
        <div class="toggle-info">
          <strong>Sound chime</strong>
          <span>Short soft beep when rest finishes</span>
        </div>
        <label class="switch">
          <input type="checkbox" id="toggle-sound"${state.meta.timerSound ? ' checked' : ''} />
          <span class="switch-track"></span>
        </label>
      </div>
      <div class="toggle-row">
        <div class="toggle-info">
          <strong>Vibration</strong>
          <span>Buzzes on Android when rest finishes</span>
        </div>
        <label class="switch">
          <input type="checkbox" id="toggle-vibrate"${state.meta.timerVibrate ? ' checked' : ''} />
          <span class="switch-track"></span>
        </label>
      </div>
    </section>

    <section class="card">
      <div class="section-label">Local Backup & Storage</div>
      <div class="list-row">
        <div>
          <div style="font-weight:600; font-size:14px;">Local data size</div>
          <div class="muted" style="font-size:12px;">Stored offline in IndexedDB on this device</div>
        </div>
        <span class="mono" id="storage-size-readout" style="font-size:13px;">Calculating…</span>
      </div>
      <div class="list-row">
        <div>
          <div style="font-weight:600; font-size:14px;">Last backup</div>
          <div class="muted" style="font-size:12px;">
            ${state.meta.lastBackupAt ? `${esc(formatDateLong(toDateISO(state.meta.lastBackupAt)))} (${lastBackupDays}d ago)` : 'Never backed up'}
          </div>
        </div>
        <span class="pill${overdue ? ' pill-amber' : ''}">${overdue ? 'Due' : 'OK'}</span>
      </div>
      <div class="stack-sm" style="margin-top:12px;">
        <button type="button" class="btn btn-primary btn-block" id="btn-export-json">Export Backup (.json)</button>
        <label class="btn btn-block" for="import-json-input" style="cursor:pointer;">Import Backup (.json)</label>
        <input type="file" id="import-json-input" accept=".json,application/json" class="hidden" />
      </div>
    </section>

    <section class="card">
      <div class="section-label">About Kilo</div>
      <div class="list-row">
        <span class="muted">Version</span>
        <span class="mono">v1.0.0</span>
      </div>
      <div class="list-row">
        <span class="muted">Exercises / Sessions</span>
        <span class="mono">${state.exercises.filter((e) => !e.isArchived).length} / ${realSessionsCount}</span>
      </div>
      <div class="list-row">
        <span class="muted">Units</span>
        <span class="mono">kg</span>
      </div>
    </section>

    <section class="card" style="border-color:rgba(248,113,113,0.3);">
      <div class="section-label" style="color:var(--danger);">Danger Zone</div>
      <button type="button" class="btn btn-danger btn-block" id="btn-reset-data">Reset to Starter Data</button>
    </section>
  `;

  // Populate live storage estimate
  estimateStorageBytes().then(({ dataBytes }) => {
    const el = root.querySelector('#storage-size-readout');
    if (el) el.textContent = formatBytes(dataBytes);
  });

  root.querySelector('#toggle-autostart')?.addEventListener('change', async (e) => {
    await saveMeta({ autoStartTimer: e.target.checked });
    toast(`Auto-start ${e.target.checked ? 'on' : 'off'}`);
  });

  root.querySelector('#toggle-sound')?.addEventListener('change', async (e) => {
    await saveMeta({ timerSound: e.target.checked });
  });

  root.querySelector('#toggle-vibrate')?.addEventListener('change', async (e) => {
    await saveMeta({ timerVibrate: e.target.checked });
  });

  async function doExport() {
    const payload = await exportAllData();
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kilo-backup-${toDateISO(new Date())}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    await saveMeta({ lastBackupAt: new Date().toISOString() });
    render();
    toast('Backup exported', 'success');
  }

  root.querySelector('#btn-export-json')?.addEventListener('click', doExport);
  root.querySelector('#btn-banner-export')?.addEventListener('click', doExport);

  root.querySelector('#import-json-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const summary = validateBackupPayload(parsed);

      openModal(`
        <div class="modal-header">
          <h2>Restore Backup?</h2>
          <button type="button" class="btn btn-xs btn-ghost" data-close>Close</button>
        </div>
        <p class="muted" style="margin:0 0 12px;">This will replace all data on this phone with the backup file below.</p>
        <div class="card" style="background:var(--bg); margin-bottom:0;">
          <div class="list-row"><span class="muted">Exercises</span><span class="mono">${summary.exercisesCount}</span></div>
          <div class="list-row"><span class="muted">Splits</span><span class="mono">${summary.splitsCount}</span></div>
          <div class="list-row"><span class="muted">Machine Setups</span><span class="mono">${summary.setupsCount}</span></div>
          <div class="list-row"><span class="muted">Workouts (incl. baseline)</span><span class="mono">${summary.sessionsCount} (${summary.realSessionsCount} logged)</span></div>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn" data-close>Cancel</button>
          <button type="button" class="btn btn-primary" id="confirm-import">Restore</button>
        </div>
      `, (el, close) => {
        el.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
        el.querySelector('#confirm-import')?.addEventListener('click', async () => {
          await importAllData(parsed);
          await reloadFromDB();
          close();
          render();
          toast('Backup restored', 'success');
        });
      });
    } catch (err) {
      toast(err.message || 'Invalid backup file', 'danger');
    } finally {
      e.target.value = '';
    }
  });

  root.querySelector('#btn-reset-data')?.addEventListener('click', () => {
    openModal(`
      <div class="modal-header">
        <h2>Reset all data?</h2>
        <button type="button" class="btn btn-xs btn-ghost" data-close>Close</button>
      </div>
      <p class="muted" style="margin:0;">This wipes all logged workouts, custom exercises, and machine photos, then restores the starter Upper/Lower split and Day-0 baseline.</p>
      <div class="modal-actions">
        <button type="button" class="btn" data-close>Cancel</button>
        <button type="button" class="btn btn-danger" id="confirm-reset-1">Continue</button>
      </div>
    `, (el, close) => {
      el.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
      el.querySelector('#confirm-reset-1')?.addEventListener('click', () => {
        openModal(`
          <div class="modal-header">
            <h2>Are you sure?</h2>
            <button type="button" class="btn btn-xs btn-ghost" data-close>Close</button>
          </div>
          <p class="muted" style="margin:0;">Export a backup first if you want to keep your logged history. This cannot be undone.</p>
          <div class="modal-actions">
            <button type="button" class="btn" data-close>Cancel</button>
            <button type="button" class="btn btn-danger" id="confirm-reset-2">Wipe & Reset</button>
          </div>
        `, (el2, close2) => {
          el2.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close2));
          el2.querySelector('#confirm-reset-2')?.addEventListener('click', async () => {
            timer?.clear();
            await clearAllStores();
            await seedIfEmpty();
            state.selectedSplitId = null;
            state.selectedExerciseId = null;
            state.selectedDateISO = null;
            await reloadFromDB();
            close2();
            render();
            toast('Reset to starter data');
          });
        });
      });
    });
  });
}
