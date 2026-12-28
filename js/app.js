/**
 * ELITE PULL-UP COACH — Main App Shell & Controller
 */

import { store } from './store.js';
import { timer, formatDuration } from './timer.js';
import { renderOnboardingView } from './ui/onboardingView.js';
import { renderCalibrationView } from './ui/calibrationView.js';
import { renderTodayView } from './ui/todayView.js';
import { renderProgramView } from './ui/programView.js';
import { renderProgressView } from './ui/progressView.js';
import { renderHistoryView } from './ui/historyView.js';
import { renderSettingsView } from './ui/settingsView.js';

const mainEl = document.getElementById('main-content');
const timerDockEl = document.getElementById('timer-dock');
const bottomNavEl = document.querySelector('.bottom-nav');
const modalRootEl = document.getElementById('modal-root');
const toastRootEl = document.getElementById('toast-root');
const navButtons = Array.from(document.querySelectorAll('.nav-btn'));

let activeTab = 'today';

function showToast(message) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  toastRootEl.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s ease';
    setTimeout(() => el.remove(), 260);
  }, 2600);
}

function closeModal() {
  modalRootEl.classList.add('hidden');
  modalRootEl.innerHTML = '';
}

function openModal(innerHtml, onMount) {
  modalRootEl.innerHTML = `<div class="modal-sheet">${innerHtml}</div>`;
  modalRootEl.classList.remove('hidden');
  modalRootEl.onclick = (e) => {
    if (e.target === modalRootEl) closeModal();
  };
  if (onMount) onMount(modalRootEl);
}

function switchTab(tab) {
  activeTab = tab;
  navButtons.forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === tab));
  renderActiveView();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function renderActiveView() {
  const state = store.getState();
  const helpers = { openModal, closeModal, showToast, switchTab };

  if (!state.onboardingCompleted) {
    bottomNavEl?.classList.add('hidden');
    timerDockEl?.classList.add('hidden');
    mainEl.classList.add('is-onboarding');
    renderOnboardingView(mainEl, helpers);
    return;
  }

  bottomNavEl?.classList.remove('hidden');
  mainEl.classList.remove('is-onboarding');

  switch (activeTab) {
    case 'today':
      if (state.calibrationSession) {
        renderCalibrationView(mainEl, helpers);
      } else {
        renderTodayView(mainEl, helpers);
      }
      break;
    case 'program':
      renderProgramView(mainEl, helpers);
      break;
    case 'progress':
      renderProgressView(mainEl, helpers);
      break;
    case 'history':
      renderHistoryView(mainEl, helpers);
      break;
    case 'settings':
      renderSettingsView(mainEl, helpers);
      break;
    default:
      renderTodayView(mainEl, helpers);
  }
}

function renderTimerDock(snap) {
  if (!snap.active) {
    timerDockEl.classList.add('hidden');
    timerDockEl.innerHTML = '';
    return;
  }

  timerDockEl.classList.remove('hidden');
  timerDockEl.classList.toggle('finished', snap.finished);

  const isEmom = snap.mode === 'emom';
  const clockText = snap.finished
    ? 'GO !'
    : isEmom
      ? formatDuration(snap.remainingSec)
      : formatDuration(snap.remainingSec);

  const subLabel = snap.finished
    ? `${snap.label} terminé`
    : isEmom
      ? `Tour ${snap.emomCurrentRound}/${snap.emomTotalRounds} · ${snap.emomRepsLabel}`
      : snap.label;

  timerDockEl.innerHTML = `
    <div class="timer-top">
      <div class="timer-info">
        <span class="timer-clock">${clockText}</span>
        <span class="timer-label">${subLabel}</span>
      </div>
      <div class="timer-controls">
        ${
          !isEmom && !snap.finished
            ? `
          <button class="timer-mini-btn" id="tm-m30" type="button">−30s</button>
          <button class="timer-mini-btn" id="tm-p30" type="button">+30s</button>
        `
            : ''
        }
        <button class="timer-mini-btn ${snap.finished ? 'go' : 'stop'}" id="tm-stop" type="button">
          ${snap.finished ? 'OK' : 'Passer'}
        </button>
      </div>
    </div>
    <div class="timer-bar-track">
      <div class="timer-bar-fill" style="width:${Math.round(snap.progress * 100)}%"></div>
    </div>
  `;

  timerDockEl.querySelector('#tm-m30')?.addEventListener('click', () => timer.adjust(-30));
  timerDockEl.querySelector('#tm-p30')?.addEventListener('click', () => timer.adjust(30));
  timerDockEl.querySelector('#tm-stop')?.addEventListener('click', () => timer.stop());
}

function applyTheme(theme) {
  const mode = theme === 'dark' ? 'dark' : 'light';
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = mode;
    const metaColor = document.getElementById('meta-theme-color');
    if (metaColor) {
      metaColor.setAttribute('content', mode === 'dark' ? '#05070B' : '#EEF2F8');
    }
  }
}

// Wire navigation
navButtons.forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

// Sync initial sound & theme settings
applyTheme(store.getState().profile.theme);
timer.setSoundEnabled(store.getState().profile.restSoundEnabled);

// Subscribe to store & timer updates
store.subscribe((state) => {
  applyTheme(state.profile.theme);
  renderActiveView();
});
timer.subscribe((snap) => renderTimerDock(snap));

// Initial render
renderActiveView();
renderTimerDock(timer.getSnapshot());

// Register offline Service Worker (when served over http/https)
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Ignore SW registration failure on local non-HTTPS LAN IP
    });
  });
}
