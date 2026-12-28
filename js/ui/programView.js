/**
 * ELITE PULL-UP COACH — Program Roadmap View
 * Displays the 4-block Macrocycle (54 sequential sessions, calendar-free),
 * rationale for each block and session, and intentional session preview/jump.
 */

import { store } from '../store.js';
import { resolveSessionPrescriptions } from '../engine/program.js';
import { formatAddedKg, formatRpe } from '../engine/curve.js';
import { formatDuration } from '../timer.js';

let expandedBlockId = null;

function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function renderProgramView(container, { openModal, closeModal, showToast, switchTab }) {
  const state = store.getState();
  const macro = store.getMacrocycle(state.macrocycleNumber);
  const currentIdx = state.currentSessionIndex;
  const currentSession = macro.sessions[currentIdx];

  if (expandedBlockId === null) {
    expandedBlockId = currentSession.blockId;
  }

  const donePct = Math.round((currentIdx / macro.totalSessions) * 100);

  container.innerHTML = `
    <header class="session-header">
      <div class="header-meta-row">
        <span class="meta-kicker">
          <span class="block-dot" style="background:var(--accent)"></span>
          Macrocycle ${macro.macrocycleNumber} · File libre
        </span>
        <span class="quick-stat-pill num">${currentIdx}/${macro.totalSessions}</span>
      </div>
      <h1 class="page-title">Plan d’entraînement</h1>
      <p class="page-subtitle">4 Blocs progressifs · 54 séances séquentielles sans calendrier rigide.</p>

      <div style="margin-top:10px;">
        <div class="progress-track" style="margin-bottom:4px;">
          <div class="progress-fill" style="width:${donePct}%"></div>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--text-3);" class="num">
          <span>Avancement global</span>
          <span>${donePct} % (${macro.totalSessions - currentIdx} séances restantes)</span>
        </div>
      </div>
    </header>

    ${macro.blocks
      .map((block) => {
        const blockSessions = macro.sessions.filter((s) => s.blockId === block.id);
        const firstSeq = blockSessions[0].sequenceIndex;
        const lastSeq = blockSessions[blockSessions.length - 1].sequenceIndex;
        const isCurrentBlock = currentIdx >= firstSeq && currentIdx <= lastSeq;
        const isDoneBlock = currentIdx > lastSeq;
        const isOpen = expandedBlockId === block.id;

        // Group sessions by cycleInBlock
        const cycles = [];
        for (let c = 1; c <= block.cycles; c++) {
          cycles.push({
            cycle: c,
            isDeload: block.deloadCycle === c,
            sessions: blockSessions.filter((s) => s.cycleInBlock === c)
          });
        }

        return `
          <section class="block-card">
            <div class="block-card-head" data-toggle-block="${block.id}">
              <div>
                <div style="display:flex;align-items:center;gap:7px;margin-bottom:2px;">
                  <span class="block-dot" style="background:${block.color}"></span>
                  <span style="font-size:11px;font-weight:800;letter-spacing:0.05em;text-transform:uppercase;color:${block.color};">
                    Bloc ${block.id} · ${block.cycles} cycles (${blockSessions.length} séances)
                  </span>
                  ${isCurrentBlock ? '<span class="status-tag validated">En cours</span>' : ''}
                  ${isDoneBlock ? '<span class="status-tag historical">Terminé</span>' : ''}
                </div>
                <div style="font-size:15.5px;font-weight:750;">${esc(block.name)}</div>
              </div>
              <span style="color:var(--text-3);font-size:16px;">${isOpen ? '▾' : '▸'}</span>
            </div>

            ${
              isOpen
                ? `
              <div class="block-card-body">
                <p class="block-goal">${esc(block.goal)}</p>
                ${cycles
                  .map(
                    (cy) => `
                  <div class="cycle-row">
                    <div class="cycle-lbl">Cycle ${cy.cycle}/${block.cycles} ${cy.isDeload ? (block.id === 3 ? '· Affûtage & Test 1RM' : '· Deload actif') : block.id === 4 && cy.cycle === 4 ? '· Semaine Records' : ''}</div>
                    <div class="cycle-sessions">
                      ${cy.sessions
                        .map((s) => {
                          const isCurrent = s.sequenceIndex === currentIdx;
                          const isDone = s.sequenceIndex < currentIdx;
                          return `
                            <button
                              type="button"
                              class="prog-session-item ${isCurrent ? 'is-current' : ''} ${isDone ? 'is-done' : ''}"
                              data-inspect-idx="${s.sequenceIndex}"
                            >
                              <div style="display:flex;align-items:center;gap:9px;min-width:0;">
                                <span class="prog-slot">${isDone ? '✓' : esc(s.slot)}</span>
                                <div style="min-width:0;">
                                  <div style="font-size:13.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(s.title)}</div>
                                  <div style="font-size:11.5px;color:var(--text-3);">${s.exercises.length} blocs · #${s.sequenceNumber}</div>
                                </div>
                              </div>
                              <span style="font-size:12px;color:var(--text-3);">${isCurrent ? 'Active' : 'Voir ›'}</span>
                            </button>
                          `;
                        })
                        .join('')}
                    </div>
                  </div>
                `
                  )
                  .join('')}
              </div>
            `
                : ''
            }
          </section>
        `;
      })
      .join('')}
  `;

  container.querySelectorAll('[data-toggle-block]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = Number(el.dataset.toggleBlock);
      expandedBlockId = expandedBlockId === id ? null : id;
      renderProgramView(container, { openModal, closeModal, showToast, switchTab });
    });
  });

  container.querySelectorAll('[data-inspect-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.inspectIdx);
      const rawSession = macro.sessions[idx];
      const resolved = resolveSessionPrescriptions(rawSession, state.profile, state.profile.bodyweightKg, null, {});

      openModal(
        `
        <div class="modal-handle"></div>
        <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.05em;color:${resolved.blockColor};margin-bottom:4px;">
          ${esc(resolved.blockCode)} · Cycle ${resolved.cycleInBlock}/${resolved.totalCyclesInBlock} · Séance ${esc(resolved.slot)} (#${resolved.sequenceNumber})
        </div>
        <h3 class="modal-title">${esc(resolved.title)}</h3>
        <p class="modal-sub">${esc(resolved.physiologicalGoal)}</p>

        <div class="card-subtle" style="font-size:12.5px;color:var(--text-2);margin-bottom:12px;">
          <strong style="color:var(--text);">Justification :</strong> ${esc(resolved.rationale)}
        </div>

        <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px;">
          ${resolved.resolvedExercises
            .map(
              (ex) => `
            <div class="warmup-row" style="flex-direction:column;align-items:stretch;gap:3px;">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <strong style="font-size:13.5px;">${esc(ex.name)}</strong>
                <span class="num" style="color:var(--accent);font-weight:750;">${esc(formatAddedKg(ex.suggestedAddedKg))}</span>
              </div>
              <div class="num" style="font-size:12px;color:var(--text-2);">
                ${ex.isEmom ? esc(ex.repsLabel) : `${ex.effectiveSets} × ${esc(ex.repsLabel)}`} @ RPE ${esc(formatRpe(ex.effectiveRpe))} · Repos ${formatDuration(ex.restSec)}
              </div>
            </div>
          `
            )
            .join('')}
        </div>

        <div class="modal-actions">
          <button class="btn-secondary" id="insp-close" type="button">Fermer</button>
          ${
            idx !== currentIdx
              ? `<button class="btn-primary" id="insp-jump" type="button" style="flex:1.4;">Définir comme séance active</button>`
              : `<button class="btn-primary emerald" id="insp-go" type="button" style="flex:1.4;">Ouvrir cette séance</button>`
          }
        </div>
      `,
        (root) => {
          root.querySelector('#insp-close').addEventListener('click', closeModal);
          root.querySelector('#insp-go')?.addEventListener('click', () => {
            closeModal();
            switchTab('today');
          });
          root.querySelector('#insp-jump')?.addEventListener('click', () => {
            store.jumpToSessionIndex(idx);
            closeModal();
            showToast(`Séance active déplacée sur #${resolved.sequenceNumber} (${resolved.title}).`);
            switchTab('today');
          });
        }
      );
    });
  });
}
