/**
 * ELITE PULL-UP COACH — Adaptive Tier Templates (Foundations & Progression)
 *
 * Keeps the exact same 4-block / 18-cycle / 54-session philosophy and RPE autoregulation
 * while preventing the "Bodyweight Floor Trap" for athletes below 1.48× BW:
 *   - 'foundations' (< 1.25× BW, ~PDC to +18 kg): Multi-set weighted strength + high-density 1:00 / EMOM PDC volume.
 *   - 'progression' (1.25× – 1.47× BW, ~+20 to +35 kg): Real heavy multi-set work (3×3 / 4×2) + moderate weighted hypertrophy + non-redundant EMOM & 1:00 density.
 *   - 'elite' (>= 1.48× BW, ~+37.5 kg+): Handled untouched in program.js (zero change to elite programming).
 */

export function determineProgramTier(profile) {
  const bw = Number(profile?.bodyweightKg) || 78.5;
  const e1rmSys = Number(profile?.workingE1rmSystemKg) || 146.0;
  const ratio = e1rmSys / Math.max(40, bw);
  if (ratio < 1.25) return 'foundations';
  if (ratio < 1.48) return 'progression';
  return 'elite';
}

function mk({
  id,
  name,
  role,
  badge,
  sets,
  reps,
  repsLabel = null,
  targetRpe,
  restSec,
  cue,
  loadMode = 'rpe', // 'rpe' | 'systemPct' | 'backoffDrop' | 'addedPct' | 'benchmarkPct' | 'bodyweight' | 'emomAdaptive'
  systemPct = null,
  backoffDropPct = null,
  backoffSourceId = null,
  addedPct = null,
  benchmarkPct = null,
  bwRepFraction = null, // scales BW / EMOM reps dynamically from athlete's BW max
  isCluster = false,
  clusterSpec = null,
  isEmom = false,
  emomMinutes = null,
  isTest = false
}) {
  return {
    id,
    name,
    role,
    badge,
    sets,
    reps,
    repsLabel: repsLabel || `${reps}`,
    targetRpe,
    restSec,
    cue,
    loadMode,
    systemPct,
    backoffDropPct,
    backoffSourceId,
    addedPct,
    benchmarkPct,
    bwRepFraction,
    isCluster,
    clusterSpec,
    isEmom,
    emomMinutes,
    isTest
  };
}

/**
 * TIER 1 — FOUNDATIONS (< 1.25× BW, e.g. PDC to +18 kg)
 * Priority: Clean volume accumulation without bands + real multi-set weighted exposure + 1:00 / EMOM density.
 */
export function buildFoundationsCycleSessions(block, cycleInBlock, isDeload) {
  const sessions = [];

  // ==================== BLOCK 1: FONDATIONS FORCE & VOLUME ====================
  if (block.id === 1) {
    if (!isDeload) {
      const heavyPct = [0.50, 0.56, 0.62, 0.68][cycleInBlock - 1];
      const heavySets = cycleInBlock <= 2 ? 4 : 5;
      const heavyReps = cycleInBlock <= 2 ? 3 : 3;
      const lightPct = [0.30, 0.35, 0.40, 0.45][cycleInBlock - 1];
      const densitySets = [6, 6, 7, 8][cycleInBlock - 1];
      const emomMins = cycleInBlock <= 2 ? 10 : 12;

      sessions.push(
        {
          slot: 'A',
          type: 'HEAVY',
          title: 'Force Lestée & Volume PDC',
          physiologicalGoal: 'Accumuler de vraies séries lestées propres (4–5×3) puis bâtir une base solide au poids du corps.',
          rationale: `Cycle ${cycleInBlock}/4 : plusieurs séries lourdes maîtrisées pour apprendre à recruter sous charge, complétées par du volume strict au PDC sans échec.`,
          exercises: [
            mk({
              id: 'top_heavy',
              name: 'Tractions lestées — Force',
              role: 'TOP_SET',
              badge: `FORCE ${heavySets}×${heavyReps}`,
              sets: heavySets,
              reps: heavyReps,
              targetRpe: 8.0 + (cycleInBlock >= 3 ? 0.5 : 0),
              restSec: 180,
              loadMode: 'addedPct',
              addedPct: heavyPct,
              cue: 'Séries propres et explosives · Garde 1 à 2 reps de marge, 3:00 de repos.'
            }),
            mk({
              id: 'vol_bw',
              name: 'Tractions Poids de Corps — Volume',
              role: 'VOLUME',
              badge: 'VOLUME PDC',
              sets: 4,
              reps: 6,
              targetRpe: 8.0,
              restSec: 120,
              loadMode: 'bodyweight',
              bwRepFraction: 0.60,
              cue: 'Amplitude complète, départ bras tendus · Stoppe avec ~2 reps en réserve.'
            })
          ]
        },
        {
          slot: 'B',
          type: 'POWER_VOLUME',
          title: 'Hypertrophie & Densité 1:00',
          physiologicalGoal: 'Accumuler un fort volume musculaire propre grâce aux séries courtes à 1:00 de repos (zéro délesté).',
          rationale: `Cycle ${cycleInBlock}/4 : en enchaînant ${densitySets} séries courtes avec 1:00 de repos au PDC, tu cumules un gros volume sans jamais dégrader la technique.`,
          exercises: [
            mk({
              id: 'hyp_light',
              name: 'Tractions lestées — Hypertrophie',
              role: 'VOLUME',
              badge: 'HYPERTROPHIE',
              sets: 3,
              reps: 5,
              targetRpe: 8.0,
              restSec: 150,
              loadMode: 'addedPct',
              addedPct: lightPct,
              cue: 'Lest modéré maîtrisé · Contrôle la descente et accélère en montée.'
            }),
            mk({
              id: 'dens_1m',
              name: 'Tractions PDC — Densité (1:00)',
              role: 'ENDURANCE',
              badge: 'REPOS 1:00',
              sets: densitySets,
              reps: 4,
              targetRpe: 8.0,
              restSec: 60,
              loadMode: 'bodyweight',
              bwRepFraction: 0.40,
              cue: 'Chrono strict 1:00 entre chaque série · Vitesse franche, jamais d’échec sale.'
            })
          ]
        },
        {
          slot: 'C',
          type: 'ENDURANCE',
          title: 'Force Explosivité & EMOM PDC',
          physiologicalGoal: 'Rappel nerveux lesté (doubles propres) suivi d’un EMOM haute qualité au poids du corps.',
          rationale: `Cycle ${cycleInBlock}/4 : les doubles lestés maintiennent la force haute, puis l’EMOM ${emomMins} min accumule du volume technique sans fatigue excessive.`,
          exercises: [
            mk({
              id: 'anchor',
              name: 'Tractions lestées — Doubles Lourds',
              role: 'TOP_SET',
              badge: 'DOUBLES LOURDS',
              sets: 3,
              reps: 2,
              targetRpe: 8.0,
              restSec: 180,
              loadMode: 'addedPct',
              addedPct: Math.min(0.80, heavyPct + 0.14),
              cue: '2 reps très explosives · Accélération nette au passage mi-course.'
            }),
            mk({
              id: 'emom_density',
              name: `EMOM ${emomMins} min — Volume PDC`,
              role: 'EMOM',
              badge: `EMOM ${emomMins} MIN`,
              sets: 1,
              reps: emomMins * 3,
              repsLabel: `${emomMins}′ × 3`,
              targetRpe: 8.0,
              restSec: 60,
              loadMode: 'bodyweight',
              bwRepFraction: 0.30,
              isEmom: true,
              emomMinutes: emomMins,
              cue: 'Départ pile chaque minute · Évalue le RPE sur les 2–3 dernières minutes.'
            })
          ]
        }
      );
    } else {
      sessions.push(
        {
          slot: 'A',
          type: 'DELOAD',
          title: 'Deload — Rappel Lesté',
          physiologicalGoal: 'Dissiper la fatigue avant le Bloc 2 tout en gardant les sensations sous charge.',
          rationale: 'Volume divisé par 2, exécution facile et rapide.',
          exercises: [
            mk({ id: 'del_a1', name: 'Tractions lestées — Fluide', role: 'TOP_SET', badge: 'DELOAD', sets: 3, reps: 2, targetRpe: 6.5, restSec: 150, loadMode: 'addedPct', addedPct: 0.50, cue: 'Très rapide, 3+ reps de marge.' }),
            mk({ id: 'del_a2', name: 'Tractions PDC — Propre', role: 'BODYWEIGHT', badge: 'DELOAD PDC', sets: 2, reps: 5, targetRpe: 6.5, restSec: 120, loadMode: 'bodyweight', bwRepFraction: 0.50, cue: 'Zéro lutte.' })
          ]
        },
        {
          slot: 'B',
          type: 'DELOAD',
          title: 'Deload — Densité Légère',
          physiologicalGoal: 'Garder le rythme sans accumuler de fatigue.',
          rationale: '4 séries courtes et faciles.',
          exercises: [
            mk({ id: 'del_b1', name: 'Tractions PDC — Vitesse', role: 'BODYWEIGHT', badge: 'DELOAD', sets: 4, reps: 3, targetRpe: 6.0, restSec: 90, loadMode: 'bodyweight', bwRepFraction: 0.35, cue: 'Explosif et léger.' })
          ]
        },
        {
          slot: 'C',
          type: 'DELOAD',
          title: 'Deload — Récupération Active',
          physiologicalGoal: 'Arriver frais et surcompensé pour le Bloc 2.',
          rationale: 'Séance courte de fraîcheur.',
          exercises: [
            mk({ id: 'del_c1', name: 'Tractions PDC — Fluides', role: 'BODYWEIGHT', badge: 'DELOAD PDC', sets: 3, reps: 5, targetRpe: 6.0, restSec: 120, loadMode: 'bodyweight', bwRepFraction: 0.45, cue: 'Relâché et propre.' })
          ]
        }
      );
    }
  }

  // ==================== BLOCK 2: FORCE LOURDE & CONSOLIDATION ====================
  if (block.id === 2) {
    if (!isDeload) {
      const heavyPct = [0.68, 0.74, 0.80, 0.85][cycleInBlock - 1];
      const heavyReps = cycleInBlock <= 2 ? 3 : 2;
      const clusterPct = [0.62, 0.68, 0.74, 0.78][cycleInBlock - 1];

      sessions.push(
        {
          slot: 'A',
          type: 'HEAVY',
          title: heavyReps === 3 ? 'Force Lourde — Triples' : 'Force Lourde — Doubles',
          physiologicalGoal: 'Monter progressivement en charge sur la ceinture (4–5 séries de travail) pour pousser le 1RM.',
          rationale: `Cycle ${cycleInBlock}/4 du Bloc 2 : on élève l’intensité lestée avec des repos complets de 3:30.`,
          exercises: [
            mk({
              id: 'top_heavy',
              name: heavyReps === 3 ? 'Tractions lestées — Triples Lourds' : 'Tractions lestées — Doubles Lourds',
              role: 'TOP_SET',
              badge: `FORCE 4×${heavyReps}`,
              sets: 4,
              reps: heavyReps,
              targetRpe: 8.5,
              restSec: 210,
              loadMode: 'addedPct',
              addedPct: heavyPct,
              cue: 'Engagement maximal dès le départ · Repos complet 3:30.'
            }),
            mk({
              id: 'submax_heavy',
              name: 'Tractions lestées — Consolidation',
              role: 'VOLUME',
              badge: 'CONSOLIDATION',
              sets: 3,
              reps: 5,
              targetRpe: 8.0,
              restSec: 150,
              loadMode: 'addedPct',
              addedPct: Math.max(0.25, heavyPct - 0.28),
              cue: '5 reps propres, 2 reps en réserve.'
            })
          ]
        },
        {
          slot: 'B',
          type: 'POWER_VOLUME',
          title: 'Clusters Lourds (2+1) & Densité 1:00',
          physiologicalGoal: 'Développer la vitesse mi-course en clusters puis consolider le volume dorsal en densité courte.',
          rationale: `Cycle ${cycleInBlock}/4 : les clusters 2+1 (20 s intra-série) gardent la puissance haute sans grind.`,
          exercises: [
            mk({
              id: 'clusters_heavy',
              name: 'Tractions Clusters (2 + 1)',
              role: 'CLUSTER',
              badge: 'CLUSTERS 2+1',
              sets: 4,
              reps: 3,
              repsLabel: '2 + 1',
              targetRpe: 8.0,
              restSec: 180,
              loadMode: 'addedPct',
              addedPct: clusterPct,
              isCluster: true,
              clusterSpec: '2 reps · 20 s · 1 rep',
              cue: '2 reps explosives → pose 20 s → 1 rep explosive.'
            }),
            mk({
              id: 'dens_b2',
              name: 'Tractions PDC — Densité (1:00)',
              role: 'ENDURANCE',
              badge: 'REPOS 1:00',
              sets: 6,
              reps: 4,
              targetRpe: 8.0,
              restSec: 60,
              loadMode: 'bodyweight',
              bwRepFraction: 0.42,
              cue: '6 séries propres à 1:00 de repos · Rythme régulier.'
            })
          ]
        },
        {
          slot: 'C',
          type: 'ENDURANCE',
          title: 'EMOM Densité & Maintien Volume',
          physiologicalGoal: 'Construire la tolérance au volume sans parasiter la récupération nerveuse du lourd.',
          rationale: 'EMOM structuré + 2 séries modérées lestées : zéro doublon au même poids.',
          exercises: [
            mk({
              id: 'b2_emom',
              name: 'EMOM 10 min — Densité PDC',
              role: 'EMOM',
              badge: 'EMOM 10 MIN',
              sets: 1,
              reps: 30,
              repsLabel: '10′ × 3',
              targetRpe: 8.0,
              restSec: 60,
              loadMode: 'bodyweight',
              bwRepFraction: 0.34,
              isEmom: true,
              emomMinutes: 10,
              cue: 'Fluide et explosif sur les 6 premières minutes · RPE 8 sur la fin.'
            }),
            mk({
              id: 'b2_mod',
              name: 'Tractions lestées — Modéré',
              role: 'VOLUME',
              badge: 'VOLUME LESTÉ',
              sets: 3,
              reps: 5,
              targetRpe: 8.0,
              restSec: 150,
              loadMode: 'addedPct',
              addedPct: 0.35,
              cue: 'Séries propres avec un lest léger maîtrisé.'
            })
          ]
        }
      );
    } else {
      sessions.push(
        {
          slot: 'A',
          type: 'DELOAD',
          title: 'Deload — Transition Peaking',
          physiologicalGoal: 'Fraîcheur complète avant le Bloc 3.',
          rationale: 'Séance courte de décharge.',
          exercises: [
            mk({ id: 'd2_a', name: 'Tractions lestées — Doubles Rapides', role: 'TOP_SET', badge: 'DELOAD', sets: 3, reps: 2, targetRpe: 6.5, restSec: 180, loadMode: 'addedPct', addedPct: 0.65, cue: 'Explosif, zéro fatigue.' })
          ]
        },
        {
          slot: 'B',
          type: 'DELOAD',
          title: 'Deload — Vitesse PDC',
          physiologicalGoal: 'Conserver la vitesse sans fatigue.',
          rationale: '3 séries rapides.',
          exercises: [
            mk({ id: 'd2_b', name: 'Tractions PDC — Vitesse', role: 'SPEED', badge: 'VITESSE', sets: 3, reps: 4, targetRpe: 6.0, restSec: 120, loadMode: 'bodyweight', bwRepFraction: 0.38, cue: 'Vitesse maximale.' })
          ]
        },
        {
          slot: 'C',
          type: 'DELOAD',
          title: 'Deload — Fraîcheur',
          physiologicalGoal: 'Prêt pour le Peaking 1RM.',
          rationale: '2 séries légères.',
          exercises: [
            mk({ id: 'd2_c', name: 'Tractions PDC — Fluides', role: 'BODYWEIGHT', badge: 'DELOAD PDC', sets: 2, reps: 5, targetRpe: 6.0, restSec: 120, loadMode: 'bodyweight', bwRepFraction: 0.45, cue: 'Très facile.' })
          ]
        }
      );
    }
  }

  // ==================== BLOCK 3: PEAKING & TEST 1RM ====================
  if (block.id === 3) {
    if (cycleInBlock <= 3) {
      const peakPct = [0.85, 0.90, 0.95][cycleInBlock - 1];
      const peakRpe = [8.5, 9.0, 9.5][cycleInBlock - 1];
      sessions.push(
        {
          slot: 'A',
          type: 'PEAK_HEAVY',
          title: `Peaking 1RM — Singles @ RPE ${String(peakRpe).replace('.', ',')}`,
          physiologicalGoal: 'Monter proprement vers un nouveau record 1RM avec volume réduit.',
          rationale: `Cycle ${cycleInBlock}/3 de Peaking : singles propres puis doubles de consolidation.`,
          exercises: [
            mk({ id: 'peak_single', name: 'Tractions lestées — Peak Singles', role: 'TOP_SET', badge: 'SINGLES LOURDS', sets: cycleInBlock === 3 ? 2 : 3, reps: 1, targetRpe: peakRpe, restSec: 240, loadMode: 'addedPct', addedPct: peakPct, cue: 'Chaque single traité comme un essai officiel · Repos 4:00.' }),
            mk({ id: 'peak_back', name: 'Tractions lestées — Doubles', role: 'VOLUME', badge: 'CONSOLIDATION', sets: 2, reps: 2, targetRpe: 7.5, restSec: 180, loadMode: 'addedPct', addedPct: Math.max(0.45, peakPct - 0.25), cue: 'Rapides et propres.' })
          ]
        },
        {
          slot: 'B',
          type: 'SPEED',
          title: 'Explosivité & Volume Court',
          physiologicalGoal: 'Garder une vitesse de tirage maximale sans fatigue résiduelle.',
          rationale: 'Peu de séries, intention explosive à 100 %.',
          exercises: [
            mk({ id: 'peak_spd', name: 'Tractions lestées — Explosives', role: 'SPEED', badge: 'VITESSE', sets: 4, reps: 2, targetRpe: 6.5, restSec: 150, loadMode: 'addedPct', addedPct: 0.45, cue: 'Tire le plus vite possible jusqu’au menton.' }),
            mk({ id: 'peak_bw', name: 'Tractions PDC — Propres', role: 'BODYWEIGHT', badge: 'MAINTIEN PDC', sets: 2, reps: 5, targetRpe: 7.0, restSec: 120, loadMode: 'bodyweight', bwRepFraction: 0.50, cue: 'Fluide, 3 reps en réserve.' })
          ]
        },
        {
          slot: 'C',
          type: 'MAINTENANCE',
          title: 'Maintien Densité Légère',
          physiologicalGoal: 'Entretenir la capacité de reps sans fatiguer le SNC.',
          rationale: 'Densité maîtrisée à RPE 7.',
          exercises: [
            mk({ id: 'peak_d', name: 'Tractions PDC — Repos 1:00', role: 'ENDURANCE', badge: 'MAINTIEN 1:00', sets: 4, reps: 4, targetRpe: 7.0, restSec: 60, loadMode: 'bodyweight', bwRepFraction: 0.38, cue: 'Sortie fraîche pour la Séance A.' })
          ]
        }
      );
    } else {
      sessions.push(
        {
          slot: 'A',
          type: 'TAPER',
          title: 'Affûtage — Barre d’Ouverture',
          physiologicalGoal: 'Valider ta barre d’ouverture en confiance avant le Test 1RM.',
          rationale: 'Dernière charge lourde maîtrisée (~90 % 1RM).',
          exercises: [
            mk({ id: 'taper_opener', name: 'Tractions lestées — Ouverture 1RM', role: 'TOP_SET', badge: 'OUVERTURE', sets: 1, reps: 1, targetRpe: 8.0, restSec: 240, loadMode: 'systemPct', systemPct: 0.93, cue: 'Doit passer nettement avec marge.' }),
            mk({ id: 'taper_back', name: 'Tractions PDC — Vitesse', role: 'SPEED', badge: 'AFFÛTAGE', sets: 2, reps: 3, targetRpe: 6.0, restSec: 150, loadMode: 'bodyweight', bwRepFraction: 0.30, cue: 'Léger et rapide.' })
          ]
        },
        {
          slot: 'B',
          type: 'TAPER',
          title: 'Activation Nerveuse (Primer)',
          physiologicalGoal: 'Réveiller le système nerveux sans aucune fatigue avant le test.',
          rationale: 'Séance express de fraîcheur.',
          exercises: [
            mk({ id: 'taper_primer', name: 'Tractions PDC — Primer', role: 'SPEED', badge: 'PRIMER', sets: 3, reps: 2, targetRpe: 5.5, restSec: 150, loadMode: 'bodyweight', bwRepFraction: 0.25, cue: 'Vitesse maximale, zéro fatigue.' })
          ]
        },
        {
          slot: 'C',
          type: 'TEST_1RM',
          title: 'JOUR DE TEST — 1RM STRICT',
          physiologicalGoal: 'Valider ton nouveau maximum strict sur 3 essais calibrés (repos 5 min).',
          rationale: 'Tes nouveaux records recalibrent automatiquement le Macrocycle suivant.',
          exercises: [
            mk({ id: 'test_att1', name: 'Essai 1 — Sécurisation (96 %)', role: 'TEST_1RM', badge: 'ESSAI 1/3', sets: 1, reps: 1, targetRpe: 8.5, restSec: 300, loadMode: 'systemPct', systemPct: 0.96, isTest: true, cue: 'Barre d’entrée solide · Repos 5:00.' }),
            mk({ id: 'test_att2', name: 'Essai 2 — Record Visé (101,5 %)', role: 'TEST_1RM', badge: 'ESSAI 2/3 · PR', sets: 1, reps: 1, targetRpe: 9.5, restSec: 330, loadMode: 'systemPct', systemPct: 1.015, isTest: true, cue: 'Engagement total · Ajuste selon l’Essai 1.' }),
            mk({ id: 'test_att3', name: 'Essai 3 — Tentative Bonus (104 %)', role: 'TEST_1RM', badge: 'ESSAI 3/3 · BONUS', sets: 1, reps: 1, targetRpe: 10.0, restSec: 300, loadMode: 'systemPct', systemPct: 1.04, isTest: true, cue: 'Optionnel si l’Essai 2 passe proprement.' })
          ]
        }
      );
    }
  }

  // ==================== BLOCK 4: ENDURANCE & RECORDS PERSO ====================
  if (block.id === 4) {
    if (cycleInBlock <= 3) {
      sessions.push(
        {
          slot: 'A',
          type: 'ENDURANCE_HEAVY',
          title: 'Anchor Force & Séries Lestées',
          physiologicalGoal: 'Garder le 1RM frais puis pousser le nombre de reps sur ta charge repère.',
          rationale: `Cycle ${cycleInBlock}/3 du Bloc 4 : conversion de ta nouvelle force en répétitions.`,
          exercises: [
            mk({ id: 'b4_anchor', name: 'Tractions lestées — Anchor Force', role: 'ANCHOR', badge: 'ANCHOR FORCE', sets: 2, reps: 2, targetRpe: 7.5, restSec: 180, loadMode: 'addedPct', addedPct: 0.72, cue: '2 doubles rapides pour maintenir le 1RM.' }),
            mk({ id: 'b4_bench', name: 'Tractions lestées — Charge Repère', role: 'ENDURANCE', badge: 'CHARGE REPÈRE', sets: 3, reps: 6, targetRpe: 8.5, restSec: 150, loadMode: 'benchmarkPct', benchmarkPct: 0.45, cue: 'Vise des séries solides à ta charge repère · 1–2 RIR.' })
          ]
        },
        {
          slot: 'B',
          type: 'DENSITY',
          title: 'Haute Densité — EMOM & Repos 1 min',
          physiologicalGoal: 'Exploser ton plafond d’endurance musculaire au PDC.',
          rationale: 'EMOM structuré + rappel repos 1:00.',
          exercises: [
            mk({ id: 'b4_emom', name: 'EMOM 12 min — Densité PDC', role: 'EMOM', badge: 'EMOM 12 MIN', sets: 1, reps: 36, repsLabel: '12′ × 3', targetRpe: 8.5, restSec: 60, loadMode: 'bodyweight', bwRepFraction: 0.34, isEmom: true, emomMinutes: 12, cue: 'Cadence régulière du début à la fin.' }),
            mk({ id: 'b4_short', name: 'Tractions PDC — Repos Courts (1:00)', role: 'ENDURANCE', badge: 'REPOS 1:00', sets: 4, reps: 5, targetRpe: 8.5, restSec: 60, loadMode: 'bodyweight', bwRepFraction: 0.44, cue: 'Chrono strict 1:00 entre chaque série.' })
          ]
        },
        {
          slot: 'C',
          type: 'ENDURANCE',
          title: 'Séries Longues PDC',
          physiologicalGoal: 'Préparer ton nouveau record absolu au poids du corps.',
          rationale: 'Spécificité maximale en séries longues strictes.',
          exercises: [
            mk({ id: 'b4_bw_long', name: 'Tractions Poids de Corps — Longues', role: 'BODYWEIGHT', badge: 'OBJECTIF PDC', sets: 4, reps: 8, targetRpe: 8.5 + (cycleInBlock === 3 ? 0.5 : 0), restSec: 150, loadMode: 'bodyweight', bwRepFraction: 0.78, cue: 'Gestion respiratoire propre, amplitude stricte.' })
          ]
        }
      );
    } else {
      sessions.push(
        {
          slot: 'A',
          type: 'TEST_REP',
          title: 'RECORD DAY — Max Reps Lesté',
          physiologicalGoal: 'Valider ton nouveau record de répétitions sur ta charge repère.',
          rationale: 'Test officiel calibré sur ton niveau.',
          exercises: [
            mk({ id: 'rec_anchor', name: 'Activation Nerveuse', role: 'ANCHOR', badge: 'ACTIVATION', sets: 1, reps: 1, targetRpe: 7.0, restSec: 210, loadMode: 'addedPct', addedPct: 0.75, cue: '1 rep propre de potentiation.' }),
            mk({ id: 'rec_bench1', name: 'TEST MAX REPS — Charge Repère', role: 'TEST_REP', badge: 'RECORD LESTÉ', sets: 1, reps: 8, repsLabel: 'MAX', targetRpe: 10.0, restSec: 240, loadMode: 'benchmarkPct', benchmarkPct: 0.50, isTest: true, cue: 'Donne le maximum de répétitions strictes !' })
          ]
        },
        {
          slot: 'B',
          type: 'DELOAD',
          title: 'Récupération avant Record PDC',
          physiologicalGoal: 'Arriver 100 % frais pour le record au poids du corps.',
          rationale: '2 séries légères d’entretien.',
          exercises: [
            mk({ id: 'rec_prep', name: 'Tractions PDC — Activation', role: 'BODYWEIGHT', badge: 'FRAÎCHEUR', sets: 2, reps: 4, targetRpe: 6.0, restSec: 120, loadMode: 'bodyweight', bwRepFraction: 0.35, cue: 'Rapide et facile.' })
          ]
        },
        {
          slot: 'C',
          type: 'TEST_REP',
          title: 'RECORD DAY — Max Reps PDC Strict',
          physiologicalGoal: 'Valider ton nouveau record absolu au poids du corps avant le Macrocycle suivant.',
          rationale: 'Clôture du Macrocycle : tes nouvelles perfs recalibrent automatiquement la suite.',
          exercises: [
            mk({ id: 'rec_bw', name: 'TEST MAX REPS — Poids de Corps', role: 'TEST_REP', badge: 'RECORD PDC', sets: 1, reps: 15, repsLabel: 'MAX', targetRpe: 10.0, restSec: 180, loadMode: 'bodyweight', isTest: true, cue: 'Objectif : battre ton record strict au poids du corps !' })
          ]
        }
      );
    }
  }

  return sessions;
}

/**
 * TIER 2 — PROGRESSION (1.25× – 1.47× BW, e.g. +20 kg to +35 kg)
 * Priority: Multi-set heavy work (3×3 / 4×2) + solid weighted hypertrophy + non-redundant EMOM & 1:00 density.
 */
export function buildProgressionCycleSessions(block, cycleInBlock, isDeload) {
  const sessions = [];

  // ==================== BLOCK 1: FORCE & HYPERTROPHIE ====================
  if (block.id === 1) {
    if (!isDeload) {
      const heavySets = cycleInBlock <= 2 ? 3 : 4;
      const heavyReps = cycleInBlock <= 2 ? 3 : 2;
      const heavyRpe = [8.0, 8.5, 8.5, 9.0][cycleInBlock - 1];
      const backReps = cycleInBlock <= 2 ? 6 : 5;
      const clusterPct = [0.855, 0.865, 0.875, 0.885][cycleInBlock - 1];
      const hypReps = cycleInBlock <= 2 ? 8 : 7;
      const useEmom = cycleInBlock === 1 || cycleInBlock === 3;

      sessions.push(
        {
          slot: 'A',
          type: 'HEAVY',
          title: 'Force Lourde & Back-Offs',
          physiologicalGoal: 'Vraies séries de travail lourdes (3–4 séries) + back-offs lestés + finition propre au PDC.',
          rationale: `Cycle ${cycleInBlock}/4 : ${heavySets} séries lourdes de ${heavyReps} reps pour bâtir de la vraie force neurale, suivies de back-offs lestés à −6 % système.`,
          exercises: [
            mk({
              id: 'top_heavy',
              name: 'Tractions lestées — Force Lourde',
              role: 'TOP_SET',
              badge: `FORCE ${heavySets}×${heavyReps}`,
              sets: heavySets,
              reps: heavyReps,
              targetRpe: heavyRpe,
              restSec: 210,
              loadMode: 'rpe',
              cue: 'Intention explosive dès le départ · Repos complets 3:30 pour garder la même vitesse.'
            }),
            mk({
              id: 'backoffs',
              name: 'Tractions lestées — Back-Offs',
              role: 'BACKOFF',
              badge: 'BACK-OFF −6 % SYS',
              sets: 3,
              reps: backReps,
              targetRpe: 8.0,
              restSec: 150,
              loadMode: 'backoffDrop',
              backoffDropPct: 0.06,
              backoffSourceId: 'top_heavy',
              cue: 'Calculé automatiquement à −6 % système de tes séries lourdes · Qualité identique sur chaque série.'
            }),
            mk({
              id: 'fin_bw',
              name: 'Tractions PDC — Finition Propre',
              role: 'BODYWEIGHT',
              badge: 'FINITION PDC',
              sets: 2,
              reps: 10,
              targetRpe: 8.0,
              restSec: 120,
              loadMode: 'bodyweight',
              bwRepFraction: 0.65,
              cue: 'Amplitude complète, stoppe avec ~2 reps en réserve.'
            })
          ]
        },
        {
          slot: 'B',
          type: 'POWER_VOLUME',
          title: 'Clusters Mi-Course & Densité 1:00',
          physiologicalGoal: 'Puissance explosive en clusters (2+2) + hypertrophie lestée + finition densité 1:00 au PDC.',
          rationale: `Cycle ${cycleInBlock}/4 : 3 stimuli complémentaires sans jamais empiler deux blocs identiques au même poids.`,
          exercises: [
            mk({
              id: 'clusters_mid',
              name: 'Tractions Clusters (2 + 2)',
              role: 'CLUSTER',
              badge: `CLUSTERS ${Math.round(clusterPct * 1000) / 10} %`,
              sets: 4,
              reps: 4,
              repsLabel: '2 + 2',
              targetRpe: 7.5 + (cycleInBlock >= 3 ? 0.5 : 0),
              restSec: 180,
              loadMode: 'systemPct',
              systemPct: clusterPct,
              isCluster: true,
              clusterSpec: '2 reps · 20 s · 2 reps',
              cue: '2 reps explosives → pose 20 s → 2 reps explosives.'
            }),
            mk({
              id: 'hyp_main',
              name: 'Tractions lestées — Hypertrophie',
              role: 'VOLUME',
              badge: `HYPERTROPHIE ${hypReps} REPS`,
              sets: 3,
              reps: hypReps,
              targetRpe: 8.0,
              restSec: 150,
              loadMode: 'rpe',
              cue: 'Rythme contrôlé, tension mécanique propre (~2 RIR).'
            }),
            mk({
              id: 'dens_fin',
              name: 'Tractions PDC — Densité (1:00)',
              role: 'ENDURANCE',
              badge: 'REPOS 1:00',
              sets: 5,
              reps: 6,
              targetRpe: 8.0,
              restSec: 60,
              loadMode: 'bodyweight',
              bwRepFraction: 0.38,
              cue: 'Chrono strict 1:00 · Volume dense sans aller à l’échec.'
            })
          ]
        },
        {
          slot: 'C',
          type: 'ENDURANCE',
          title: useEmom ? 'Force Explosive & EMOM Densité' : 'Force Explosive & Volume Endurance',
          physiologicalGoal: 'Maintenir une vraie intensité lourde (3×2) puis développer la capacité de répétitions sans doublon de charge.',
          rationale: useEmom
            ? '3 doubles lourds explosifs, un EMOM adapté à ton niveau, puis un rappel lesté modéré (zéro doublon PDC).'
            : '3 doubles lourds, séries d’hypertrophie lestée puis séries longues au PDC.',
          exercises: useEmom
            ? [
                mk({
                  id: 'anchor',
                  name: 'Tractions lestées — Doubles Lourds',
                  role: 'TOP_SET',
                  badge: 'DOUBLES 3×2',
                  sets: 3,
                  reps: 2,
                  targetRpe: 8.0,
                  restSec: 180,
                  loadMode: 'rpe',
                  cue: '3 séries de 2 reps très explosives · Vrai travail de force.'
                }),
                mk({
                  id: 'emom_density',
                  name: 'EMOM 10 min — Densité',
                  role: 'EMOM',
                  badge: 'EMOM 10 MIN',
                  sets: 1,
                  reps: 40,
                  repsLabel: '10′ × 4',
                  targetRpe: 8.0,
                  restSec: 60,
                  loadMode: 'emomAdaptive',
                  systemPct: 0.77,
                  bwRepFraction: 0.28,
                  isEmom: true,
                  emomMinutes: 10,
                  cue: 'Départ pile chaque minute · Évalue le RPE sur les 2–3 dernières minutes.'
                }),
                mk({
                  id: 'post_emom_vol',
                  name: 'Tractions lestées — Volume Modéré',
                  role: 'VOLUME',
                  badge: 'LESTÉ 6 REPS',
                  sets: 2,
                  reps: 6,
                  targetRpe: 8.0,
                  restSec: 150,
                  loadMode: 'rpe',
                  cue: '2 séries lestées propres pour compléter le volume sans répéter le PDC.'
                })
              ]
            : [
                mk({
                  id: 'anchor',
                  name: 'Tractions lestées — Doubles Lourds',
                  role: 'TOP_SET',
                  badge: 'DOUBLES 3×2',
                  sets: 3,
                  reps: 2,
                  targetRpe: 8.0,
                  restSec: 180,
                  loadMode: 'rpe',
                  cue: '2 reps très rapides et propres · Repos 3:00.'
                }),
                mk({
                  id: 'endur_bench',
                  name: 'Tractions lestées — Endurance',
                  role: 'ENDURANCE',
                  badge: 'ENDURANCE LESTÉE',
                  sets: 3,
                  reps: 9,
                  targetRpe: 8.0,
                  restSec: 135,
                  loadMode: 'rpe',
                  cue: 'Rythme fluide et régulier · ~2 reps en réserve.'
                }),
                mk({
                  id: 'bw_endur',
                  name: 'Tractions Poids de Corps',
                  role: 'BODYWEIGHT',
                  badge: 'ENDURANCE PDC',
                  sets: 3,
                  reps: 12,
                  targetRpe: 8.0,
                  restSec: 120,
                  loadMode: 'bodyweight',
                  bwRepFraction: 0.72,
                  cue: 'Séries propres au PDC · Pas d’échec sale.'
                })
              ]
        }
      );
    } else {
      sessions.push(
        {
          slot: 'A',
          type: 'DELOAD',
          title: 'Deload — Rappel Nerveux',
          physiologicalGoal: 'Dissiper la fatigue avant le Bloc 2.',
          rationale: 'Volume réduit de moitié, charge fluide.',
          exercises: [
            mk({ id: 'deload_top', name: 'Tractions lestées — Rappel', role: 'TOP_SET', badge: 'DELOAD', sets: 2, reps: 2, targetRpe: 7.0, restSec: 180, loadMode: 'rpe', cue: 'Rapide et facile.' }),
            mk({ id: 'deload_back', name: 'Tractions lestées — Léger', role: 'VOLUME', badge: 'DELOAD', sets: 2, reps: 5, targetRpe: 6.5, restSec: 150, loadMode: 'backoffDrop', backoffDropPct: 0.08, backoffSourceId: 'deload_top', cue: 'Très fluide.' })
          ]
        },
        {
          slot: 'B',
          type: 'DELOAD',
          title: 'Deload — Vitesse Sous-Max',
          physiologicalGoal: 'Entretenir la vitesse sans fatigue.',
          rationale: 'Séance courte de fraîcheur.',
          exercises: [
            mk({ id: 'deload_speed', name: 'Tractions Clusters Rapides (2+1)', role: 'CLUSTER', badge: 'VITESSE', sets: 3, reps: 3, repsLabel: '2 + 1', targetRpe: 6.5, restSec: 150, loadMode: 'systemPct', systemPct: 0.82, isCluster: true, clusterSpec: '2 reps · 20 s · 1 rep', cue: 'Explosif, loin de l’échec.' })
          ]
        },
        {
          slot: 'C',
          type: 'DELOAD',
          title: 'Deload — Endurance Légère',
          physiologicalGoal: 'Arriver frais pour le Bloc 2.',
          rationale: '3 séries faciles au PDC.',
          exercises: [
            mk({ id: 'deload_bw', name: 'Tractions Poids de Corps', role: 'BODYWEIGHT', badge: 'DELOAD PDC', sets: 3, reps: 8, targetRpe: 6.5, restSec: 120, loadMode: 'bodyweight', bwRepFraction: 0.55, cue: 'Récupération active.' })
          ]
        }
      );
    }
  }

  // ==================== BLOCK 2: FORCE SPÉCIFIQUE ====================
  if (block.id === 2) {
    if (!isDeload) {
      const topReps = cycleInBlock <= 2 ? 2 : 1;
      const topSets = cycleInBlock <= 2 ? 3 : 2;
      const topRpe = [8.5, 9.0, 8.5, 9.0][cycleInBlock - 1];
      const clusterPct = [0.89, 0.90, 0.91, 0.92][cycleInBlock - 1];

      sessions.push(
        {
          slot: 'A',
          type: 'HEAVY',
          title: topReps === 2 ? 'Force Max — Doubles Lourds' : 'Force Max — Singles Lourds',
          physiologicalGoal: 'Surcharge neurale spécifique (90–95 % système) + back-offs solides.',
          rationale: `Cycle ${cycleInBlock}/4 du Bloc 2 : vraie exposition aux charges très lourdes pour franchir un cap sur le 1RM.`,
          exercises: [
            mk({ id: 'top_heavy', name: topReps === 2 ? 'Tractions lestées — Doubles Lourds' : 'Tractions lestées — Singles Lourds', role: 'TOP_SET', badge: topReps === 2 ? `DOUBLES ${topSets}×2` : `SINGLES ${topSets}×1`, sets: topSets, reps: topReps, targetRpe: topRpe, restSec: 240, loadMode: 'rpe', cue: 'Engagement maximal sur le passage mi-course · Repos 4:00.' }),
            mk({ id: 'backoffs', name: 'Tractions lestées — Back-Offs', role: 'BACKOFF', badge: 'BACK-OFF −5 % SYS', sets: 3, reps: topReps === 2 ? 4 : 3, targetRpe: 8.0, restSec: 210, loadMode: 'backoffDrop', backoffDropPct: 0.05, backoffSourceId: 'top_heavy', cue: 'Qualité explosive sur chaque série.' }),
            mk({ id: 'submax_heavy', name: 'Tractions lestées — Volume Force', role: 'VOLUME', badge: 'FORCE 6 REPS', sets: 2, reps: 6, targetRpe: 8.0, restSec: 150, loadMode: 'rpe', cue: 'Propre, 2 reps en réserve.' })
          ]
        },
        {
          slot: 'B',
          type: 'POWER_VOLUME',
          title: 'Clusters Lourds (1+1+1) & Consolidation',
          physiologicalGoal: 'Puissance maximale à 89–92 % système sans dégradation de vitesse.',
          rationale: `Cycle ${cycleInBlock}/4 : clusters de singles rapides + consolidation 6–7 reps lestées.`,
          exercises: [
            mk({ id: 'clusters_heavy', name: 'Tractions Clusters Lourds (1+1+1)', role: 'CLUSTER', badge: `CLUSTERS ${Math.round(clusterPct * 100)} %`, sets: 4, reps: 3, repsLabel: '1 + 1 + 1', targetRpe: 8.0, restSec: 210, loadMode: 'systemPct', systemPct: clusterPct, isCluster: true, clusterSpec: '1 rep · 20 s · 1 rep · 20 s · 1 rep', cue: 'Chaque rep traitée comme un essai explosif.' }),
            mk({ id: 'vol_cons', name: 'Tractions lestées — Consolidation', role: 'VOLUME', badge: 'CONSOLIDATION 6–7', sets: 3, reps: cycleInBlock <= 2 ? 7 : 6, targetRpe: 8.0, restSec: 165, loadMode: 'rpe', cue: 'Tension mécanique propre, ~2 RIR.' })
          ]
        },
        {
          slot: 'C',
          type: 'ENDURANCE',
          title: 'Maintien Hypertrophie & Densité 1:00',
          physiologicalGoal: 'Conserver le volume et l’endurance sans parasiter la récupération nerveuse.',
          rationale: 'Charge modérée lestée + densité 1:00 au PDC : efficace et sans fatigue résiduelle.',
          exercises: [
            mk({ id: 'maint_w', name: 'Tractions lestées — Modéré', role: 'ENDURANCE', badge: 'MAINTIEN LESTÉ', sets: 3, reps: 8, targetRpe: 8.0, restSec: 150, loadMode: 'rpe', cue: 'Propre et fluide, 2 RIR.' }),
            mk({ id: 'maint_d', name: 'Tractions PDC — Densité (1:00)', role: 'BODYWEIGHT', badge: 'REPOS 1:00', sets: 5, reps: 6, targetRpe: 8.0, restSec: 60, loadMode: 'bodyweight', bwRepFraction: 0.40, cue: 'Chrono strict 1:00 · Rythme net.' })
          ]
        }
      );
    } else {
      sessions.push(
        {
          slot: 'A',
          type: 'DELOAD',
          title: 'Deload — Transition Peaking',
          physiologicalGoal: 'Fraîcheur neurale avant le Bloc 3.',
          rationale: 'Décharge rapide et explosive.',
          exercises: [
            mk({ id: 'deload_top2', name: 'Tractions lestées — Single Rapide', role: 'TOP_SET', badge: 'DELOAD', sets: 2, reps: 1, targetRpe: 7.0, restSec: 210, loadMode: 'rpe', cue: 'Très rapide, zéro grind.' }),
            mk({ id: 'deload_b2', name: 'Tractions lestées — Doubles', role: 'VOLUME', badge: 'DELOAD', sets: 2, reps: 2, targetRpe: 6.5, restSec: 150, loadMode: 'backoffDrop', backoffDropPct: 0.10, backoffSourceId: 'deload_top2', cue: 'Explosif.' })
          ]
        },
        {
          slot: 'B',
          type: 'DELOAD',
          title: 'Deload — Vitesse',
          physiologicalGoal: 'Conserver la vitesse sans volume fatigant.',
          rationale: '3 séries rapides.',
          exercises: [
            mk({ id: 'deload_v2', name: 'Tractions Vitesse', role: 'SPEED', badge: 'VITESSE 82 %', sets: 3, reps: 2, targetRpe: 6.0, restSec: 150, loadMode: 'systemPct', systemPct: 0.82, cue: 'Accélération maximale.' })
          ]
        },
        {
          slot: 'C',
          type: 'DELOAD',
          title: 'Deload — Rappel PDC',
          physiologicalGoal: 'Arriver frais au Peaking.',
          rationale: '2 séries légères.',
          exercises: [
            mk({ id: 'deload_bw2', name: 'Tractions PDC', role: 'BODYWEIGHT', badge: 'DELOAD PDC', sets: 2, reps: 8, targetRpe: 6.0, restSec: 120, loadMode: 'bodyweight', bwRepFraction: 0.50, cue: 'Relâché et frais.' })
          ]
        }
      );
    }
  }

  // ==================== BLOCK 3: PEAKING 1RM ====================
  if (block.id === 3) {
    if (cycleInBlock <= 3) {
      const peakRpe = [8.5, 9.0, 9.5][cycleInBlock - 1];
      sessions.push(
        {
          slot: 'A',
          type: 'PEAK_HEAVY',
          title: `Peaking 1RM — Single @ RPE ${String(peakRpe).replace('.', ',')}`,
          physiologicalGoal: 'Montée spécifique vers le 1RM réel avec volume décroissant.',
          rationale: `Cycle ${cycleInBlock}/3 de Peaking : singles lourds puis doubles explosifs.`,
          exercises: [
            mk({ id: 'peak_single', name: 'Tractions lestées — Peak Single', role: 'TOP_SET', badge: `SINGLE RPE ${String(peakRpe).replace('.', ',')}`, sets: cycleInBlock === 1 ? 2 : 1, reps: 1, targetRpe: peakRpe, restSec: 270, loadMode: 'rpe', cue: 'Traite ce single comme un essai officiel · Repos 4:30.' }),
            mk({ id: 'peak_back', name: 'Tractions lestées — Back-Offs', role: 'BACKOFF', badge: 'BACK-OFF −5 % SYS', sets: cycleInBlock === 3 ? 2 : 3, reps: 2, targetRpe: 8.0, restSec: 240, loadMode: 'backoffDrop', backoffDropPct: 0.05, backoffSourceId: 'peak_single', cue: 'Doubles lourds explosifs.' })
          ]
        },
        {
          slot: 'B',
          type: 'SPEED',
          title: 'Vitesse Lourde & Explosivité',
          physiologicalGoal: 'Vitesse de tirage maximale sans fatigue.',
          rationale: 'Peaking = intensité + vitesse, volume bas.',
          exercises: [
            mk({ id: 'peak_speed', name: 'Tractions Explosives', role: 'SPEED', badge: 'VITESSE 84 %', sets: 4, reps: 2, targetRpe: 6.5, restSec: 180, loadMode: 'systemPct', systemPct: 0.84, cue: 'Intention maximale, zéro grind.' }),
            mk({ id: 'peak_sub', name: 'Tractions lestées — Consolidation', role: 'VOLUME', badge: 'PROPRE', sets: 2, reps: 5, targetRpe: 7.0, restSec: 150, loadMode: 'rpe', cue: 'Fluide, 3 RIR.' })
          ]
        },
        {
          slot: 'C',
          type: 'MAINTENANCE',
          title: 'Maintien Sous-Max Léger',
          physiologicalGoal: 'Garder le tonus musculaire sans fatigue.',
          rationale: 'Volume court à RPE 7.',
          exercises: [
            mk({ id: 'peak_m1', name: 'Tractions lestées — Léger', role: 'ENDURANCE', badge: 'MAINTIEN', sets: 2, reps: 7, targetRpe: 7.0, restSec: 150, loadMode: 'rpe', cue: 'Rapide et facile.' }),
            mk({ id: 'peak_m2', name: 'Tractions PDC — Propres', role: 'BODYWEIGHT', badge: 'MAINTIEN PDC', sets: 2, reps: 8, targetRpe: 7.0, restSec: 120, loadMode: 'bodyweight', bwRepFraction: 0.55, cue: 'Sortie fraîche.' })
          ]
        }
      );
    } else {
      sessions.push(
        {
          slot: 'A',
          type: 'TAPER',
          title: 'Affûtage — Barre d’Ouverture',
          physiologicalGoal: 'Valider ta barre d’ouverture en confiance avant le Test 1RM.',
          rationale: 'Dernière charge lourde (~93 % système).',
          exercises: [
            mk({ id: 'taper_opener', name: 'Tractions lestées — Ouverture 1RM', role: 'TOP_SET', badge: 'OUVERTURE ~93 %', sets: 1, reps: 1, targetRpe: 8.0, restSec: 240, loadMode: 'systemPct', systemPct: 0.93, cue: 'Doit passer proprement avec 2 reps de marge.' }),
            mk({ id: 'taper_back', name: 'Tractions Vitesse', role: 'SPEED', badge: 'AFFÛTAGE', sets: 2, reps: 2, targetRpe: 6.0, restSec: 180, loadMode: 'systemPct', systemPct: 0.82, cue: 'Rapide et léger.' })
          ]
        },
        {
          slot: 'B',
          type: 'TAPER',
          title: 'Activation Nerveuse (Primer)',
          physiologicalGoal: 'Excitabilité neuromusculaire 2–3 jours avant le Test 1RM.',
          rationale: 'Séance express de fraîcheur.',
          exercises: [
            mk({ id: 'taper_primer', name: 'Tractions Explosives Primer', role: 'SPEED', badge: 'PRIMER', sets: 3, reps: 2, targetRpe: 5.5, restSec: 150, loadMode: 'systemPct', systemPct: 0.78, cue: 'Vitesse maximale, zéro fatigue.' })
          ]
        },
        {
          slot: 'C',
          type: 'TEST_1RM',
          title: 'JOUR DE TEST — 1RM STRICT',
          physiologicalGoal: 'Exprimer ton nouveau maximum strict sur 3 essais calibrés (repos 5 min).',
          rationale: 'Valide ton nouveau record 1RM pour recalibrer le cycle suivant.',
          exercises: [
            mk({ id: 'test_att1', name: 'Essai 1 — Sécurisation (96 %)', role: 'TEST_1RM', badge: 'ESSAI 1/3', sets: 1, reps: 1, targetRpe: 8.5, restSec: 300, loadMode: 'systemPct', systemPct: 0.96, isTest: true, cue: 'Barre d’entrée solide · Repos 5:00.' }),
            mk({ id: 'test_att2', name: 'Essai 2 — Record Visé (101,5 %)', role: 'TEST_1RM', badge: 'ESSAI 2/3 · PR', sets: 1, reps: 1, targetRpe: 9.5, restSec: 330, loadMode: 'systemPct', systemPct: 1.015, isTest: true, cue: 'Engagement maximal · Ajuste selon l’Essai 1.' }),
            mk({ id: 'test_att3', name: 'Essai 3 — Tentative Bonus (103,5 %)', role: 'TEST_1RM', badge: 'ESSAI 3/3 · BONUS', sets: 1, reps: 1, targetRpe: 10.0, restSec: 300, loadMode: 'systemPct', systemPct: 1.035, isTest: true, cue: 'Optionnel si l’Essai 2 passe avec marge.' })
          ]
        }
      );
    }
  }

  // ==================== BLOCK 4: ENDURANCE & RECORDS PERSO ====================
  if (block.id === 4) {
    if (cycleInBlock <= 3) {
      sessions.push(
        {
          slot: 'A',
          type: 'ENDURANCE_HEAVY',
          title: 'Anchor 1RM & Force-Endurance Lestée',
          physiologicalGoal: 'Verrouiller ton nouveau 1RM puis pousser tes reps sur tes 2 charges repères.',
          rationale: `Cycle ${cycleInBlock}/3 du Bloc 4 : conversion de ton gain de force en répétitions sur tes vrais paliers.`,
          exercises: [
            mk({ id: 'b4_anchor', name: 'Tractions lestées — Anchor 1RM', role: 'ANCHOR', badge: 'ANCHOR 1RM', sets: 2, reps: 1, targetRpe: 7.5, restSec: 180, loadMode: 'rpe', cue: '2 singles rapides (~2–3 RIR) pour garder le 1RM intact.' }),
            mk({ id: 'b4_high', name: 'Tractions lestées — Palier Lourd', role: 'ENDURANCE', badge: 'PALIER LOURD', sets: 3, reps: 7, targetRpe: 8.5, restSec: 165, loadMode: 'benchmarkPct', benchmarkPct: 0.60, cue: 'Rythme agressif et régulier · 1–2 RIR.' }),
            mk({ id: 'b4_mid', name: 'Tractions lestées — Palier Modéré', role: 'ENDURANCE', badge: 'PALIER MODÉRÉ', sets: 3, reps: 10, targetRpe: 8.5, restSec: 150, loadMode: 'benchmarkPct', benchmarkPct: 0.25, cue: 'Soutiens la cadence sur les dernières reps.' })
          ]
        },
        {
          slot: 'B',
          type: 'DENSITY',
          title: 'Haute Densité — EMOM & Repos 1 min',
          physiologicalGoal: 'Tolérance métabolique et récupération intra-séance (EMOM + repos 60 s).',
          rationale: 'EMOM structuré suivi de séries lestées courtes à 1:00 de repos (sans doublon au même poids).',
          exercises: [
            mk({ id: 'b4_emom', name: 'EMOM 12 min — Densité', role: 'EMOM', badge: 'EMOM 12 MIN', sets: 1, reps: 48, repsLabel: '12′ × 4', targetRpe: 8.5, restSec: 60, loadMode: 'emomAdaptive', systemPct: 0.78, bwRepFraction: 0.30, isEmom: true, emomMinutes: 12, cue: 'Départ pile chaque minute · Tiens la vitesse jusqu’à la fin.' }),
            mk({ id: 'b4_short_rest', name: 'Tractions Repos Courts (1:00)', role: 'ENDURANCE', badge: 'REPOS 1:00', sets: 4, reps: 6, targetRpe: 8.5, restSec: 60, loadMode: 'benchmarkPct', benchmarkPct: 0.30, cue: 'Chrono strict 1:00 entre chaque série.' })
          ]
        },
        {
          slot: 'C',
          type: 'ENDURANCE',
          title: 'Séries Longues Lestées & PDC',
          physiologicalGoal: 'Spécificité maximale en séries longues avant la semaine de records.',
          rationale: 'Volume élevé en endurance de force ciblée sur ton palier modéré et le PDC.',
          exercises: [
            mk({ id: 'b4_mod_long', name: 'Tractions lestées — Séries Longues', role: 'ENDURANCE', badge: 'ENDURANCE LESTÉE', sets: 3, reps: 10, targetRpe: 8.5 + (cycleInBlock === 3 ? 0.5 : 0), restSec: 150, loadMode: 'benchmarkPct', benchmarkPct: 0.25, cue: 'Gestion respiratoire active, amplitude complète.' }),
            mk({ id: 'b4_bw_long', name: 'Tractions Poids de Corps — Longues', role: 'BODYWEIGHT', badge: 'OBJECTIF PDC', sets: 3, reps: 14, targetRpe: 8.5 + (cycleInBlock === 3 ? 0.5 : 0), restSec: 150, loadMode: 'bodyweight', bwRepFraction: 0.80, cue: 'Séries propres et longues au PDC.' })
          ]
        }
      );
    } else {
      sessions.push(
        {
          slot: 'A',
          type: 'TEST_REP',
          title: 'RECORD DAY — Max Reps Palier Lourd',
          physiologicalGoal: 'Valider un nouveau record officiel sur ton palier lourd.',
          rationale: 'Activation nerveuse puis 1 série maximale stricte.',
          exercises: [
            mk({ id: 'rec_anchor', name: 'Activation Nerveuse', role: 'ANCHOR', badge: 'ACTIVATION', sets: 1, reps: 1, targetRpe: 7.0, restSec: 210, loadMode: 'rpe', cue: '1 rep propre pour potentiation.' }),
            mk({ id: 'rec_high', name: 'TEST MAX REPS — Palier Lourd', role: 'TEST_REP', badge: 'RECORD LOURD', sets: 1, reps: 8, repsLabel: 'MAX', targetRpe: 10.0, restSec: 240, loadMode: 'benchmarkPct', benchmarkPct: 0.60, isTest: true, cue: 'Maximum de répétitions strictes !' })
          ]
        },
        {
          slot: 'B',
          type: 'TEST_REP',
          title: 'RECORD DAY — Max Reps Palier Modéré',
          physiologicalGoal: 'Valider un nouveau record sur ton palier d’endurance lestée.',
          rationale: 'Test officiel en fin de macrocycle.',
          exercises: [
            mk({ id: 'rec_mid', name: 'TEST MAX REPS — Palier Modéré', role: 'TEST_REP', badge: 'RECORD MODÉRÉ', sets: 1, reps: 12, repsLabel: 'MAX', targetRpe: 10.0, restSec: 240, loadMode: 'benchmarkPct', benchmarkPct: 0.25, isTest: true, cue: 'Maximum de répétitions strictes !' })
          ]
        },
        {
          slot: 'C',
          type: 'TEST_REP',
          title: 'RECORD DAY — Max Reps PDC Strict',
          physiologicalGoal: 'Valider ton nouveau record absolu au poids du corps avant le Macrocycle suivant.',
          rationale: 'Clôture du Macrocycle : tes nouvelles perfs recalibrent automatiquement la suite.',
          exercises: [
            mk({ id: 'rec_bw', name: 'TEST MAX REPS — Poids de Corps', role: 'TEST_REP', badge: 'RECORD PDC', sets: 1, reps: 20, repsLabel: 'MAX', targetRpe: 10.0, restSec: 180, loadMode: 'bodyweight', isTest: true, cue: 'Objectif : battre ton record strict au poids du corps !' })
          ]
        }
      );
    }
  }

  return sessions;
}
