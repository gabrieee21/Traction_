/**
 * ELITE PULL-UP COACH — Guided Calibration Session ("Séance 0")
 *
 * Scientifically calibrated 3-point profiling protocol (heavy -> auto sub-max -> bodyweight)
 * with color-coded RPE pills, smooth card auto-close/auto-open, and live curve estimation.
 */

import { store } from '../store.js';
import { timer, formatDuration } from '../timer.js';
import { formatAddedKg, formatKg, formatRpe, rpeToRir } from '../engine/curve.js';

const RPE_VALUES = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10];

const calUi = {
  manualStepKey: null,
  animateOpen: false,
  inputs: {}
};

function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function getRpeZone(v) {
  if (v <= 7) return 'easy';
  if (v <= 8.5) return 'target';
  if (v <= 9.5) return 'hard';
  return 'max';
}

function getStepsConfig(est) {
  const subLoad = est?.ready ? est.suggestedSubmaxKg : 15;
  return [
    {
      key: 'heavy',
      order: 1,
      shortLabel: 'Force',
      name: 'Test 1 · Force Lourde',
      subtitle: 'Montée progressive → 1 série propre de 2–3 reps @ RPE 9',
      cue: 'Échauffe-toi progressivement, puis réalise une série lourde stricte de 2 à 3 reps (ou 1 rep technique) en gardant ~1 rep en réserve (RPE 9). Pas besoin d’aller à l’échec.',
      defaultAddedKg: 25,
      defaultReps: 3,
      targetRpe: 9.0,
      restSec: 240,
      isBw: false
    },
    {
      key: 'submax',
      order: 2,
      shortLabel: 'Sous-max',
      name: 'Test 2 · Sous-Max (auto)',
      subtitle: est?.ready
        ? `Charge calculée auto (~73 % sys) · Max propre @ RPE 9`
        : 'Charge calculée automatiquement après le Test 1 · RPE 9',
      cue: 'Après 4 min de repos, fais une seule série propre à la charge calculée automatiquement. Arrête-toi quand il te reste ~1 rep propre en réserve (RPE 9) et renseigne ton RPE exact.',
      defaultAddedKg: subLoad,
      defaultReps: 10,
      targetRpe: 9.0,
      restSec: 180,
      isBw: false,
      autoCalculated: Boolean(est?.ready)
    },
    {
      key: 'bw',
      order: 3,
      shortLabel: 'PDC',
      name: 'Test 3 · Endurance PDC',
      subtitle: 'Poids du corps strict · Arrête avant l’échec sale (RPE 9–9,5)',
      cue: 'Après 3 min de repos, réalise 1 série stricte au poids du corps. Stoppe dès que la vitesse casse (RPE 9 ou 9,5) pour calibrer précisément ta pente d’endurance.',
      defaultAddedKg: 0,
      defaultReps: 18,
      targetRpe: 9.0,
      restSec: 0,
      isBw: true
    }
  ];
}

function getStepInput(step, existingLog, est) {
  const key = `${step.key}:${existingLog ? existingLog.timestamp : 'new'}:${step.key === 'submax' ? est?.suggestedSubmaxKg : ''}`;
  const prev = calUi.inputs[step.key];
  if (prev && prev._key === key) return prev;
  calUi.inputs[step.key] = {
    _key: key,
    addedKg: step.isBw ? 0 : existingLog ? existingLog.addedKg : step.defaultAddedKg,
    reps: existingLog ? existingLog.reps : step.defaultReps,
    rpe: existingLog ? existingLog.rpe : step.targetRpe
  };
  return calUi.inputs[step.key];
}

export function renderCalibrationView(container, { openModal, closeModal, showToast, switchTab }) {
  const state = store.getState();
  const cal = state.calibrationSession;
  if (!cal) return;

  const est = store.getCalibrationEstimate();
  const inc = cal.incrementKg || state.profile.incrementKg || 1.25;
  const steps = getStepsConfig(est);

  const firstIncomplete = steps.find((s) => !cal.steps[s.key]) || null;
  let focusedStep = firstIncomplete;
  if (calUi.manualStepKey) {
    const manual = steps.find((s) => s.key === calUi.manualStepKey);
    if (manual) focusedStep = manual;
  }

  const doneCount = steps.filter((s) => Boolean(cal.steps[s.key])).length;
  const allDone = doneCount === steps.length;
  const shouldAnimateIn = calUi.animateOpen;
  calUi.animateOpen = false;

  const otherSteps = steps.filter((s) => !focusedStep || s.key !== focusedStep.key);

  container.innerHTML = `
    <div class="kg-top-bar">
      <span class="kg-context-pill">
        <span class="kg-context-dot"></span>
        Séance 0 · Calibration (${doneCount}/3)
      </span>
      <button class="bw-chip num" id="cal-edit-bw" type="button">${esc(formatKg(cal.bodyweightKg))} ✎</button>
    </div>

    <!-- 3 Step Progress Capsules -->
    <div class="kg-capsules" style="grid-template-columns:repeat(3, 1fr);">
      ${steps
        .map((s) => {
          const log = cal.steps[s.key];
          const isDone = Boolean(log);
          const isCurr = focusedStep && focusedStep.key === s.key;
          return `
            <button type="button" class="kg-capsule cal-cap-btn ${isDone ? 'is-done' : isCurr ? 'is-current' : ''}" data-step="${s.key}">
              <div class="kg-cap-lbl">${isDone ? `✓ ${s.shortLabel}` : `${s.order}. ${s.shortLabel}`}</div>
              <div class="kg-cap-val num">${isDone ? esc(formatAddedKg(log.addedKg).replace(' kg', '')) : s.isBw ? 'PDC' : s.key === 'submax' && est?.ready ? esc(formatAddedKg(est.suggestedSubmaxKg).replace(' kg', '')) : '—'}</div>
              <div class="kg-cap-sub num">${isDone ? `${log.reps}r · @${esc(formatRpe(log.rpe))}` : isCurr ? 'En cours' : 'À faire'}</div>
            </button>
          `;
        })
        .join('')}
    </div>

    ${
      focusedStep
        ? renderActiveCalibrationCard(focusedStep, cal.steps[focusedStep.key], est, inc, shouldAnimateIn)
        : `
      <div class="kg-focus-stage ${shouldAnimateIn ? 'kg-card-opening' : ''}">
        <section class="kg-hero" style="padding:10px 4px 16px;">
          <div class="kg-hero-ex-name" style="color:var(--emerald);">Calibration complète ✓</div>
          <div class="kg-hero-weight num" style="font-size:36px;margin:6px 0 4px;">1RM ${esc(formatAddedKg(est.e1rmAddedKg))}</div>
          <div class="kg-hero-sub">${esc(est.profileLabel)} · Courbe ajustée sur tes 3 tests.</div>
        </section>
      </div>
    `
    }

    ${
      est?.ready
        ? `
      <section class="cal-live-box">
        <div>
          <div style="font-size:10.5px;font-weight:800;color:var(--emerald);text-transform:uppercase;letter-spacing:0.05em;">Estimation en direct</div>
          <div class="num" style="font-size:15px;font-weight:850;color:var(--text);margin-top:2px;">
            1RM ${esc(formatAddedKg(est.e1rmAddedKg))} · ${esc(est.profileLabel)}
          </div>
          <div style="font-size:11.5px;color:var(--text-3);margin-top:1px;">
            ${allDone ? 'Tous les points sont mesurés — prêt pour le Bloc 1.' : 'Continue les tests restants pour affiner ta pente d’endurance.'}
          </div>
        </div>
      </section>
    `
        : ''
    }

    ${
      otherSteps.length > 0
        ? `
      <div class="kg-queue-list">
        ${otherSteps
          .map((s) => {
            const log = cal.steps[s.key];
            const isDone = Boolean(log);
            const pillLoad = isDone
              ? `${formatAddedKg(log.addedKg)} × ${log.reps}`
              : s.isBw
                ? 'PDC'
                : s.key === 'submax' && est?.ready
                  ? formatAddedKg(est.suggestedSubmaxKg)
                  : 'Test ' + s.order;
            return `
              <button class="collapsed-ex-card ${isDone ? 'is-done' : ''}" type="button" data-cal-focus="${s.key}">
                <div class="collapsed-left">
                  <span class="collapsed-num num">${isDone ? '✓' : s.order}</span>
                  <div style="min-width:0;">
                    <div class="collapsed-title">${esc(s.name)}</div>
                    <div class="collapsed-meta">${isDone ? `Validé @ RPE ${esc(formatRpe(log.rpe))}` : esc(s.subtitle)}</div>
                  </div>
                </div>
                <span class="collapsed-load-pill num">${esc(pillLoad)}</span>
              </button>
            `;
          })
          .join('')}
      </div>
    `
        : ''
    }

    <section class="finish-session-card" style="display:flex;flex-direction:column;gap:8px;">
      <button class="btn-primary ${est?.ready ? 'emerald' : ''}" id="cal-finish-btn" type="button" ${!est?.ready ? 'disabled' : ''}>
        ${
          !est?.ready
            ? 'Valide le Test 1 pour calibrer'
            : allDone
              ? 'Calibrer & lancer le Bloc 1 ✓'
              : `Terminer maintenant (${doneCount}/3 tests)`
        }
      </button>
      <button class="undo-btn" id="cal-back-onboarding" type="button" style="align-self:center;">
        ← Retour à l’accueil (saisir mes records ou importer)
      </button>
    </section>
  `;

  // ==================== EVENT BINDINGS ====================

  container.querySelector('#cal-edit-bw')?.addEventListener('click', () => {
    openModal(
      `
      <div class="modal-handle"></div>
      <h3 class="modal-title">Poids de corps du jour</h3>
      <p class="modal-sub">Utilisé pour calculer précisément ton 1RM système et la charge du Test 2.</p>
      <div class="kg-pill-stepper" style="margin-bottom:14px;padding:7px 9px;">
        <button class="kg-round-btn" id="cbw-m" type="button">−</button>
        <div class="kg-stepper-center">
          <span class="kg-stepper-mini-lbl">Poids de corps (kg)</span>
          <input class="step-input" id="cbw-val" type="number" inputmode="decimal" step="0.5" value="${cal.bodyweightKg}" style="font-size:20px;" />
        </div>
        <button class="kg-round-btn" id="cbw-p" type="button">+</button>
      </div>
      <div class="modal-actions">
        <button class="btn-secondary" id="cbw-cancel" type="button">Annuler</button>
        <button class="btn-primary" id="cbw-save" type="button" style="flex:1.4;">Appliquer</button>
      </div>
    `,
      (root) => {
        const inp = root.querySelector('#cbw-val');
        root.querySelector('#cbw-m').addEventListener('click', () => {
          inp.value = Math.max(45, Math.round((parseFloat(inp.value || cal.bodyweightKg) - 0.5) * 10) / 10);
        });
        root.querySelector('#cbw-p').addEventListener('click', () => {
          inp.value = Math.min(150, Math.round((parseFloat(inp.value || cal.bodyweightKg) + 0.5) * 10) / 10);
        });
        root.querySelector('#cbw-cancel').addEventListener('click', closeModal);
        root.querySelector('#cbw-save').addEventListener('click', () => {
          const v = parseFloat(String(inp.value).replace(',', '.'));
          if (!Number.isNaN(v)) store.setCalibrationBodyweight(v);
          closeModal();
        });
      }
    );
  });

  container.querySelectorAll('[data-cal-focus], .cal-cap-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      calUi.manualStepKey = btn.dataset.calFocus || btn.dataset.step;
      calUi.animateOpen = true;
      renderCalibrationView(container, { openModal, closeModal, showToast, switchTab });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  if (focusedStep) {
    const existing = cal.steps[focusedStep.key];
    const inp = getStepInput(focusedStep, existing, est);

    const wInput = container.querySelector('.cal-input-weight');
    const syncW = (nextVal) => {
      const clean = Math.max(0, Math.round(nextVal * 100) / 100);
      inp.addedKg = clean;
      if (wInput) wInput.value = clean;
      const heroW = container.querySelector('.kg-hero-weight');
      if (heroW) heroW.textContent = formatAddedKg(clean);
    };
    container.querySelector('.cal-w-minus')?.addEventListener('click', () => syncW(inp.addedKg - inc));
    container.querySelector('.cal-w-plus')?.addEventListener('click', () => syncW(inp.addedKg + inc));
    wInput?.addEventListener('change', (e) => {
      const parsed = parseFloat(String(e.target.value).replace(',', '.'));
      syncW(Number.isNaN(parsed) ? inp.addedKg : parsed);
    });

    const rInput = container.querySelector('.cal-input-reps');
    const syncR = (nextVal) => {
      const clean = Math.max(1, Math.round(nextVal));
      inp.reps = clean;
      if (rInput) rInput.value = clean;
    };
    container.querySelector('.cal-r-minus')?.addEventListener('click', () => syncR(inp.reps - 1));
    container.querySelector('.cal-r-plus')?.addEventListener('click', () => syncR(inp.reps + 1));
    rInput?.addEventListener('change', (e) => {
      const parsed = parseInt(e.target.value, 10);
      syncR(Number.isNaN(parsed) ? inp.reps : parsed);
    });

    container.querySelectorAll('.rpe-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = parseFloat(btn.dataset.rpe);
        inp.rpe = val;
        const zone = getRpeZone(val);
        container.querySelectorAll('.rpe-btn').forEach((b) => {
          b.classList.toggle('selected', parseFloat(b.dataset.rpe) === val);
        });
        const readout = container.querySelector('.rpe-rir-readout');
        if (readout) {
          readout.textContent = `RPE ${formatRpe(val)} · ${rpeToRir(val)} RIR`;
          readout.dataset.zone = zone;
        }
      });
    });

    container.querySelector('.cal-undo-btn')?.addEventListener('click', () => {
      store.deleteCalibrationStep(focusedStep.key);
      showToast(`${focusedStep.shortLabel} réinitialisé.`);
    });

    container.querySelector('.cal-log-btn')?.addEventListener('click', (e) => {
      e.currentTarget.disabled = true;
      const stage = container.querySelector('.kg-focus-stage');
      const commit = () => {
        calUi.manualStepKey = null;
        calUi.animateOpen = true;
        store.logCalibrationStep(focusedStep.key, {
          addedKg: focusedStep.isBw ? 0 : inp.addedKg,
          reps: inp.reps,
          rpe: inp.rpe
        });
        if (focusedStep.restSec > 0) {
          timer.startRest(focusedStep.restSec, `Repos · Avant Test ${focusedStep.order + 1}`);
        } else {
          timer.stop();
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
        showToast(
          focusedStep.key === 'heavy'
            ? 'Test 1 validé ✓ · Charge du Test 2 calculée auto !'
            : `Test ${focusedStep.order} validé ✓`
        );
      };

      if (stage) {
        stage.classList.add('kg-card-closing');
        setTimeout(commit, 260);
      } else {
        commit();
      }
    });
  }

  container.querySelector('#cal-finish-btn')?.addEventListener('click', () => {
    timer.stop();
    const res = store.finishCalibrationSession();
    if (res) {
      calUi.manualStepKey = null;
      calUi.inputs = {};
      switchTab('today');
      showToast('Courbe calibrée · Bienvenue dans le Bloc 1 !');
    }
  });

  container.querySelector('#cal-back-onboarding')?.addEventListener('click', () => {
    timer.stop();
    store.openOnboardingFlow();
  });
}

function renderActiveCalibrationCard(step, existingLog, est, inc, animateIn) {
  const inp = getStepInput(step, existingLog, est);
  const activeZone = getRpeZone(inp.rpe);

  return `
    <div class="kg-focus-stage ${animateIn ? 'kg-card-opening' : ''}">
      <section class="kg-hero">
        <div class="kg-hero-ex-name">${esc(step.name)}</div>
        <div class="kg-hero-weight num">${step.isBw ? 'PDC' : esc(formatAddedKg(inp.addedKg))}</div>
        <div class="kg-hero-sub">${esc(step.subtitle)}</div>
        ${
          step.autoCalculated
            ? `<div class="kg-hero-fatigue-note" style="color:var(--accent);">Auto-calculé d’après ton Test 1 (1RM est. ${esc(formatAddedKg(est.e1rmAddedKg))})</div>`
            : ''
        }
      </section>

      <div class="info-drawer" style="margin-bottom:12px;">
        <div>${esc(step.cue)}</div>
      </div>

      <section class="kg-deck">
        <div class="kg-deck-head">
          <span class="kg-deck-title">Résultat du Test ${step.order} / 3</span>
          ${existingLog ? `<button class="undo-btn cal-undo-btn" type="button">↩ Réinitialiser</button>` : ''}
        </div>

        <div class="kg-stepper-grid" style="${step.isBw ? 'grid-template-columns:1fr;' : ''}">
          ${
            !step.isBw
              ? `
            <div class="kg-pill-stepper">
              <button class="kg-round-btn cal-w-minus" type="button" aria-label="Diminuer charge">−</button>
              <div class="kg-stepper-center">
                <span class="kg-stepper-mini-lbl">Lest (kg)</span>
                <input class="step-input cal-input-weight" type="number" inputmode="decimal" step="${inc}" min="0" value="${inp.addedKg}" />
              </div>
              <button class="kg-round-btn cal-w-plus" type="button" aria-label="Augmenter charge">+</button>
            </div>
          `
              : ''
          }

          <div class="kg-pill-stepper">
            <button class="kg-round-btn cal-r-minus" type="button" aria-label="Diminuer répétitions">−</button>
            <div class="kg-stepper-center">
              <span class="kg-stepper-mini-lbl">Reps strictes</span>
              <input class="step-input cal-input-reps" type="number" inputmode="numeric" step="1" min="1" value="${inp.reps}" />
            </div>
            <button class="kg-round-btn cal-r-plus" type="button" aria-label="Augmenter répétitions">+</button>
          </div>
        </div>

        <div class="rpe-header">
          <span class="rpe-lbl">RPE ressenti</span>
          <span class="rpe-rir-readout num" data-zone="${activeZone}">RPE ${esc(formatRpe(inp.rpe))} · ${rpeToRir(inp.rpe)} RIR</span>
        </div>
        <div class="rpe-strip">
          ${RPE_VALUES.map((v) => {
            const z = getRpeZone(v);
            return `
              <button
                type="button"
                class="rpe-btn ${v === inp.rpe ? 'selected' : ''} ${v === step.targetRpe ? 'target-mark' : ''}"
                data-rpe="${v}"
                data-zone="${z}"
              >${v % 1 === 0 ? v : String(v).replace('.', ',')}</button>
            `;
          }).join('')}
        </div>

        <button class="btn-primary cal-log-btn" type="button">
          ${
            step.restSec > 0
              ? `Valider Test ${step.order} · Chrono ${formatDuration(step.restSec)}`
              : `Valider Test ${step.order} ✓`
          }
        </button>
      </section>
    </div>
  `;
}
