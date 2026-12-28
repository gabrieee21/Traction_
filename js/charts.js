/**
 * ELITE PULL-UP COACH — Theme-Aware Crisp SVG Decision Charts
 * Uses CSS variables so Light & Pure OLED Dark themes sync instantaneously.
 */

import { predictAddedLoadKg, predictRepsForLoad, formatAddedKg, formatTonnageKg } from './engine/curve.js';
import { getSessionSystemTonnageKg } from './engine/autoregulation.js';

function esc(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function renderE1rmChart(history, profile) {
  const W = 340;
  const H = 175;
  const padL = 42;
  const padR = 14;
  const padT = 18;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const baseAdded = Math.round((profile.workingE1rmSystemKg - profile.bodyweightKg) * 10) / 10;
  const target = profile.targetAdded1rmKg || 80;

  const points = [{ label: 'Init', val: Math.min(baseAdded, 67.5) }];

  history.forEach((h, idx) => {
    const val = h.metrics?.bestE1rmAddedKg ?? (h.coachDecision?.metricsSnapshot?.e1rmAfterKg
      ? Math.round((h.coachDecision.metricsSnapshot.e1rmAfterKg - h.bodyweightKg) * 10) / 10
      : null);
    if (val !== null && val > 10) {
      points.push({ label: `S${idx + 1}`, val });
    }
  });

  if (points.length === 1) {
    points.push({ label: 'Actuel', val: baseAdded });
  }

  const vals = points.map((p) => p.val);
  const minY = Math.floor((Math.min(...vals, target - 20) - 3) / 5) * 5;
  const maxY = Math.ceil((Math.max(...vals, target) + 3) / 5) * 5;
  const yScale = (v) => padT + plotH - ((v - minY) / Math.max(1, maxY - minY)) * plotH;
  const xScale = (i) => padL + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);

  const pathD = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xScale(i).toFixed(1)} ${yScale(p.val).toFixed(1)}`)
    .join(' ');

  const areaD = `${pathD} L ${xScale(points.length - 1).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${xScale(0).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

  const targetY = yScale(target);
  const gridVals = [];
  for (let v = minY; v <= maxY; v += 5) gridVals.push(v);

  return `
    <svg viewBox="0 0 ${W} ${H}" class="kpi-svg" role="img" aria-label="Évolution e1RM vers +${target} kg">
      <defs>
        <linearGradient id="e1rmGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="var(--accent)" stop-opacity="0.0"/>
        </linearGradient>
      </defs>
      ${gridVals
        .map(
          (v) => `
        <line x1="${padL}" y1="${yScale(v).toFixed(1)}" x2="${W - padR}" y2="${yScale(v).toFixed(1)}" stroke="var(--chart-grid)" stroke-width="1"/>
        <text x="${padL - 6}" y="${(yScale(v) + 3.5).toFixed(1)}" text-anchor="end" fill="var(--text-3)" font-size="9.5" font-family="ui-monospace, SFMono-Regular, monospace">+${v}</text>
      `
        )
        .join('')}
      <line x1="${padL}" y1="${targetY.toFixed(1)}" x2="${W - padR}" y2="${targetY.toFixed(1)}" stroke="var(--emerald)" stroke-width="1.3" stroke-dasharray="4 3"/>
      <text x="${W - padR}" y="${(targetY - 4).toFixed(1)}" text-anchor="end" fill="var(--emerald)" font-size="9.5" font-weight="700">CAP +${target} kg</text>

      <path d="${areaD}" fill="url(#e1rmGrad)"/>
      <path d="${pathD}" fill="none" stroke="var(--accent)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      ${points
        .map(
          (p, i) => `
        <circle cx="${xScale(i).toFixed(1)}" cy="${yScale(p.val).toFixed(1)}" r="${i === points.length - 1 ? 4.2 : 3}" fill="${i === points.length - 1 ? 'var(--accent)' : 'var(--surface)'}" stroke="var(--accent)" stroke-width="2.2"/>
        ${
          i === 0 || i === points.length - 1 || points.length <= 6
            ? `<text x="${xScale(i).toFixed(1)}" y="${H - 7}" text-anchor="middle" fill="var(--text-3)" font-size="9">${esc(p.label)}</text>`
            : ''
        }
      `
        )
        .join('')}
    </svg>
  `;
}

export function getLoadRepChartGeometry(profile) {
  const W = 340;
  const H = 180;
  const padL = 42;
  const padR = 14;
  const padT = 14;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const added1rm = Math.max(5, profile.workingE1rmSystemKg - profile.bodyweightKg);
  const bwMax = predictRepsForLoad({
    addedKg: 0,
    targetRpe: 10,
    e1rmSystemKg: profile.workingE1rmSystemKg,
    bodyweightKg: profile.bodyweightKg,
    enduranceBias: profile.enduranceBias || 0
  });

  // Preserve Gabriel's exact axis bounds (maxReps=36, maxKg=80) while scaling cleanly for smaller profiles!
  const maxReps = added1rm >= 50 ? Math.max(36, Math.ceil((bwMax + 2) / 2) * 2) : Math.max(20, Math.ceil((bwMax + 3) / 5) * 5);
  const maxKg = added1rm >= 50
    ? Math.max(80, Math.ceil((added1rm + 5) / 10) * 10)
    : Math.max(20, Math.ceil((added1rm + 5) / 10) * 10);

  return { W, H, padL, padR, padT, padB, plotW, plotH, maxReps, maxKg };
}

export function renderLoadRepCurveChart(profile, records, highlightKg = null) {
  const { W, H, padL, padR, padT, padB, plotW, plotH, maxReps, maxKg } = getLoadRepChartGeometry(profile);

  const xScale = (r) => padL + ((Math.min(maxReps, Math.max(1, r)) - 1) / Math.max(1, maxReps - 1)) * plotW;
  const yScale = (kg) => padT + plotH - (Math.max(0, Math.min(maxKg, kg)) / maxKg) * plotH;

  const curvePts = [];
  for (let r = 1; r <= maxReps; r++) {
    const p = predictAddedLoadKg({
      reps: r,
      targetRpe: 10,
      e1rmSystemKg: profile.workingE1rmSystemKg,
      bodyweightKg: profile.bodyweightKg,
      incrementKg: 0.25,
      enduranceBias: profile.enduranceBias || 0
    });
    curvePts.push([r, p.addedKg]);
  }

  const curveD = curvePts
    .map(([r, kg], i) => `${i === 0 ? 'M' : 'L'} ${xScale(r).toFixed(1)} ${yScale(kg).toFixed(1)}`)
    .join(' ');

  const yStep = maxKg <= 30 ? 5 : maxKg <= 50 ? 10 : 20;
  const yTicks = [];
  for (let v = 0; v <= maxKg; v += yStep) yTicks.push(v);

  const xTicks = maxReps >= 34
    ? [1, 5, 10, 15, 20, 25, 34]
    : [1, 5, 10, 15, 20, maxReps].filter((v, i, a) => v <= maxReps && a.indexOf(v) === i);

  // Compute initial interactive crosshair coordinates if highlightKg is provided
  let simOverlay = '';
  if (highlightKg !== null && !Number.isNaN(highlightKg)) {
    const simReps = predictRepsForLoad({
      addedKg: highlightKg,
      targetRpe: 10,
      e1rmSystemKg: profile.workingE1rmSystemKg,
      bodyweightKg: profile.bodyweightKg,
      enduranceBias: profile.enduranceBias || 0
    });
    const sx = xScale(simReps).toFixed(1);
    const sy = yScale(highlightKg).toFixed(1);
    simOverlay = `
      <line id="sim-vline" x1="${sx}" y1="${sy}" x2="${sx}" y2="${(padT + plotH).toFixed(1)}" stroke="var(--accent)" stroke-width="1.2" stroke-dasharray="3 3" opacity="0.65"/>
      <line id="sim-hline" x1="${padL}" y1="${sy}" x2="${sx}" y2="${sy}" stroke="var(--accent)" stroke-width="1.2" stroke-dasharray="3 3" opacity="0.65"/>
      <circle id="sim-halo" cx="${sx}" cy="${sy}" r="9.5" fill="var(--accent)" opacity="0.18"/>
      <circle id="sim-dot" cx="${sx}" cy="${sy}" r="4.8" fill="var(--accent)" stroke="var(--well-btn)" stroke-width="2.2"/>
    `;
  }

  return `
    <svg viewBox="0 0 ${W} ${H}" class="kpi-svg" id="load-rep-svg" role="img" aria-label="Courbe Charge-Répétitions">
      ${yTicks
        .map(
          (v) => `
        <line x1="${padL}" y1="${yScale(v).toFixed(1)}" x2="${W - padR}" y2="${yScale(v).toFixed(1)}" stroke="var(--chart-grid)" stroke-width="1"/>
        <text x="${padL - 6}" y="${(yScale(v) + 3.5).toFixed(1)}" text-anchor="end" fill="var(--text-3)" font-size="9.5" font-family="ui-monospace, SFMono-Regular, monospace">${v === 0 ? 'PDC' : '+' + v}</text>
      `
        )
        .join('')}
      ${xTicks
        .map(
          (r) => `
        <text x="${xScale(r).toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="var(--text-3)" font-size="9">${r}r</text>
      `
        )
        .join('')}

      <path d="${curveD}" fill="none" stroke="var(--accent)" stroke-width="2.4" stroke-linecap="round"/>

      ${records
        .filter((rec) => rec.reps <= maxReps && rec.addedKg <= maxKg)
        .map((rec) => {
          const fill = rec.status === 'validated' ? 'var(--emerald)' : 'var(--text-3)';
          return `<circle cx="${xScale(rec.reps).toFixed(1)}" cy="${yScale(rec.addedKg).toFixed(1)}" r="${rec.status === 'validated' ? 4 : 2.8}" fill="${fill}" opacity="${rec.status === 'validated' ? 1 : 0.65}"/>`;
        })
        .join('')}

      ${simOverlay}
    </svg>
  `;
}

export function renderLoadAtRpe8Chart(history) {
  const bands = [
    { key: '1-3r', label: 'Lourd (1–3 reps)', color: 'var(--danger)' },
    { key: '4-6r', label: 'Force (4–6 reps)', color: 'var(--accent)' },
    { key: '7-10r', label: 'Sous-max (7–10 reps)', color: 'var(--emerald)' }
  ];

  const rows = bands.map((b) => {
    const series = history
      .map((h) => h.metrics?.loadAtRpe8Bands?.[b.key])
      .filter((v) => typeof v === 'number' && v > -100);
    const first = series.length > 0 ? series[0] : null;
    const latest = series.length > 0 ? series[series.length - 1] : null;
    const delta = first !== null && latest !== null && series.length > 1 ? Math.round((latest - first) * 10) / 10 : null;
    return { ...b, count: series.length, latest, delta };
  });

  return `
    <div class="band-grid">
      ${rows
        .map(
          (r) => `
        <div class="band-row">
          <div class="band-left">
            <span class="band-dot" style="background:${r.color}"></span>
            <div>
              <div class="band-title">${esc(r.label)}</div>
              <div class="band-sub">${r.count > 0 ? `${r.count} mesure${r.count > 1 ? 's' : ''}` : 'En attente de données'}</div>
            </div>
          </div>
          <div class="band-right">
            <div class="band-val">${r.latest !== null ? esc(formatAddedKg(r.latest)) : '—'}</div>
            ${
              r.delta !== null
                ? `<div class="band-delta ${r.delta >= 0 ? 'pos' : 'neg'}">${r.delta >= 0 ? '+' : ''}${String(r.delta).replace('.', ',')} kg</div>`
                : '<div class="band-delta muted">@ RPE 8</div>'
            }
          </div>
        </div>
      `
        )
        .join('')}
    </div>
  `;
}

export function renderDeltaRpeFatigueChart(history) {
  const recent = history.slice(-10);
  if (recent.length === 0) {
    return `<div class="empty-chart-note">Complète ta première séance pour activer le suivi ΔRPE & fatigue glissante.</div>`;
  }

  const W = 340;
  const H = 145;
  const padL = 36;
  const padR = 12;
  const padT = 16;
  const padB = 24;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const midY = padT + plotH / 2;
  const maxAbs = 2.0;
  const yScale = (d) => midY - (Math.max(-maxAbs, Math.min(maxAbs, d)) / maxAbs) * (plotH / 2);

  const barStep = plotW / Math.max(recent.length, 4);
  const barW = Math.min(22, barStep * 0.56);

  return `
    <svg viewBox="0 0 ${W} ${H}" class="kpi-svg" role="img" aria-label="Adhérence ΔRPE sur les dernières séances">
      <rect x="${padL}" y="${yScale(0.5).toFixed(1)}" width="${plotW}" height="${(yScale(-0.5) - yScale(0.5)).toFixed(1)}" fill="var(--emerald-soft)"/>
      <line x1="${padL}" y1="${midY.toFixed(1)}" x2="${W - padR}" y2="${midY.toFixed(1)}" stroke="var(--border-strong)" stroke-width="1"/>
      <text x="${padL - 5}" y="${(yScale(1.5) + 3).toFixed(1)}" text-anchor="end" fill="var(--text-3)" font-size="9">+1,5</text>
      <text x="${padL - 5}" y="${(midY + 3).toFixed(1)}" text-anchor="end" fill="var(--text-2)" font-size="9">0</text>
      <text x="${padL - 5}" y="${(yScale(-1.5) + 3).toFixed(1)}" text-anchor="end" fill="var(--text-3)" font-size="9">-1,5</text>

      ${recent
        .map((h, i) => {
          const d = h.metrics?.avgDeltaRpe ?? 0;
          const cx = padL + barStep * i + barStep / 2;
          const yVal = yScale(d);
          const yTop = Math.min(midY, yVal);
          const barH = Math.max(3, Math.abs(yVal - midY));
          const color =
            Math.abs(d) <= 0.5 ? 'var(--emerald)' : d >= 1.0 ? 'var(--danger)' : d > 0.5 ? 'var(--warn)' : 'var(--accent)';
          return `
          <rect x="${(cx - barW / 2).toFixed(1)}" y="${yTop.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="3.5" fill="${color}"/>
          <text x="${cx.toFixed(1)}" y="${H - 7}" text-anchor="middle" fill="var(--text-3)" font-size="8.5">${esc(h.blockCode)}${h.slot}</text>
        `;
        })
        .join('')}
    </svg>
  `;
}

/**
 * Total System Tonnage (Bodyweight + Added Load) curve across completed sessions.
 */
export function renderTonnageChart(history) {
  const points = history
    .map((h, idx) => ({
      label: `S${idx + 1}`,
      val: getSessionSystemTonnageKg(h)
    }))
    .filter((p) => p.val > 0);

  if (points.length === 0) {
    return `<div class="empty-chart-note">Complète ta première séance pour tracer la courbe de tonnage total (PDC + lest).</div>`;
  }

  const W = 340;
  const H = 165;
  const padL = 48;
  const padR = 14;
  const padT = 18;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const vals = points.map((p) => p.val);
  const rawMin = Math.min(...vals);
  const rawMax = Math.max(...vals);
  const span = Math.max(1000, rawMax - rawMin);
  const step = span > 8000 ? 2000 : span > 4000 ? 1000 : 500;
  const minY = Math.max(0, Math.floor((rawMin - step * 0.6) / step) * step);
  const maxY = Math.ceil((rawMax + step * 0.6) / step) * step;

  const yScale = (v) => padT + plotH - ((v - minY) / Math.max(1, maxY - minY)) * plotH;
  const xScale = (i) => padL + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);

  const pathD = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xScale(i).toFixed(1)} ${yScale(p.val).toFixed(1)}`)
    .join(' ');
  const areaD =
    points.length > 1
      ? `${pathD} L ${xScale(points.length - 1).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${xScale(0).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const gridVals = [];
  const tickCount = 3;
  for (let i = 0; i <= tickCount; i++) {
    gridVals.push(Math.round(minY + ((maxY - minY) * i) / tickCount));
  }

  const fmtAxis = (v) => (v >= 1000 ? `${(v / 1000).toFixed(1).replace('.0', '').replace('.', ',')}t` : `${v}`);
  const latest = points[points.length - 1];

  return `
    <svg viewBox="0 0 ${W} ${H}" class="kpi-svg" role="img" aria-label="Courbe de tonnage total par séance">
      <defs>
        <linearGradient id="tonnageGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--accent-2)" stop-opacity="0.24"/>
          <stop offset="100%" stop-color="var(--accent-2)" stop-opacity="0.0"/>
        </linearGradient>
      </defs>
      ${gridVals
        .map(
          (v) => `
        <line x1="${padL}" y1="${yScale(v).toFixed(1)}" x2="${W - padR}" y2="${yScale(v).toFixed(1)}" stroke="var(--chart-grid)" stroke-width="1"/>
        <text x="${padL - 6}" y="${(yScale(v) + 3.5).toFixed(1)}" text-anchor="end" fill="var(--text-3)" font-size="9.5" font-family="ui-monospace, SFMono-Regular, monospace">${fmtAxis(v)}</text>
      `
        )
        .join('')}

      ${areaD ? `<path d="${areaD}" fill="url(#tonnageGrad)"/>` : ''}
      ${points.length > 1 ? `<path d="${pathD}" fill="none" stroke="var(--accent)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
      ${points
        .map(
          (p, i) => `
        <circle cx="${xScale(i).toFixed(1)}" cy="${yScale(p.val).toFixed(1)}" r="${i === points.length - 1 ? 4.4 : 3}" fill="${i === points.length - 1 ? 'var(--accent)' : 'var(--surface)'}" stroke="var(--accent)" stroke-width="2.2"/>
        ${
          i === 0 || i === points.length - 1 || points.length <= 7
            ? `<text x="${xScale(i).toFixed(1)}" y="${H - 7}" text-anchor="middle" fill="var(--text-3)" font-size="9">${esc(p.label)}</text>`
            : ''
        }
      `
        )
        .join('')}
      <text x="${W - padR}" y="12" text-anchor="end" fill="var(--accent)" font-size="9.5" font-weight="700" font-family="ui-monospace, SFMono-Regular, monospace">Dernière : ${esc(formatTonnageKg(latest.val))}</text>
    </svg>
  `;
}
