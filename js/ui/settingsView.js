/**
 * ELITE PULL-UP COACH — Réglages, Mode Clair/Sombre iOS, Calibration & Sauvegarde
 */

import { store } from '../store.js';
import { timer } from '../timer.js';
import { formatKg, formatRpe } from '../engine/curve.js';

function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function renderSettingsView(container, { openModal, closeModal, showToast }) {
  const state = store.getState();
  const { profile, decisionLog } = state;
  const isDark = profile.theme === 'dark';

  container.innerHTML = `
    <header class="session-header">
      <div class="header-meta-row">
        <span class="meta-kicker">Préférences & Calibration</span>
      </div>
      <h1 class="page-title">Réglages</h1>
      <p class="page-subtitle">Apparence, profil athlète, affinage automatique et sauvegarde locale.</p>
    </header>

    <!-- iOS Grouped Appearance & Audio Card with Real iOS UISwitches -->
    <div class="section-title">Apparence & Son</div>
    <section class="ios-group">
      <div class="ios-group-row">
        <div>
          <div class="setting-lbl">Mode sombre</div>
          <div class="setting-sub">${isDark ? 'Verre nocturne activé' : 'Verre clair activé'}</div>
        </div>
        <button
          class="ios-switch"
          id="set-dark-mode"
          type="button"
          role="switch"
          aria-checked="${isDark ? 'true' : 'false'}"
          aria-label="Activer le mode sombre"
        >
          <span class="ios-knob"></span>
        </button>
      </div>

      <div class="ios-group-row">
        <div>
          <div class="setting-lbl">Bip du chronomètre</div>
          <div class="setting-sub">Signal 3-2-1 et fin de repos / EMOM</div>
        </div>
        <button
          class="ios-switch"
          id="set-sound"
          type="button"
          role="switch"
          aria-checked="${profile.restSoundEnabled ? 'true' : 'false'}"
          aria-label="Activer le bip du chronomètre"
        >
          <span class="ios-knob"></span>
        </button>
      </div>
    </section>

    <!-- Athlete Calibration Settings -->
    <div class="section-title">Profil & Matériel</div>
    <section class="ios-group">
      <div class="setting-row">
        <div>
          <div class="setting-lbl">Poids de corps (kg)</div>
          <div class="setting-sub">Base de la Charge Système Totale</div>
        </div>
        <input class="setting-input" id="set-bw" type="number" step="0.1" value="${profile.bodyweightKg}" />
      </div>

      <div class="setting-row">
        <div>
          <div class="setting-lbl">1RM lesté de référence (kg)</div>
          <div class="setting-sub">Charge système active : ${esc(formatKg(profile.workingE1rmSystemKg))}</div>
        </div>
        <input class="setting-input" id="set-1rm-added" type="number" step="0.5" value="${Math.round((profile.workingE1rmSystemKg - profile.bodyweightKg) * 10) / 10}" />
      </div>

      <div class="setting-row">
        <div>
          <div class="setting-lbl">Objectif 1RM lesté (kg)</div>
          <div class="setting-sub">Cap affiché sur tes graphiques</div>
        </div>
        <input class="setting-input" id="set-target" type="number" step="1.25" value="${profile.targetAdded1rmKg}" />
      </div>

      <div class="setting-row">
        <div>
          <div class="setting-lbl">Incrément disques (kg)</div>
          <div class="setting-sub">Arrondi strict des charges</div>
        </div>
        <input class="setting-input" id="set-inc" type="number" step="0.25" value="${profile.incrementKg}" />
      </div>
    </section>

    <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px;">
      <button class="btn-primary" id="btn-save-settings" type="button">Enregistrer le profil</button>
      <button class="btn-secondary" id="btn-recalibrate-profile" type="button">Recalibrer mon profil (ou séance test)</button>
    </div>

    <!-- Live Learned Fatigue & Back-Off Calibration -->
    <div class="section-title">Affinage Automatique Appris</div>
    <section class="ios-group">
      <div class="ios-group-row">
        <div>
          <div class="setting-lbl">Fatigue cumulée intra-séance</div>
          <div class="setting-sub">${profile.calibration?.fatigueSamples || 0} séance${(profile.calibration?.fatigueSamples || 0) > 1 ? 's' : ''} analysée${(profile.calibration?.fatigueSamples || 0) > 1 ? 's' : ''}</div>
        </div>
        <span class="num" style="font-weight:800;color:var(--accent);">−${((profile.calibration?.fatiguePerPriorSet ?? 0.009) * 100).toFixed(2).replace('.', ',')} % / sér.</span>
      </div>
      <div class="ios-group-row">
        <div>
          <div class="setting-lbl">Ajustement perso Back-Offs</div>
          <div class="setting-sub">${profile.calibration?.backoffSamples || 0} mesure${(profile.calibration?.backoffSamples || 0) > 1 ? 's' : ''} · base −4 %</div>
        </div>
        <span class="num" style="font-weight:800;color:var(--text);">${(profile.calibration?.backoffDropOffset ?? 0) >= 0 ? '+' : ''}${((profile.calibration?.backoffDropOffset ?? 0) * 100).toFixed(1).replace('.', ',')} %</span>
      </div>
      <div style="padding:10px 15px 13px;">
        <button class="add-extra-set-btn" id="btn-reset-cal" type="button">Remettre l’affinage fatigue par défaut</button>
      </div>
    </section>

    <!-- Backup & Restore -->
    <div class="section-title">Sauvegarde des Données (100 % Local)</div>
    <section class="card">
      <p style="margin:0 0 11px;font-size:12.5px;color:var(--text-2);">
        Tes séances restent stockées sur ton iPhone (100 % hors-ligne). Exporte un fichier JSON avant une réinstallation pour ne jamais rien perdre.
      </p>
      <div class="helper-timer-row" style="margin-bottom:8px;">
        <button class="btn-secondary" id="btn-export-json" type="button">Exporter JSON</button>
        <button class="btn-secondary" id="btn-import-json" type="button">Importer JSON</button>
      </div>
      <input type="file" id="file-import-json" accept="application/json" class="hidden" />
      <button class="add-extra-set-btn" id="btn-reset-all" type="button" style="color:var(--danger);border-color:var(--danger-border);">
        Réinitialiser le programme au départ
      </button>
    </section>

    <!-- Transparent Coach Decision Audit Log -->
    <div class="section-title">Journal des Décisions (${decisionLog.length})</div>
    <section>
      ${decisionLog
        .slice(0, 10)
        .map((d) => {
          const dateStr = new Date(d.dateIso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
          return `
            <div class="banner ${esc(d.decisionTone)}" style="margin-bottom:8px;">
              <div class="banner-head">
                <span class="banner-badge">${esc(d.decisionBadge)}</span>
                <span style="font-size:11px;color:var(--text-3);">${esc(dateStr)}</span>
              </div>
              <div class="banner-title">${esc(d.headline)}</div>
              <div class="banner-body">${esc(d.explanation)}</div>
              ${
                d.metricsSnapshot && d.sessionId !== 'INIT'
                  ? `<div style="margin-top:5px;font-size:11px;color:var(--text-3);" class="num">
                      ${esc(d.sessionTitle)} · ΔRPE ${d.metricsSnapshot.avgDeltaRpe >= 0 ? '+' : ''}${esc(formatRpe(d.metricsSnapshot.avgDeltaRpe))} · e1RM ${esc(formatKg(d.metricsSnapshot.e1rmAfterKg))}
                    </div>`
                  : ''
              }
            </div>
          `;
        })
        .join('')}
    </section>

    <!-- iPhone PWA Install Guide -->
    <div class="section-title">Installation sur iPhone</div>
    <section class="card" style="font-size:12.5px;color:var(--text-2);line-height:1.5;">
      <ol style="margin:0;padding-left:18px;">
        <li>Ouvre ton lien dans <strong>Safari</strong> sur iPhone.</li>
        <li>Touche <strong>Partager</strong> → <strong>« Sur l’écran d’accueil »</strong> → <strong>Ajouter</strong>.</li>
        <li>L’app s’ouvre en plein écran et fonctionne hors-ligne à la salle.</li>
      </ol>
    </section>
  `;

  // Native iOS Dark Mode Switch
  container.querySelector('#set-dark-mode').addEventListener('click', () => {
    const nextTheme = isDark ? 'light' : 'dark';
    store.updateProfile({ theme: nextTheme });
    showToast(nextTheme === 'dark' ? 'Mode sombre Kinetic Glass activé.' : 'Mode clair Kinetic Glass activé.');
  });

  // Native iOS Rest Sound Switch
  container.querySelector('#set-sound').addEventListener('click', () => {
    const next = !profile.restSoundEnabled;
    store.updateProfile({ restSoundEnabled: next });
    timer.setSoundEnabled(next);
    showToast(next ? 'Bip chrono activé.' : 'Bip chrono coupé.');
  });

  container.querySelector('#btn-save-settings').addEventListener('click', () => {
    const bw = parseFloat(container.querySelector('#set-bw').value);
    const added1rm = parseFloat(container.querySelector('#set-1rm-added').value);
    const target = parseFloat(container.querySelector('#set-target').value);
    const inc = parseFloat(container.querySelector('#set-inc').value);

    const patch = {};
    const finalBw = !Number.isNaN(bw) && bw >= 40 && bw <= 160 ? Math.round(bw * 10) / 10 : profile.bodyweightKg;
    patch.bodyweightKg = finalBw;
    if (!Number.isNaN(added1rm) && added1rm >= 5 && added1rm <= 140) {
      patch.workingE1rmSystemKg = Math.round((finalBw + added1rm) * 10) / 10;
    }
    if (!Number.isNaN(target) && target >= 10 && target <= 150) patch.targetAdded1rmKg = target;
    if (!Number.isNaN(inc) && inc >= 0.25 && inc <= 5) patch.incrementKg = inc;

    store.updateProfile(patch);
    showToast('Réglages enregistrés.');
  });

  container.querySelector('#btn-recalibrate-profile').addEventListener('click', () => {
    openModal(
      `
      <div class="modal-handle"></div>
      <h3 class="modal-title">Recalibrer ton profil ?</h3>
      <p class="modal-sub">Tu pourras ressaisir tes records de départ ou lancer une Séance Test guidée. Pense à exporter un JSON avant si tu veux conserver ton historique actuel.</p>
      <div class="modal-actions">
        <button class="btn-secondary" id="rec-cancel" type="button">Annuler</button>
        <button class="btn-primary" id="rec-go" type="button" style="flex:1.4;">Ouvrir la calibration</button>
      </div>
    `,
      (root) => {
        root.querySelector('#rec-cancel').addEventListener('click', closeModal);
        root.querySelector('#rec-go').addEventListener('click', () => {
          timer.stop();
          closeModal();
          store.openOnboardingFlow();
        });
      }
    );
  });

  container.querySelector('#btn-reset-cal')?.addEventListener('click', () => {
    store.resetCalibration();
    showToast('Affinage fatigue remis aux valeurs initiales (−0,90 %/série).');
  });

  container.querySelector('#btn-export-json').addEventListener('click', () => {
    const data = store.exportJson();
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `elite-pullup-coach-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Sauvegarde JSON téléchargée.');
  });

  const fileInput = container.querySelector('#file-import-json');
  container.querySelector('#btn-import-json').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      store.importJson(text);
      showToast('Sauvegarde restaurée avec succès.');
    } catch (err) {
      showToast(`Erreur d’import : ${err.message}`);
    }
  });

  container.querySelector('#btn-reset-all').addEventListener('click', () => {
    openModal(
      `
      <div class="modal-handle"></div>
      <h3 class="modal-title">Réinitialiser l’application ?</h3>
      <p class="modal-sub">Toutes les séances enregistrées seront effacées et le programme redémarrera à la Séance 1 (pense à exporter un JSON avant si besoin).</p>
      <div class="modal-actions">
        <button class="btn-secondary" id="rst-cancel" type="button">Annuler</button>
        <button class="btn-primary" id="rst-go" type="button" style="background:var(--danger);color:#fff;">Confirmer reset</button>
      </div>
    `,
      (root) => {
        root.querySelector('#rst-cancel').addEventListener('click', closeModal);
        root.querySelector('#rst-go').addEventListener('click', () => {
          timer.stop();
          store.resetAll();
          closeModal();
          showToast('Application réinitialisée.');
        });
      }
    );
  });
}
