/**
 * ELITE PULL-UP COACH — Progression & Core KPIs View
 * Shows strictly the 4 actionable strength-coaching metrics, zero vanity stats.
 */

import { store } from '../store.js';
import { formatAddedKg, formatKg, predictRepsForLoad, roundToIncrement } from '../engine/curve.js';
import {
  renderE1rmChart,
  renderLoadRepCurveChart,
  getLoadRepChartGeometry,
  renderLoadAtRpe8Chart,
  renderDeltaRpeFatigueChart,
  renderTonnageChart
} from '../charts.js';

let lastSimLoadKg = null;

function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function renderProgressView(container) {
  const state = store.getState();
  const { profile, history, records } = state;

  const bw = profile.bodyweightKg;
  const inc = profile.incrementKg || 1.25;
  const e1rmSys = profile.workingE1rmSystemKg;
  const e1rmAdded = Math.round((e1rmSys - bw) * 10) / 10;
  const relStrength = (e1rmSys / bw).toFixed(2).replace('.', ',');
  const targetAdded = profile.targetAdded1rmKg || 80;
  const targetSys = bw + targetAdded;
  const targetRel = (targetSys / bw).toFixed(2).replace('.', ',');

  const maxSimKg = Math.max(inc, roundToIncrement(Math.max(0, e1rmAdded), inc, false));
  const simLoadKg =
    lastSimLoadKg !== null && lastSimLoadKg >= 0 && lastSimLoadKg <= maxSimKg
      ? roundToIncrement(lastSimLoadKg, inc, false)
      : roundToIncrement(e1rmAdded * 0.5, inc, false);
  lastSimLoadKg = simLoadKg;

  const simMaxReps = predictRepsForLoad({
    addedKg: simLoadKg,
    targetRpe: 10,
    e1rmSystemKg: e1rmSys,
    bodyweightKg: bw,
    enduranceBias: profile.enduranceBias || 0
  });
  const simRpe8Reps =
    simMaxReps <= 2
      ? null
      : predictRepsForLoad({
          addedKg: simLoadKg,
          targetRpe: 8,
          e1rmSystemKg: e1rmSys,
          bodyweightKg: bw,
          enduranceBias: profile.enduranceBias || 0
        });
  const simPctSys = Math.round(((bw + simLoadKg) / e1rmSys) * 100);

  const baseStart = targetAdded >= 75 ? 65 : Math.max(0, Math.floor((targetAdded - 15) / 5) * 5);
  const progressToward80 = Math.max(0, Math.min(100, Math.round(((e1rmAdded - baseStart) / Math.max(1, targetAdded - baseStart)) * 100)));
  const tick1 = baseStart;
  const tick2 = Math.round(baseStart + (targetAdded - baseStart) / 3);
  const tick3 = Math.round(baseStart + ((targetAdded - baseStart) * 2) / 3);

  // Milestones: keep exact +40 / +30 / +20 / PDC for elite profiles (>= +42.5 kg),
  // and adapt cleanly to realistic personal landmarks for lighter profiles!
  const landmarkDefs =
    e1rmAdded >= 42.5
      ? [
          { load: 40, label: '+40 kg', refReps: 10 },
          { load: 30, label: '+30 kg', refReps: 14 },
          { load: 20, label: '+20 kg', refReps: 20 },
          { load: 0, label: 'PDC (0 kg)', refReps: 34 }
        ]
      : [
          roundToIncrement(e1rmAdded * 0.6, inc, false),
          roundToIncrement(e1rmAdded * 0.35, inc, false),
          0
        ]
          .filter((kg, i, arr) => kg >= 0 && arr.indexOf(kg) === i)
          .map((kg) => ({
            load: kg,
            label: kg === 0 ? 'PDC (0 kg)' : formatAddedKg(kg),
            refReps: predictRepsForLoad({
              addedKg: kg,
              targetRpe: 10,
              e1rmSystemKg: e1rmSys,
              bodyweightKg: bw,
              enduranceBias: profile.enduranceBias || 0
            })
          }));

  const keyLoads = landmarkDefs.map((item) => {
    const rec = records.find((r) => Math.abs(r.addedKg - item.load) < 0.01);
    const estNow = predictRepsForLoad({
      addedKg: item.load,
      targetRpe: 10,
      e1rmSystemKg: e1rmSys,
      bodyweightKg: bw,
      enduranceBias: profile.enduranceBias || 0
    });
    return {
      ...item,
      bestReps: rec ? rec.reps : item.refReps,
      status: rec ? rec.status : 'historical',
      estNow
    };
  });
  const landmarksHeading = keyLoads.map((k) => (k.load === 0 ? 'PDC' : `+${String(k.load).replace('.', ',')}`)).join(' · ');

  container.innerHTML = `
    <header class="kg-hero" style="padding:6px 4px 16px;">
      <div class="meta-kicker" style="justify-content:center;margin-bottom:4px;">Objectif Principal · ${esc(formatKg(bw))} PDC</div>
      <div class="kg-hero-weight num" style="font-size:38px;">
        ${esc(formatAddedKg(e1rmAdded).replace(' kg', ''))} <span style="font-size:20px;color:var(--text-3);font-weight:700;">/ +${targetAdded} kg</span>
      </div>
      <div class="kg-hero-sub num">Force relative <strong>${relStrength}× PDC</strong> · Cap ${targetRel}× PDC</div>
    </header>

    <!-- Road to +80 kg Glass Card -->
    <section class="card">
      <div class="chart-card-head">
        <span class="chart-card-title">Cap +${targetAdded} kg strict</span>
        <span class="chart-card-sub num">Reste ${esc(formatKg(Math.max(0, targetAdded - e1rmAdded)))}</span>
      </div>
      <div class="progress-track" style="height:8px;margin-bottom:6px;">
        <div class="progress-fill" style="width:${Math.max(8, progressToward80)}%"></div>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-3);" class="num">
        <span>+${tick1} kg</span>
        <span>+${tick2} kg</span>
        <span>+${tick3} kg</span>
        <span style="color:var(--emerald);font-weight:700;">+${targetAdded} kg</span>
      </div>
    </section>

    <!-- KPI 1: e1RM Trajectory -->
    <section class="card">
      <div class="chart-card-head">
        <span class="chart-card-title">1. Trajectoire e1RM lesté</span>
        <span class="chart-card-sub">${history.length} séance${history.length > 1 ? 's' : ''}</span>
      </div>
      ${renderE1rmChart(history, profile)}
    </section>

    <!-- KPI 2: Calibrated Load-Rep Curve + Interactive RPE 10 Max Reps Simulator -->
    <section class="card">
      <div class="chart-card-head">
        <span class="chart-card-title">2. Courbe Charge–Répétitions</span>
        <span class="chart-card-sub">● Vert = validé · ● Gris = réf.</span>
      </div>
      ${renderLoadRepCurveChart(profile, records, simLoadKg)}

      <div class="curve-sim-box">
        <div class="curve-sim-head">
          <span class="curve-sim-lbl">Simulateur Max (RPE 10)</span>
          <div class="curve-sim-load-ctrl num">
            <button class="curve-sim-step" id="sim-minus" type="button" aria-label="Diminuer charge">−</button>
            <span class="curve-sim-load" id="sim-load-val">${esc(formatAddedKg(simLoadKg))}</span>
            <button class="curve-sim-step" id="sim-plus" type="button" aria-label="Augmenter charge">+</button>
          </div>
        </div>

        <input
          class="curve-sim-range"
          id="curve-sim-range"
          type="range"
          min="0"
          max="${maxSimKg}"
          step="${inc}"
          value="${simLoadKg}"
          aria-label="Simuler une charge additionnelle"
        />
        <div class="curve-sim-axis num">
          <span>PDC</span>
          <span>${esc(formatAddedKg(roundToIncrement(maxSimKg / 2, inc, false)))}</span>
          <span>${esc(formatAddedKg(maxSimKg))}</span>
        </div>

        <div class="curve-sim-stats num">
          <div class="curve-sim-stat is-primary">
            <div class="curve-sim-val" id="sim-max-reps">${simMaxReps} rep${simMaxReps > 1 ? 's' : ''}</div>
            <div class="curve-sim-sub">Max estimé (RPE 10)</div>
          </div>
          <div class="curve-sim-stat">
            <div class="curve-sim-val" id="sim-rpe8-reps">${simRpe8Reps !== null ? `${simRpe8Reps} reps` : '—'}</div>
            <div class="curve-sim-sub">Travail @ RPE 8</div>
          </div>
          <div class="curve-sim-stat">
            <div class="curve-sim-val" id="sim-pct-sys">${simPctSys} %</div>
            <div class="curve-sim-sub">1RM système</div>
          </div>
        </div>
      </div>
    </section>

    <!-- KPI 3: Load @ RPE 8 -->
    <section class="card">
      <div class="chart-card-head">
        <span class="chart-card-title">3. Charge normalisée @ RPE 8</span>
        <span class="chart-card-sub">Progrès sans aller à l’échec</span>
      </div>
      ${renderLoadAtRpe8Chart(history)}
    </section>

    <!-- KPI 4: ΔRPE Adherence & Fatigue -->
    <section class="card">
      <div class="chart-card-head">
        <span class="chart-card-title">4. Adhérence ΔRPE (10 dernières)</span>
        <span class="chart-card-sub">Zone verte = ±0,5 RPE</span>
      </div>
      ${renderDeltaRpeFatigueChart(history)}
    </section>

    <!-- KPI 5: Total Tonnage (Bodyweight + Added Load) -->
    <section class="card">
      <div class="chart-card-head">
        <span class="chart-card-title">5. Tonnage</span>
        <span class="chart-card-sub">Total PDC + lest par séance</span>
      </div>
      ${renderTonnageChart(history)}
    </section>

    <!-- Endurance Objectives Tracker -->
    <div class="section-title">Objectifs Répétitions (${esc(landmarksHeading)})</div>
    <section class="card">
      <div class="band-grid num">
        ${keyLoads
          .map(
            (k) => `
          <div class="band-row">
            <div>
              <div class="band-title">${esc(k.label)}</div>
              <div class="band-sub">Estimation courbe actuelle : ~${k.estNow} reps max</div>
            </div>
            <div class="band-right">
              <div class="band-val" style="color:var(--accent);">${k.bestReps} reps</div>
              <div class="band-delta ${k.status === 'validated' ? 'pos' : 'muted'}">${k.status === 'validated' ? 'Validé' : 'Réf. initiale'}</div>
            </div>
          </div>
        `
          )
          .join('')}
      </div>
    </section>
  `;

  // Live Interactive Simulator Bindings (buttery 60fps SVG crosshair + RPE 10 max calculation)
  const rangeEl = container.querySelector('#curve-sim-range');
  const loadValEl = container.querySelector('#sim-load-val');
  const maxRepsEl = container.querySelector('#sim-max-reps');
  const rpe8El = container.querySelector('#sim-rpe8-reps');
  const pctEl = container.querySelector('#sim-pct-sys');
  const vline = container.querySelector('#sim-vline');
  const hline = container.querySelector('#sim-hline');
  const dot = container.querySelector('#sim-dot');
  const halo = container.querySelector('#sim-halo');
  const geom = getLoadRepChartGeometry(profile);

  const syncSim = (rawVal) => {
    const kg = Math.max(0, Math.min(maxSimKg, roundToIncrement(Number(rawVal) || 0, inc, false)));
    lastSimLoadKg = kg;
    if (rangeEl) {
      rangeEl.value = kg;
      const pctTrack = maxSimKg > 0 ? (kg / maxSimKg) * 100 : 0;
      rangeEl.style.setProperty('--sim-pct', `${pctTrack}%`);
    }
    const maxR = predictRepsForLoad({
      addedKg: kg,
      targetRpe: 10,
      e1rmSystemKg: e1rmSys,
      bodyweightKg: bw,
      enduranceBias: profile.enduranceBias || 0
    });
    const rpe8R =
      maxR <= 2
        ? null
        : predictRepsForLoad({
            addedKg: kg,
            targetRpe: 8,
            e1rmSystemKg: e1rmSys,
            bodyweightKg: bw,
            enduranceBias: profile.enduranceBias || 0
          });
    const pctS = Math.round(((bw + kg) / e1rmSys) * 100);

    if (loadValEl) loadValEl.textContent = formatAddedKg(kg);
    if (maxRepsEl) maxRepsEl.textContent = `${maxR} rep${maxR > 1 ? 's' : ''}`;
    if (rpe8El) rpe8El.textContent = rpe8R !== null ? `${rpe8R} reps` : '—';
    if (pctEl) pctEl.textContent = `${pctS} %`;

    // Move live crosshair on SVG curve
    const sx = (geom.padL + ((Math.min(geom.maxReps, Math.max(1, maxR)) - 1) / Math.max(1, geom.maxReps - 1)) * geom.plotW).toFixed(1);
    const sy = (geom.padT + geom.plotH - (Math.max(0, Math.min(geom.maxKg, kg)) / geom.maxKg) * geom.plotH).toFixed(1);
    if (vline) {
      vline.setAttribute('x1', sx);
      vline.setAttribute('x2', sx);
      vline.setAttribute('y1', sy);
    }
    if (hline) {
      hline.setAttribute('y1', sy);
      hline.setAttribute('y2', sy);
      hline.setAttribute('x2', sx);
    }
    if (dot) {
      dot.setAttribute('cx', sx);
      dot.setAttribute('cy', sy);
    }
    if (halo) {
      halo.setAttribute('cx', sx);
      halo.setAttribute('cy', sy);
    }
  };

  syncSim(simLoadKg);
  rangeEl?.addEventListener('input', (e) => syncSim(e.target.value));
  container.querySelector('#sim-minus')?.addEventListener('click', () => syncSim(lastSimLoadKg - inc));
  container.querySelector('#sim-plus')?.addEventListener('click', () => syncSim(lastSimLoadKg + inc));
}
