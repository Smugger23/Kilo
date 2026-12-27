import { fmtRest } from './utils.js';

let intervalId = null;
let currentTimer = null;
let callbacks = {
  onPersist: async () => {},
  onComplete: () => {}
};

function playChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.42);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
    setTimeout(() => ctx.close().catch(() => {}), 600);
  } catch {
    // Ignore audio restrictions
  }
}

function renderBar() {
  const bar = document.getElementById('rest-timer-bar');
  const clockEl = document.getElementById('rest-timer-clock');
  const labelEl = document.getElementById('rest-timer-exercise');
  const fillEl = document.getElementById('rest-timer-fill');
  if (!bar || !clockEl || !labelEl || !fillEl) return;

  if (!currentTimer) {
    bar.classList.add('hidden');
    document.body.classList.remove('timer-active');
    return;
  }

  const remainingMs = Math.max(0, currentTimer.endsAt - Date.now());
  const remainingSec = Math.ceil(remainingMs / 1000);
  const totalMs = Math.max(1000, (currentTimer.totalSeconds || 1) * 1000);
  const pct = Math.max(0, Math.min(100, (remainingMs / totalMs) * 100));

  labelEl.textContent = currentTimer.exerciseName ? `Rest · ${currentTimer.exerciseName}` : 'Rest';
  clockEl.textContent = fmtRest(remainingSec);
  fillEl.style.width = `${pct}%`;

  bar.classList.remove('hidden');
  document.body.classList.add('timer-active');
}

function stopInterval() {
  if (intervalId !== null) {
    clearInterval(intervalId);
    intervalId = null;
  }
}

function tick(getMeta) {
  if (!currentTimer) {
    stopInterval();
    renderBar();
    return;
  }
  const remainingMs = currentTimer.endsAt - Date.now();
  if (remainingMs <= 0) {
    const doneName = currentTimer.exerciseName || '';
    currentTimer = null;
    stopInterval();
    renderBar();
    const meta = getMeta();
    if (meta?.timerSound) playChime();
    if (meta?.timerVibrate && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([200, 100, 200]);
      } catch {
        // Ignore vibrate failure
      }
    }
    callbacks.onPersist(null);
    callbacks.onComplete(doneName);
    return;
  }
  renderBar();
}

export function initTimer({ getMeta, onPersist, onComplete }) {
  callbacks = { onPersist, onComplete };

  const minusBtn = document.getElementById('timer-minus');
  const plusBtn = document.getElementById('timer-plus');
  const skipBtn = document.getElementById('timer-skip');

  minusBtn?.addEventListener('click', () => adjustTimer(-30));
  plusBtn?.addEventListener('click', () => adjustTimer(30));
  skipBtn?.addEventListener('click', () => skipTimer());

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && currentTimer) {
      tick(getMeta);
    }
  });

  return {
    start(seconds, exerciseName = '') {
      const secs = Math.max(5, Math.round(Number(seconds) || 180));
      currentTimer = {
        endsAt: Date.now() + secs * 1000,
        totalSeconds: secs,
        exerciseName
      };
      stopInterval();
      intervalId = setInterval(() => tick(getMeta), 250);
      renderBar();
      callbacks.onPersist({ ...currentTimer });
    },
    restore(timerObj) {
      if (!timerObj || !timerObj.endsAt) {
        currentTimer = null;
        stopInterval();
        renderBar();
        return;
      }
      if (timerObj.endsAt <= Date.now()) {
        currentTimer = null;
        stopInterval();
        renderBar();
        callbacks.onPersist(null);
        return;
      }
      currentTimer = { ...timerObj };
      stopInterval();
      intervalId = setInterval(() => tick(getMeta), 250);
      renderBar();
    },
    clear() {
      currentTimer = null;
      stopInterval();
      renderBar();
    },
    getCurrent() {
      return currentTimer ? { ...currentTimer } : null;
    }
  };
}

function adjustTimer(deltaSeconds) {
  if (!currentTimer) return;
  const newEndsAt = currentTimer.endsAt + deltaSeconds * 1000;
  if (newEndsAt <= Date.now()) {
    skipTimer();
    return;
  }
  const newTotal = Math.max(currentTimer.totalSeconds + Math.max(0, deltaSeconds), Math.ceil((newEndsAt - Date.now()) / 1000));
  currentTimer = {
    ...currentTimer,
    endsAt: newEndsAt,
    totalSeconds: newTotal
  };
  renderBar();
  callbacks.onPersist({ ...currentTimer });
}

function skipTimer() {
  if (!currentTimer) return;
  currentTimer = null;
  stopInterval();
  renderBar();
  callbacks.onPersist(null);
}
