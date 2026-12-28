/**
 * ELITE PULL-UP COACH — Records Matrix & Session History View
 */

import { store } from '../store.js';
import { formatAddedKg, formatKg, formatRpe, formatTonnageKg, predictRepsForLoad } from '../engine/curve.js';
import { getSessionAddedTonnageKg } from '../engine/autoregulation.js';

let activeSubTab = 'records'; // 'records' | 'history'

function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function renderHistoryView(container) {
  const state = store.getState();
  const { records, history, profile } = state;

  container.innerHTML = `
    <header class="session-header">
      <h1 class="page-title">Records & Historique</h1>
      <p class="page-subtitle">Distinction stricte entre records validés en prépa et références initiales.</p>
    </header>

    <div class="seg-control">
      <button class="seg-btn ${activeSubTab === 'records' ? 'active' : ''}" data-sub="records" type="button">
        Records (${records.length})
      </button>
      <button class="seg-btn ${activeSubTab === 'history' ? 'active' : ''}" data-sub="history" type="button">
        Historique (${history.length})
      </button>
    </div>

    ${activeSubTab === 'records' ? renderRecordsTable(records, profile) : renderSessionHistory(history)}
  `;

  container.querySelectorAll('[data-sub]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeSubTab = btn.dataset.sub;
      renderHistoryView(container);
    });
  });
}

function renderRecordsTable(records, profile) {
  const highlights = new Set([67.5, 65, 40, 30, 20, 0]);
  return `
    <div class="records-table num">
      ${records
        .map((r) => {
          const isKey = highlights.has(r.addedKg) || r.addedKg > 67.5;
          const estReps = predictRepsForLoad({
            addedKg: r.addedKg,
            targetRpe: 10,
            e1rmSystemKg: profile.workingE1rmSystemKg,
            bodyweightKg: profile.bodyweightKg,
            enduranceBias: profile.enduranceBias || 0
          });
          return `
            <div class="record-row ${isKey ? 'highlight' : ''}">
              <span class="rec-load">${esc(formatAddedKg(r.addedKg))}</span>
              <span class="rec-reps">${r.reps} rep${r.reps > 1 ? 's' : ''}</span>
              <span class="rec-note" title="${esc(r.note)}">${esc(r.note || r.date)}${estReps > r.reps ? ` · est. ${estReps}` : ''}</span>
              <span class="status-tag ${r.status === 'validated' ? 'validated' : 'historical'}">
                ${r.status === 'validated' ? 'Validé' : 'Réf.'}
              </span>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

function renderSessionHistory(history) {
  if (history.length === 0) {
    return `
      <div class="card" style="text-align:center;padding:28px 16px;">
        <div style="font-weight:700;margin-bottom:4px;">Aucune séance archivée pour l’instant</div>
        <div style="font-size:13px;color:var(--text-3);">Lance la Séance 1 depuis l’onglet Séance : chaque bloc, série, ΔRPE et décision du coach s’archivera automatiquement ici.</div>
      </div>
    `;
  }

  const reversed = [...history].reverse();
  return reversed
    .map((h) => {
      const dateStr = new Date(h.completedAt).toLocaleDateString('fr-FR', {
        weekday: 'short',
        day: '2-digit',
        month: 'short'
      });
      const m = h.metrics;
      const dec = h.coachDecision;
      const addedTonnage = getSessionAddedTonnageKg(h);
      return `
        <article class="history-card">
          <div class="history-head">
            <div>
              <div style="font-size:11px;font-weight:800;color:${h.blockColor || 'var(--accent)'};text-transform:uppercase;">
                M${h.macrocycle} · ${esc(h.blockCode)} · Cycle ${h.cycleInBlock} · ${esc(h.slot)}
              </div>
              <div class="history-title">${esc(h.title)}</div>
            </div>
            <div class="history-date">${esc(dateStr)}</div>
          </div>

          <div class="history-pills num">
            <span class="mini-pill" style="background:var(--accent-soft);color:var(--accent);font-weight:800;">Tonnage ${esc(formatTonnageKg(addedTonnage))}</span>
            <span class="mini-pill">PDC ${esc(formatKg(h.bodyweightKg))}</span>
            <span class="mini-pill">${m.totalSets} séries · ${m.totalReps} reps</span>
            <span class="mini-pill">ΔRPE ${m.avgDeltaRpe >= 0 ? '+' : ''}${esc(formatRpe(m.avgDeltaRpe))}</span>
            ${m.bestE1rmAddedKg !== null ? `<span class="mini-pill" style="color:var(--accent);">e1RM ${esc(formatAddedKg(m.bestE1rmAddedKg))}</span>` : ''}
            <span class="mini-pill">Fatigue ${h.checkin.fatigue}/10</span>
          </div>

          <div style="margin-top:9px;font-size:12px;color:var(--text-2);border-top:1px solid var(--border);padding-top:8px;">
            <strong style="color:var(--text);">${esc(dec.decisionBadge)} :</strong> ${esc(dec.headline)}
          </div>

          ${
            m.allSets && m.allSets.length > 0
              ? `
            <details style="margin-top:8px;font-size:12px;color:var(--text-3);">
              <summary style="cursor:pointer;font-weight:650;color:var(--text-2);">Détail des ${m.allSets.length} séries</summary>
              <div style="display:flex;flex-direction:column;gap:4px;margin-top:6px;" class="num">
                ${m.allSets
                  .map(
                    (s) => `
                  <div style="display:flex;justify-content:space-between;padding:4px 6px;background:var(--surface-2);border-radius:6px;">
                    <span>${esc(s.exerciseName)}</span>
                    <span style="color:var(--text);font-weight:650;">${esc(formatAddedKg(s.addedKg))} × ${s.reps} @ ${esc(formatRpe(s.rpe))}</span>
                  </div>
                `
                  )
                  .join('')}
              </div>
            </details>
          `
              : ''
          }
        </article>
      `;
    })
    .join('');
}
