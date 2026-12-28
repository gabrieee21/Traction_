/**
 * ELITE PULL-UP COACH — First-Launch Onboarding View (Kinetic Glass)
 *
 * Displayed strictly on brand-new installations (empty storage) or when the athlete
 * explicitly requests a profile recalibration from Réglages.
 * Returning athletes can restore their JSON backup directly in one tap or skip to Réglages.
 */

import { store } from '../store.js';
import { timer } from '../timer.js';

const draft = {
  mode: 'known', // 'known' | 'test'
  bw: '75',
  inc: '1.25',
  target: '',
  bestLoad: '35',
  bestReps: '1',
  bwReps: '20'
};

function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function renderOnboardingView(container, { showToast, switchTab }) {
  container.innerHTML = `
    <div class="ob-shell">
      <div class="kg-top-bar">
        <span class="kg-context-pill">
          <span class="kg-context-dot"></span>
          Bienvenue
        </span>
        <div style="display:flex;gap:6px;">
          <button class="bw-chip" id="ob-import-btn" type="button">Importer JSON</button>
          <button class="bw-chip" id="ob-skip-btn" type="button">Passer →</button>
        </div>
      </div>
      <input type="file" id="ob-file-import" accept="application/json" class="hidden" />

      <header class="ob-header">
        <h1 class="ob-title">Calibre ton coach.</h1>
        <p class="ob-subtitle">En 30 secondes, tes 54 séances et tes charges cibles s’adaptent à ton profil exact.</p>
      </header>

      <!-- Basic Athlete Profile Card -->
      <section class="ios-group" style="margin-bottom:14px;">
        <div class="setting-row">
          <div>
            <div class="setting-lbl">Poids de corps (kg)</div>
            <div class="setting-sub">Base de calcul Charge Système</div>
          </div>
          <input class="setting-input num" id="ob-bw" type="number" inputmode="decimal" step="0.5" min="45" max="150" value="${esc(draft.bw)}" />
        </div>

        <div class="setting-row">
          <div>
            <div class="setting-lbl">Disques minimums (kg)</div>
            <div class="setting-sub">Arrondi des charges prescrites</div>
          </div>
          <input class="setting-input num" id="ob-inc" type="number" inputmode="decimal" step="0.25" min="0.25" max="5" value="${esc(draft.inc)}" />
        </div>

        <div class="setting-row">
          <div>
            <div class="setting-lbl">Objectif 1RM lesté (kg)</div>
            <div class="setting-sub">Optionnel · calculé auto si vide</div>
          </div>
          <input class="setting-input num" id="ob-target" type="number" inputmode="decimal" step="1.25" min="5" max="150" placeholder="Auto" value="${esc(draft.target)}" />
        </div>
      </section>

      <div class="section-title">Tes performances actuelles</div>
      <div class="ob-choices">
        <button class="ob-choice-card ${draft.mode === 'known' ? 'selected' : ''}" id="ob-mode-known" type="button">
          <div>
            <div class="ob-choice-title">Je connais mes records</div>
            <div class="ob-choice-sub">Entre ton meilleur lest (1RM ou 3–5RM) + max PDC → départ immédiat Bloc 1.</div>
          </div>
          <span class="ob-choice-dot"></span>
        </button>

        <button class="ob-choice-card ${draft.mode === 'test' ? 'selected' : ''}" id="ob-mode-test" type="button">
          <div>
            <div class="ob-choice-title">Je ne connais pas mes max</div>
            <div class="ob-choice-sub">Commence par une <strong>Séance Test guidée</strong> : l’app calibre ta courbe toute seule.</div>
          </div>
          <span class="ob-choice-dot"></span>
        </button>
      </div>

      ${
        draft.mode === 'known'
          ? `
        <section class="card" style="margin-top:12px;">
          <div style="font-size:12px;font-weight:750;color:var(--accent);margin-bottom:8px;">Saisie rapide (2 points suffisent)</div>

          <div class="setting-row" style="padding:10px 0;">
            <div>
              <div class="setting-lbl">Meilleure perf lourde</div>
              <div class="setting-sub">Ex. +40 kg × 1 ou +30 kg × 5</div>
            </div>
            <div class="ob-pair-inputs">
              <input class="setting-input num" id="ob-best-load" style="width:66px;" type="number" inputmode="decimal" step="1.25" min="0" max="130" value="${esc(draft.bestLoad)}" aria-label="Lest en kg" />
              <span class="ob-times">×</span>
              <input class="setting-input num" id="ob-best-reps" style="width:52px;" type="number" inputmode="numeric" step="1" min="1" max="15" value="${esc(draft.bestReps)}" aria-label="Répétitions" />
            </div>
          </div>

          <div class="setting-row" style="padding:10px 0 4px;">
            <div>
              <div class="setting-lbl">Max tractions strictes PDC</div>
              <div class="setting-sub">Règle ta pente force / endurance</div>
            </div>
            <input class="setting-input num" id="ob-bw-reps" type="number" inputmode="numeric" step="1" min="5" max="60" placeholder="Opt." value="${esc(draft.bwReps)}" />
          </div>

          <button class="btn-primary" id="ob-submit-known" type="button" style="margin-top:14px;">
            Générer mon programme →
          </button>
        </section>
      `
          : `
        <section class="card" style="margin-top:12px;">
          <div style="font-size:12px;font-weight:750;color:var(--emerald);margin-bottom:6px;">Séance 0 · Calibration guidée (~15 min)</div>
          <p style="margin:0 0 12px;font-size:13px;color:var(--text-2);line-height:1.45;">
            3 paliers propres (sans aller à l’échec sale) pour bâtir ta courbe individuelle :
          </p>
          <div class="ob-test-steps">
            <div class="ob-test-step"><span>1</span><strong>Force lourde</strong> · 2–3 reps propres @ RPE 9</div>
            <div class="ob-test-step"><span>2</span><strong>Sous-max auto</strong> · charge calculée sur ton Test 1</div>
            <div class="ob-test-step"><span>3</span><strong>Endurance PDC</strong> · 1 série stricte poids du corps</div>
          </div>
          <button class="btn-primary emerald" id="ob-submit-test" type="button" style="margin-top:14px;">
            Lancer la séance test →
          </button>
        </section>
      `
      }
    </div>
  `;

  // Sync draft inputs so switching modes never wipes typed values
  const syncBase = () => {
    draft.bw = container.querySelector('#ob-bw')?.value ?? draft.bw;
    draft.inc = container.querySelector('#ob-inc')?.value ?? draft.inc;
    draft.target = container.querySelector('#ob-target')?.value ?? draft.target;
    const bl = container.querySelector('#ob-best-load');
    const br = container.querySelector('#ob-best-reps');
    const bwr = container.querySelector('#ob-bw-reps');
    if (bl) draft.bestLoad = bl.value;
    if (br) draft.bestReps = br.value;
    if (bwr) draft.bwReps = bwr.value;
  };

  container.querySelector('#ob-mode-known')?.addEventListener('click', () => {
    syncBase();
    draft.mode = 'known';
    renderOnboardingView(container, { showToast, switchTab });
  });

  container.querySelector('#ob-mode-test')?.addEventListener('click', () => {
    syncBase();
    draft.mode = 'test';
    renderOnboardingView(container, { showToast, switchTab });
  });

  // Direct JSON backup restore (for returning athletes!)
  const fileInput = container.querySelector('#ob-file-import');
  container.querySelector('#ob-import-btn')?.addEventListener('click', () => fileInput.click());
  fileInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      timer.stop();
      store.importJson(text);
      switchTab('today');
      showToast('Sauvegarde restaurée — bon retour !');
    } catch (err) {
      showToast(`Erreur d’import : ${err.message}`);
    }
  });

  // Skip button -> enters app directly on Réglages to import or configure later
  container.querySelector('#ob-skip-btn')?.addEventListener('click', () => {
    store.skipOnboarding();
    switchTab('settings');
    showToast('Tu peux importer ta sauvegarde JSON ci-dessous.');
  });

  // Known records submission
  container.querySelector('#ob-submit-known')?.addEventListener('click', () => {
    syncBase();
    const bw = parseFloat(String(draft.bw).replace(',', '.'));
    const inc = parseFloat(String(draft.inc).replace(',', '.')) || 1.25;
    const target = parseFloat(String(draft.target).replace(',', '.'));
    const bestLoad = parseFloat(String(draft.bestLoad).replace(',', '.'));
    const bestReps = parseInt(draft.bestReps, 10) || 1;
    const bwReps = parseInt(draft.bwReps, 10);

    if (Number.isNaN(bw) || bw < 45 || bw > 150) {
      showToast('Entre un poids de corps valide (45 à 150 kg).');
      return;
    }
    if (Number.isNaN(bestLoad) || bestLoad < 0) {
      showToast('Entre une charge lestée valide.');
      return;
    }

    timer.stop();
    store.initializeCustomProfile({
      bodyweightKg: bw,
      current1rmAddedKg: bestLoad,
      bestSetReps: bestReps,
      bwMaxReps: Number.isNaN(bwReps) || bwReps < 5 ? null : bwReps,
      targetAdded1rmKg: Number.isNaN(target) ? null : target,
      incrementKg: inc
    });
    switchTab('today');
    showToast('Programme calibré sur mesure — Séance 1 prête !');
  });

  // Start Guided Calibration Session ("Séance 0")
  container.querySelector('#ob-submit-test')?.addEventListener('click', () => {
    syncBase();
    const bw = parseFloat(String(draft.bw).replace(',', '.'));
    const inc = parseFloat(String(draft.inc).replace(',', '.')) || 1.25;
    const target = parseFloat(String(draft.target).replace(',', '.'));

    if (Number.isNaN(bw) || bw < 45 || bw > 150) {
      showToast('Entre un poids de corps valide (45 à 150 kg).');
      return;
    }

    timer.stop();
    store.startCalibrationSession({
      bodyweightKg: bw,
      targetAdded1rmKg: Number.isNaN(target) ? null : target,
      incrementKg: inc
    });
    switchTab('today');
    showToast('Séance 0 · Calibration lancée !');
  });
}
