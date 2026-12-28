/**
 * ELITE PULL-UP COACH — KINETIC GLASS Today View
 *
 * Signature Apple iOS Liquid Glass ergonomics:
 *  - Airy pill top bar (Block/Cycle pill + Bodyweight glass pill)
 *  - Giant centered Hero Load (44px) for the active exercise
 *  - Luminous visual Set Capsules (✓ emerald done / glowing blue active / muted upcoming)
 *  - Frosted Glass Control Deck with full-pill steppers, pill RPE strip, and gradient CTA
 *  - Translucent 1-line glass cards for remaining / completed exercises
 */

import { store } from '../store.js';
import { timer, formatDuration } from '../timer.js';
import {
  formatAddedKg,
  formatKg,
  formatRpe,
  formatTonnageKg,
  rpeToRir,
  generateWarmupRamp
} from '../engine/curve.js';
import { getSessionAddedTonnageKg } from '../engine/autoregulation.js';

const RPE_VALUES = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10];

function getRpeZone(v) {
  if (v <= 7) return 'easy';
  if (v <= 8.5) return 'target';
  if (v <= 9.5) return 'hard';
  return 'max';
}

const uiDraft = {
  showWarmup: false,
  showRationale: false,
  useNominal: false,
  manualFocusKey: null,
  animateOpen: false,
  openCueFor: null,
  expandedNoteFor: null,
  extraSetFor: null,
  inputs: {}
};

function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function getExerciseInput(ex, loggedSets, overrideAddedKg) {
  const key = `${store.getState().activeWorkout.sessionId}:${ex.id}:${loggedSets.length}:${uiDraft.useNominal ? 'nom' : 'cal'}`;
  const prevInput = uiDraft.inputs[ex.id];
  if (prevInput && prevInput._key === key) {
    if (overrideAddedKg !== undefined && prevInput._override !== overrideAddedKg) {
      prevInput.addedKg = overrideAddedKg;
      prevInput._override = overrideAddedKg;
    }
    return prevInput;
  }

  const lastLogged = loggedSets.length > 0 ? loggedSets[loggedSets.length - 1] : null;
  let defaultAdded = ex.suggestedAddedKg;
  if (overrideAddedKg !== undefined) {
    defaultAdded = overrideAddedKg;
  } else if (lastLogged) {
    defaultAdded = lastLogged.addedKg;
  }

  const defaultReps = lastLogged ? lastLogged.reps : ex.dynamicRepTarget || ex.reps;
  const defaultRpe = ex.effectiveRpe;

  uiDraft.inputs[ex.id] = {
    _key: key,
    _override: overrideAddedKg,
    addedKg: defaultAdded,
    reps: defaultReps,
    rpe: defaultRpe,
    note: ''
  };
  return uiDraft.inputs[ex.id];
}

export function renderTodayView(container, { openModal, closeModal, showToast }) {
  const state = store.getState();
  const session = store.getCurrentResolvedSession({ useNominal: uiDraft.useNominal });
  const draft = state.activeWorkout;
  const inc = state.profile.incrementKg || 1.25;
  const hasPersonalCalibration =
    (state.profile.calibration?.fatigueSamples || 0) > 0 ||
    (state.profile.calibration?.backoffSamples || 0) > 0 ||
    Boolean(state.activeModifier);

  let firstIncompleteId = null;
  let completedSetsCount = 0;
  let totalTargetSets = 0;
  let liveAddedTonnageKg = 0;

  for (const ex of session.resolvedExercises) {
    const logs = draft.loggedExercises[ex.id] || [];
    completedSetsCount += logs.length;
    totalTargetSets += ex.effectiveSets;
    for (const s of logs) {
      liveAddedTonnageKg += Math.max(0, Number(s.addedKg) || 0) * (Number(s.reps) || 0);
    }
    if (!firstIncompleteId && logs.length < ex.effectiveSets) {
      firstIncompleteId = ex.id;
    }
  }
  liveAddedTonnageKg = Math.round(liveAddedTonnageKg);

  // Pick single focused exercise (auto-advances to first incomplete, or falls back to manually selected one)
  let focusedExerciseId = firstIncompleteId;
  if (uiDraft.manualFocusKey && uiDraft.manualFocusKey.startsWith(`${draft.sessionId}:`)) {
    const manualId = uiDraft.manualFocusKey.slice(draft.sessionId.length + 1);
    if (session.resolvedExercises.some((e) => e.id === manualId)) {
      focusedExerciseId = manualId;
    }
  }

  const focusedEx = focusedExerciseId
    ? session.resolvedExercises.find((e) => e.id === focusedExerciseId)
    : null;
  const allComplete = !firstIncompleteId && totalTargetSets > 0;
  const shouldAnimateOpen = uiDraft.animateOpen;
  uiDraft.animateOpen = false;

  const heaviestTarget = session.resolvedExercises.reduce(
    (max, ex) => (ex.suggestedAddedKg > max ? ex.suggestedAddedKg : max),
    0
  );
  const warmupSteps = generateWarmupRamp(heaviestTarget, draft.bodyweightKg, inc);

  const otherExercises = session.resolvedExercises
    .map((ex, idx) => ({ ex, orderNum: idx + 1 }))
    .filter(({ ex }) => ex.id !== focusedExerciseId);

  container.innerHTML = `
    ${state.lastVerdict ? renderVerdictBanner(state.lastVerdict) : ''}

    <!-- Airy Top Pill Bar -->
    <div class="kg-top-bar">
      <span class="kg-context-pill">
        <span class="kg-context-dot"></span>
        Bloc ${session.blockId} · Cycle ${session.cycleInBlock} · S${session.sessionInCycle}/3
      </span>
      <button class="bw-chip num" id="btn-edit-bw" type="button" title="Modifier la pesée du jour">
        ${esc(formatKg(draft.bodyweightKg))} ✎
      </button>
    </div>

    ${
      focusedEx
        ? renderKineticHeroAndDeck(focusedEx, session, draft, inc, hasPersonalCalibration, shouldAnimateOpen)
        : renderSessionCompleteHero(session, completedSetsCount, totalTargetSets, liveAddedTonnageKg, shouldAnimateOpen)
    }

    <!-- Optional Warm-Up / Rationale Drawers -->
    ${
      uiDraft.showWarmup
        ? `
      <div class="info-drawer">
        <div style="font-weight:750;color:var(--text);margin-bottom:2px;">Montée en gamme vers ${esc(formatAddedKg(heaviestTarget))}</div>
        <div style="font-size:12px;color:var(--text-3);">60–90 s entre paliers · 2–3 min avant la 1re série.</div>
        <div class="warmup-list">
          ${warmupSteps
            .map(
              (w) => `
            <div class="warmup-row">
              <span class="warmup-load num">${esc(formatAddedKg(w.addedKg))} × ${w.reps}</span>
              <span class="warmup-label">${esc(w.label)}</span>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `
        : ''
    }

    ${
      uiDraft.showRationale
        ? `
      <div class="info-drawer">
        <div style="font-weight:750;color:var(--text);margin-bottom:3px;">${esc(session.title)} · Séance #${session.sequenceNumber}/54</div>
        <div style="margin-bottom:5px;">${esc(session.physiologicalGoal)}</div>
        <div style="font-size:12px;color:var(--text-3);">${esc(session.rationale)}</div>
      </div>
    `
        : ''
    }

    ${
      session.activeModifier && !uiDraft.useNominal
        ? `
      <div class="banner warn">
        <div class="banner-head">
          <span class="banner-badge">Allègement autorégulé actif</span>
          <button class="undo-btn" id="btn-clear-modifier" type="button">Ignorer</button>
        </div>
        <div class="banner-body">${esc(session.activeModifier.reason)}</div>
      </div>
    `
        : ''
    }

    <!-- Translucent Remaining / Completed Exercise Queue -->
    ${
      otherExercises.length > 0
        ? `
      <div class="kg-queue-list">
        ${otherExercises.map(({ ex, orderNum }) => renderCollapsedExerciseCard(ex, orderNum, draft)).join('')}
      </div>
    `
        : ''
    }

    <!-- Clean Finish Session CTA -->
    <section class="finish-session-card">
      <button
        class="btn-primary ${allComplete ? 'emerald' : ''}"
        id="btn-finish-session"
        type="button"
        ${completedSetsCount === 0 ? 'disabled' : ''}
      >
        ${
          completedSetsCount === 0
            ? 'Valide ta 1re série pour démarrer'
            : allComplete
              ? 'Terminer & analyser la séance ✓'
              : `Clôturer la séance (${completedSetsCount}/${totalTargetSets})`
        }
      </button>
    </section>
  `;

  // ==================== EVENT BINDINGS ====================

  container.querySelector('#btn-dismiss-verdict')?.addEventListener('click', () => store.dismissLastVerdict());

  container.querySelector('#btn-clear-modifier')?.addEventListener('click', () => {
    store.clearActiveModifier();
    showToast('Ajustement annulé — séance nominale rétablie.');
  });

  container.querySelector('#btn-toggle-warmup')?.addEventListener('click', () => {
    uiDraft.showWarmup = !uiDraft.showWarmup;
    renderTodayView(container, { openModal, closeModal, showToast });
  });

  container.querySelector('#btn-toggle-rationale')?.addEventListener('click', () => {
    uiDraft.showRationale = !uiDraft.showRationale;
    renderTodayView(container, { openModal, closeModal, showToast });
  });

  container.querySelector('#btn-toggle-nominal')?.addEventListener('click', () => {
    uiDraft.useNominal = !uiDraft.useNominal;
    renderTodayView(container, { openModal, closeModal, showToast });
    showToast(uiDraft.useNominal ? 'Plan nominal affiché.' : 'Charges affinées affichées.');
  });

  container.querySelector('#btn-edit-bw')?.addEventListener('click', () => {
    openBodyweightModal(draft.bodyweightKg, { openModal, closeModal, showToast });
  });

  container.querySelectorAll('.collapsed-ex-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.dataset.focusId;
      uiDraft.manualFocusKey = `${draft.sessionId}:${targetId}`;
      uiDraft.animateOpen = true;
      renderTodayView(container, { openModal, closeModal, showToast });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  if (focusedEx) {
    const logs = draft.loggedExercises[focusedEx.id] || [];
    const overrideKg = draft.overridesByExercise[focusedEx.id];
    const inp = getExerciseInput(focusedEx, logs, overrideKg);

    container.querySelector('.btn-toggle-cue')?.addEventListener('click', () => {
      uiDraft.openCueFor = uiDraft.openCueFor === focusedEx.id ? null : focusedEx.id;
      renderTodayView(container, { openModal, closeModal, showToast });
    });

    container.querySelector('.btn-undo-set')?.addEventListener('click', () => {
      store.deleteLastSet(focusedEx.id);
      showToast('Dernière série annulée.');
    });

    container.querySelector('.btn-apply-autoreg')?.addEventListener('click', (e) => {
      const targetKg = Number(e.currentTarget.dataset.kg);
      store.applyAutoregOverride(focusedEx.id, targetKg);
      showToast(`Charge ajustée à ${formatAddedKg(targetKg)}`);
    });

    container.querySelector('.btn-add-extra')?.addEventListener('click', () => {
      uiDraft.extraSetFor = focusedEx.id;
      renderTodayView(container, { openModal, closeModal, showToast });
    });

    const weightInput = container.querySelector('.input-weight');
    const syncWeight = (nextVal) => {
      const clean = Math.max(0, Math.round(nextVal * 100) / 100);
      inp.addedKg = clean;
      if (weightInput) weightInput.value = clean;
      const heroW = container.querySelector('.kg-hero-weight');
      if (heroW) heroW.textContent = formatAddedKg(clean);
    };
    container.querySelector('.btn-w-minus')?.addEventListener('click', () => syncWeight(inp.addedKg - inc));
    container.querySelector('.btn-w-plus')?.addEventListener('click', () => syncWeight(inp.addedKg + inc));
    weightInput?.addEventListener('change', (e) => {
      const parsed = parseFloat(String(e.target.value).replace(',', '.'));
      syncWeight(Number.isNaN(parsed) ? inp.addedKg : parsed);
    });

    const repsInput = container.querySelector('.input-reps');
    const syncReps = (nextVal) => {
      const clean = Math.max(1, Math.round(nextVal));
      inp.reps = clean;
      if (repsInput) repsInput.value = clean;
    };
    container.querySelector('.btn-r-minus')?.addEventListener('click', () => syncReps(inp.reps - 1));
    container.querySelector('.btn-r-plus')?.addEventListener('click', () => syncReps(inp.reps + 1));
    repsInput?.addEventListener('change', (e) => {
      const parsed = parseInt(e.target.value, 10);
      syncReps(Number.isNaN(parsed) ? inp.reps : parsed);
    });

    container.querySelectorAll('.rpe-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = parseFloat(btn.dataset.rpe);
        inp.rpe = val;
        const zone = getRpeZone(val);
        container.querySelectorAll('.rpe-btn').forEach((b) => b.classList.toggle('selected', parseFloat(b.dataset.rpe) === val));
        const readout = container.querySelector('.rpe-rir-readout');
        if (readout) {
          readout.textContent = `RPE ${formatRpe(val)} · ${rpeToRir(val)} RIR`;
          readout.dataset.zone = zone;
        }
      });
    });

    container.querySelector('.btn-toggle-note')?.addEventListener('click', () => {
      uiDraft.expandedNoteFor = uiDraft.expandedNoteFor === focusedEx.id ? null : focusedEx.id;
      renderTodayView(container, { openModal, closeModal, showToast });
    });

    container.querySelector('.input-note')?.addEventListener('input', (e) => {
      inp.note = e.target.value;
    });

    container.querySelector('.btn-cluster-timer')?.addEventListener('click', () => {
      timer.startRest(20, 'Pause intra-cluster');
    });

    container.querySelector('.btn-emom-timer')?.addEventListener('click', () => {
      timer.startEmom(focusedEx.emomMinutes || 10, focusedEx.repsLabel);
    });

    container.querySelector('.btn-log-set')?.addEventListener('click', (e) => {
      const willCompleteBlock = logs.length + 1 >= focusedEx.effectiveSets;
      const commitLog = () => {
        if (uiDraft.extraSetFor === focusedEx.id) uiDraft.extraSetFor = null;
        if (uiDraft.expandedNoteFor === focusedEx.id) uiDraft.expandedNoteFor = null;
        if (willCompleteBlock) {
          uiDraft.manualFocusKey = null;
          uiDraft.animateOpen = true;
        }

        const logged = store.logSet(focusedEx.id, {
          addedKg: inp.addedKg,
          reps: inp.reps,
          rpe: inp.rpe,
          note: inp.note
        });

        if (logged) {
          const shortName = focusedEx.name.split('—').pop().trim();
          if (!focusedEx.isEmom) {
            timer.startRest(focusedEx.restSec, `Repos · ${shortName}`);
          } else {
            timer.stop();
          }
          if (willCompleteBlock) {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
          if (focusedEx.role === 'TOP_SET') {
            showToast(`Top Set validé (${formatAddedKg(logged.addedKg)} × ${logged.reps}) · Back-offs calibrés !`);
          } else if (willCompleteBlock) {
            showToast(`✓ ${shortName} terminé`);
          }
        }
      };

      // Smoothly close completed exercise card before opening the next one
      if (willCompleteBlock) {
        e.currentTarget.disabled = true;
        const stage = container.querySelector('.kg-focus-stage');
        if (stage) {
          stage.classList.add('kg-card-closing');
          setTimeout(commitLog, 260);
          return;
        }
      }
      commitLog();
    });
  }

  container.querySelector('#btn-finish-session')?.addEventListener('click', () => {
    openWrapUpModal(session, { openModal, closeModal, showToast });
  });
}

function renderSessionCompleteHero(session, completedSetsCount, totalTargetSets, liveAddedTonnageKg, animateOpen) {
  return `
    <div class="kg-focus-stage ${animateOpen ? 'kg-card-opening' : ''}">
      <section class="kg-hero" style="padding:14px 4px 18px;">
        <div class="kg-hero-ex-name" style="color:var(--emerald);">Séance complète ✓</div>
        <div class="kg-hero-weight" style="font-size:32px;margin:6px 0 4px;">${esc(session.title)}</div>
        <div class="kg-hero-sub num">${completedSetsCount} / ${totalTargetSets} séries${liveAddedTonnageKg > 0 ? ` · Tonnage <strong>${esc(formatTonnageKg(liveAddedTonnageKg))}</strong>` : ''}</div>
      </section>
    </div>
  `;
}

function renderKineticHeroAndDeck(ex, session, draft, inc, hasPersonalCalibration, animateOpen) {
  const logs = draft.loggedExercises[ex.id] || [];
  const isComplete = logs.length >= ex.effectiveSets;
  const showLogger = !isComplete || uiDraft.extraSetFor === ex.id;
  const cueOpen = uiDraft.openCueFor === ex.id;

  const overrideKg = draft.overridesByExercise[ex.id];
  const inp = getExerciseInput(ex, logs, overrideKg);
  const activeZone = getRpeZone(inp.rpe);

  const lastLog = logs.length > 0 ? logs[logs.length - 1] : null;
  const lastEval = lastLog?.evaluation;
  const showAutoregPill =
    !isComplete &&
    lastEval &&
    (lastEval.action === 'REDUCE' || lastEval.action === 'INCREASE') &&
    lastEval.message &&
    overrideKg === undefined;

  const nextSetNumber = logs.length + 1;
  const totalCapCount = Math.max(ex.effectiveSets, logs.length);
  const capCols = Math.min(5, Math.max(1, totalCapCount));
  const hasFatigueOrBackoffInfo = ex.loadMode === 'backoffDrop' || ex.fatigueDiscountPct > 0;

  return `
    <div class="kg-focus-stage ${animateOpen ? 'kg-card-opening' : ''}">
    <!-- Centered Kinetic Glass Hero -->
    <section class="kg-hero">
      <div class="kg-hero-ex-row">
        <span class="kg-hero-ex-name">${esc(ex.name)}</span>
        <button class="kg-info-dot btn-toggle-cue ${cueOpen ? 'active' : ''}" type="button" aria-label="Afficher la consigne">i</button>
      </div>

      <div class="kg-hero-weight num">${esc(formatAddedKg(inp.addedKg))}</div>

      <div class="kg-hero-sub num">
        ${ex.isEmom ? esc(ex.repsLabel) : `${ex.effectiveSets} × ${esc(ex.repsLabel)}`} ·
        Cible <strong>RPE ${esc(formatRpe(ex.effectiveRpe))}</strong> ·
        Repos ${formatDuration(ex.restSec)}${ex.isCluster ? ' · 20 s' : ''}
      </div>

      ${
        hasFatigueOrBackoffInfo && !cueOpen
          ? `<div class="kg-hero-fatigue-note">${esc(ex.loadExplanation)}</div>`
          : ''
      }

      <div class="kg-quick-row">
        <button class="quick-pill-btn ${uiDraft.showWarmup ? 'active' : ''}" id="btn-toggle-warmup" type="button">Échauffement</button>
        <button class="quick-pill-btn ${uiDraft.showRationale ? 'active' : ''}" id="btn-toggle-rationale" type="button">Séance #${session.sequenceNumber}</button>
        ${
          hasPersonalCalibration
            ? `<button class="quick-pill-btn ${uiDraft.useNominal ? 'active' : ''}" id="btn-toggle-nominal" type="button">${uiDraft.useNominal ? 'Nominal ✓' : 'Voir nominal'}</button>`
            : ''
        }
      </div>
    </section>

    ${
      cueOpen
        ? `
      <div class="info-drawer">
        <div style="font-weight:750;color:var(--text);margin-bottom:3px;">Consigne · ${esc(ex.badge)}</div>
        <div>${esc(ex.cue)}</div>
        ${hasFatigueOrBackoffInfo ? `<div style="margin-top:6px;color:var(--accent);font-weight:650;">${esc(ex.loadExplanation)}</div>` : ''}
      </div>
    `
        : ''
    }

    <!-- Signature Luminous Visual Set Capsules -->
    <div class="kg-capsules" style="grid-template-columns:repeat(${capCols}, 1fr);">
      ${Array.from({ length: totalCapCount })
        .map((_, idx) => {
          const log = logs[idx];
          const isDone = Boolean(log);
          const isCurr = !isDone && idx === logs.length;
          return `
            <div class="kg-capsule ${isDone ? 'is-done' : isCurr ? 'is-current' : ''}">
              <div class="kg-cap-lbl">${isDone ? `✓ S${idx + 1}` : `SÉRIE ${idx + 1}`}</div>
              <div class="kg-cap-val num">
                ${isDone ? `${esc(formatAddedKg(log.addedKg).replace(' kg', ''))}` : esc(ex.repsLabel)}
              </div>
              <div class="kg-cap-sub num">
                ${isDone ? `${log.reps}r · @${esc(formatRpe(log.rpe))}` : isCurr ? `RPE ${esc(formatRpe(ex.effectiveRpe))}` : 'À faire'}
              </div>
            </div>
          `;
        })
        .join('')}
    </div>

    <!-- Frosted Glass Control Deck -->
    <section class="kg-deck">
      ${
        showLogger
          ? `
        <div class="kg-deck-head">
          <span class="kg-deck-title num">${ex.isEmom ? 'Saisie EMOM' : `Série ${nextSetNumber} sur ${Math.max(ex.effectiveSets, nextSetNumber)}`}</span>
          <div class="kg-deck-actions">
            ${logs.length > 0 ? `<button class="undo-btn btn-undo-set" type="button">↩ Annuler S${logs.length}</button>` : ''}
            <button class="undo-btn btn-toggle-note" type="button">${uiDraft.expandedNoteFor === ex.id ? '✕ Note' : '+ Note'}</button>
          </div>
        </div>

        ${
          showAutoregPill
            ? `
          <div class="autoreg-pill ${esc(lastEval.severity || 'caution')}">
            <span>${esc(lastEval.message)}</span>
            <button class="autoreg-apply-btn btn-apply-autoreg num" type="button" data-kg="${lastEval.suggestedNextAddedKg}">
              Appliquer
            </button>
          </div>
        `
            : ''
        }

        ${
          ex.isEmom
            ? `
          <div class="helper-timer-row">
            <button class="btn-secondary btn-emom-timer" type="button">▶ Lancer chrono EMOM ${ex.emomMinutes} min</button>
          </div>
        `
            : ''
        }

        ${
          ex.isCluster
            ? `
          <div class="helper-timer-row">
            <button class="btn-secondary btn-cluster-timer" type="button">⏱ Pause intra-cluster 20 s</button>
          </div>
        `
            : ''
        }

        <!-- Full-Pill Recessed Steppers -->
        <div class="kg-stepper-grid">
          <div class="kg-pill-stepper">
            <button class="kg-round-btn btn-w-minus" type="button" aria-label="Diminuer charge">−</button>
            <div class="kg-stepper-center">
              <span class="kg-stepper-mini-lbl">Lest (kg)</span>
              <input
                class="step-input input-weight"
                type="number"
                inputmode="decimal"
                step="${inc}"
                min="0"
                value="${inp.addedKg}"
                aria-label="Lest en kg"
              />
            </div>
            <button class="kg-round-btn btn-w-plus" type="button" aria-label="Augmenter charge">+</button>
          </div>

          <div class="kg-pill-stepper">
            <button class="kg-round-btn btn-r-minus" type="button" aria-label="Diminuer répétitions">−</button>
            <div class="kg-stepper-center">
              <span class="kg-stepper-mini-lbl">${ex.isEmom ? 'Reps tot.' : 'Reps'}</span>
              <input
                class="step-input input-reps"
                type="number"
                inputmode="numeric"
                step="1"
                min="1"
                value="${inp.reps}"
                aria-label="Répétitions réalisées"
              />
            </div>
            <button class="kg-round-btn btn-r-plus" type="button" aria-label="Augmenter répétitions">+</button>
          </div>
        </div>

        <!-- Pill RPE Row (Color-Coded Zones) -->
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
              class="rpe-btn ${v === inp.rpe ? 'selected' : ''} ${v === ex.effectiveRpe ? 'target-mark' : ''}"
              data-rpe="${v}"
              data-zone="${z}"
            >${v % 1 === 0 ? v : String(v).replace('.', ',')}</button>
          `;
          }).join('')}
        </div>

        ${
          uiDraft.expandedNoteFor === ex.id
            ? `<input class="note-input input-note" type="text" placeholder="Note rapide (mi-course, grip...)" value="${esc(inp.note)}" />`
            : ''
        }

        <button class="btn-primary btn-log-set" type="button">
          ${
            ex.isEmom
              ? 'Valider le bloc EMOM'
              : `Valider série ${nextSetNumber} · Chrono ${formatDuration(ex.restSec)}`
          }
        </button>
      `
          : `
        <div class="kg-deck-head" style="margin-bottom:10px;">
          <span class="kg-deck-title" style="color:var(--emerald);">Exercice terminé ✓</span>
          ${logs.length > 0 ? `<button class="undo-btn btn-undo-set" type="button">↩ Annuler S${logs.length}</button>` : ''}
        </div>
        <button class="add-extra-set-btn btn-add-extra" type="button">+ Ajouter une série supplémentaire</button>
      `
      }
    </section>
    </div>
  `;
}

function renderCollapsedExerciseCard(ex, orderNum, draft) {
  const logs = draft.loggedExercises[ex.id] || [];
  const isDone = logs.length >= ex.effectiveSets;
  return `
    <button class="collapsed-ex-card ${isDone ? 'is-done' : ''}" type="button" data-focus-id="${esc(ex.id)}">
      <div class="collapsed-left">
        <span class="collapsed-num num">${isDone ? '✓' : orderNum}</span>
        <div style="min-width:0;">
          <div class="collapsed-title">${esc(ex.name)}</div>
          <div class="collapsed-meta num">
            ${ex.isEmom ? esc(ex.repsLabel) : `${ex.effectiveSets} × ${esc(ex.repsLabel)}`} · RPE ${esc(formatRpe(ex.effectiveRpe))} · ${formatDuration(ex.restSec)}${logs.length > 0 && !isDone ? ` · ${logs.length}/${ex.effectiveSets}` : ''}
          </div>
        </div>
      </div>
      <span class="collapsed-load-pill num">${esc(formatAddedKg(ex.suggestedAddedKg))}</span>
    </button>
  `;
}

function renderVerdictBanner(verdict) {
  const { completedSession, nextSessionTitle } = verdict;
  const dec = completedSession.coachDecision;
  const m = completedSession.metrics;
  const prs = completedSession.newPrs || [];
  const addedTonnage = getSessionAddedTonnageKg(completedSession);

  return `
    <div class="banner ${esc(dec.decisionTone)}">
      <div class="banner-head">
        <span class="banner-badge">Bilan · ${esc(dec.decisionBadge)}</span>
        <button class="undo-btn" id="btn-dismiss-verdict" type="button">Fermer ✕</button>
      </div>
      <div class="banner-title">${esc(dec.headline)}</div>
      <div class="banner-body">${esc(dec.explanation)}</div>

      <div class="verdict-metrics num">
        <div class="verdict-metric">
          <div class="vm-val">${esc(formatTonnageKg(addedTonnage))}</div>
          <div class="vm-lbl">Tonnage lesté</div>
        </div>
        <div class="verdict-metric">
          <div class="vm-val">${m.bestE1rmAddedKg !== null ? esc(formatAddedKg(m.bestE1rmAddedKg)) : '—'}</div>
          <div class="vm-lbl">e1RM du jour</div>
        </div>
        <div class="verdict-metric">
          <div class="vm-val">${m.avgDeltaRpe >= 0 ? '+' : ''}${esc(formatRpe(m.avgDeltaRpe))}</div>
          <div class="vm-lbl">ΔRPE · ${m.totalSets} sér.</div>
        </div>
      </div>

      ${
        prs.length > 0
          ? `<div class="pr-strip">🏆 Nouveau${prs.length > 1 ? 'x' : ''} record${prs.length > 1 ? 's' : ''} : ${prs
              .map((p) => `${formatAddedKg(p.addedKg)} × ${p.reps}`)
              .join(' · ')}</div>`
          : ''
      }

      <div style="margin-top:8px;font-size:11.5px;color:var(--text-3);">
        Prochaine séance prête : <strong style="color:var(--text)">${esc(nextSessionTitle)}</strong>
      </div>
    </div>
  `;
}

function openBodyweightModal(currentBw, { openModal, closeModal, showToast }) {
  openModal(`
    <div class="modal-handle"></div>
    <h3 class="modal-title">Pesée du jour</h3>
    <p class="modal-sub">Toutes les charges cibles s’ajustent automatiquement sur ta Charge Système Totale (PDC + Lest).</p>
    <div class="kg-pill-stepper" style="margin-bottom:14px;padding:7px 9px;">
      <button class="kg-round-btn" id="bw-m" type="button">−</button>
      <div class="kg-stepper-center">
        <span class="kg-stepper-mini-lbl">Poids de corps (kg)</span>
        <input class="step-input" id="bw-val" type="number" inputmode="decimal" step="0.1" value="${currentBw}" style="font-size:20px;" />
      </div>
      <button class="kg-round-btn" id="bw-p" type="button">+</button>
    </div>
    <div class="modal-actions">
      <button class="btn-secondary" id="bw-cancel" type="button">Annuler</button>
      <button class="btn-primary" id="bw-save" type="button" style="flex:1.4;">Appliquer</button>
    </div>
  `, (root) => {
    const inp = root.querySelector('#bw-val');
    root.querySelector('#bw-m').addEventListener('click', () => {
      inp.value = Math.max(45, Math.round((parseFloat(inp.value || currentBw) - 0.5) * 10) / 10);
    });
    root.querySelector('#bw-p').addEventListener('click', () => {
      inp.value = Math.min(150, Math.round((parseFloat(inp.value || currentBw) + 0.5) * 10) / 10);
    });
    root.querySelector('#bw-cancel').addEventListener('click', closeModal);
    root.querySelector('#bw-save').addEventListener('click', () => {
      const v = parseFloat(String(inp.value).replace(',', '.'));
      if (!Number.isNaN(v)) {
        store.setTodayBodyweight(v);
        showToast(`PDC mis à jour : ${formatKg(v)}`);
      }
      closeModal();
    });
  });
}

function openWrapUpModal(session, { openModal, closeModal, showToast }) {
  const form = {
    sessionRpe: 8,
    fatigue: 4,
    elbowPain: 0,
    shoulderPain: 0,
    forearmPain: 0,
    isOutlier: false,
    note: ''
  };

  openModal(`
    <div class="modal-handle"></div>
    <h3 class="modal-title">Bilan de séance</h3>
    <p class="modal-sub">${esc(session.blockCode)} · Cycle ${session.cycleInBlock} — ${esc(session.title)}</p>

    <div class="slider-group">
      <div class="slider-head">
        <span>Difficulté ressentie globale (sRPE)</span>
        <span class="num" id="lbl-srpe" style="color:var(--accent)">8 / 10</span>
      </div>
      <input class="slider-input" id="inp-srpe" type="range" min="5" max="10" step="0.5" value="8" />
    </div>

    <div class="slider-group">
      <div class="slider-head">
        <span>Fatigue générale post-séance</span>
        <span class="num" id="lbl-fat" style="color:var(--accent)">4 / 10</span>
      </div>
      <input class="slider-input" id="inp-fat" type="range" min="1" max="10" step="1" value="4" />
    </div>

    <div class="section-title" style="margin-top:8px;">Suivi articulaire (indicatif · ne baisse pas la suite)</div>
    <div class="joint-grid">
      ${[
        { key: 'elbowPain', label: 'Coudes (tendon)' },
        { key: 'shoulderPain', label: 'Épaules' }
      ]
        .map(
          (j) => `
        <div class="joint-box" data-joint="${j.key}">
          <div class="joint-name">${j.label}</div>
          <div class="joint-ctrl">
            <button class="joint-btn j-minus" type="button">−</button>
            <span class="joint-val ok" id="jval-${j.key}">0</span>
            <button class="joint-btn j-plus" type="button">+</button>
          </div>
        </div>
      `
        )
        .join('')}
    </div>

    <label class="outlier-toggle" for="inp-outlier">
      <input type="checkbox" id="inp-outlier" />
      <span>
        <strong>Séance atypique (exclure de la calibration)</strong>
        <small>Ex. trop mangé avant, mauvais sommeil — archive la séance sans modifier les charges futures.</small>
      </span>
    </label>

    <input class="note-input" id="inp-session-note" type="text" placeholder="Commentaire libre (optionnel)" />

    <div class="modal-actions">
      <button class="btn-secondary" id="wrap-cancel" type="button">Retour</button>
      <button class="btn-primary emerald" id="wrap-confirm" type="button" style="flex:1.6;">Enregistrer & Analyser</button>
    </div>
  `, (root) => {
    const srpe = root.querySelector('#inp-srpe');
    const fat = root.querySelector('#inp-fat');
    srpe.addEventListener('input', () => {
      form.sessionRpe = parseFloat(srpe.value);
      root.querySelector('#lbl-srpe').textContent = `${formatRpe(form.sessionRpe)} / 10`;
    });
    fat.addEventListener('input', () => {
      form.fatigue = parseInt(fat.value, 10);
      root.querySelector('#lbl-fat').textContent = `${form.fatigue} / 10`;
    });

    root.querySelectorAll('.joint-box').forEach((box) => {
      const key = box.dataset.joint;
      const valEl = box.querySelector(`#jval-${key}`);
      const update = (next) => {
        form[key] = Math.max(0, Math.min(10, next));
        valEl.textContent = form[key];
        valEl.className = `joint-val ${form[key] >= 5 ? 'danger' : form[key] >= 3 ? 'warn' : 'ok'}`;
      };
      box.querySelector('.j-minus').addEventListener('click', () => update(form[key] - 1));
      box.querySelector('.j-plus').addEventListener('click', () => update(form[key] + 1));
    });

    root.querySelector('#inp-outlier').addEventListener('change', (e) => {
      form.isOutlier = e.target.checked;
    });

    root.querySelector('#wrap-cancel').addEventListener('click', closeModal);
    root.querySelector('#wrap-confirm').addEventListener('click', () => {
      form.note = root.querySelector('#inp-session-note').value;
      uiDraft.useNominal = false;
      uiDraft.manualFocusKey = null;
      timer.stop();
      store.completeCurrentSession(form);
      closeModal();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showToast('Séance enregistrée · Analyse prête.');
    });
  });
}
