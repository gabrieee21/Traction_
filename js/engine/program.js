/**
 * ELITE PULL-UP COACH — Deterministic Programming Engine
 *
 * Block-DUP Hybrid Periodization across 4 sequential blocks (18 cycles = 54 sessions):
 *   Block 1 (Cycles 1-5):   Force & Hypertrophie Fonctionnelle (4 build + 1 deload)
 *   Block 2 (Cycles 6-10):  Force Spécifique & Puissance Lourde (4 build + 1 deload)
 *   Block 3 (Cycles 11-14): Réalisation / Peaking 1RM (3 build + 1 taper & 1RM test)
 *   Block 4 (Cycles 15-18): Spécialisation Endurance de Force & Records (3 build + 1 records week)
 *
 * Calendar-free sequential queue: the athlete trains whenever schedule allows (~every 2-4 days)
 * and always executes the next structured session without losing cycle integrity.
 */

import {
  DEFAULT_CALIBRATION,
  computeIntraSessionFatigueMultiplier,
  predictAddedLoadKg,
  predictLoadFromSystemPercent,
  predictRepsForLoad,
  roundToIncrement,
  formatAddedKg
} from './curve.js';
import {
  determineProgramTier,
  buildFoundationsCycleSessions,
  buildProgressionCycleSessions
} from './programTiers.js';

export { determineProgramTier };

export const BLOCK_DEFINITIONS = [
  {
    id: 1,
    code: 'B1',
    name: 'Force & Hypertrophie Fonctionnelle',
    shortName: 'Force & Volume',
    cycles: 5,
    deloadCycle: 5,
    color: '#F59E0B',
    goal: 'Réveiller le système nerveux lourd (+50 à +60 kg), casser le plateau 3×6/+45 et 3×8/+40, renforcer le passage mi-course par clusters explosifs.'
  },
  {
    id: 2,
    code: 'B2',
    name: 'Force Spécifique & Puissance',
    shortName: 'Force Lourde',
    cycles: 5,
    deloadCycle: 5,
    color: '#EF4444',
    goal: 'Convertir le volume en force maximale (86–95 % charge système), densifier le travail en 1–3 reps lourdes tout en maintenant +20/+30/PDC.'
  },
  {
    id: 3,
    code: 'B3',
    name: 'Réalisation — Peaking 1RM',
    shortName: 'Peaking 1RM',
    cycles: 4,
    deloadCycle: 4,
    color: '#A855F7',
    goal: 'Dissiper la fatigue résiduelle (volume décroissant) et exprimer un nouveau record 1RM strict en fin de cycle 4.'
  },
  {
    id: 4,
    code: 'B4',
    name: 'Endurance de Force & Records',
    shortName: 'Endurance & Reps',
    cycles: 4,
    deloadCycle: null,
    color: '#10B981',
    goal: 'Exploiter la nouvelle réserve de force max pour pulvériser les records à +40, +30, +20 kg et PDC tout en verrouillant le 1RM via un Anchor neural.'
  }
];

/**
 * Helper to create a clean exercise prescription object.
 */
function makeExercise({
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
  loadMode = 'rpe', // 'rpe' | 'systemPct' | 'backoffDrop' | 'fixedAdded' | 'bodyweight'
  systemPct = null,
  backoffDropPct = null,
  backoffSourceId = null,
  fixedAddedKg = null,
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
    fixedAddedKg,
    isCluster,
    clusterSpec,
    isEmom,
    emomMinutes,
    isTest
  };
}

/**
 * Build the 3 sessions (A, B, C) for a given Block and local cycle number (1..block.cycles).
 * Tier 'elite' (>= 1.48x BW) is 100% preserved untouched; 'foundations' and 'progression'
 * adapt structure seamlessly for lower relative strength athletes without bands.
 */
function buildCycleSessions(macrocycleNumber, block, cycleInBlock, globalCycleIndex, tier = 'elite') {
  const isDeload = block.deloadCycle === cycleInBlock && block.id !== 3;
  let sessions = [];

  if (tier === 'foundations') {
    sessions = buildFoundationsCycleSessions(block, cycleInBlock, isDeload);
  } else if (tier === 'progression') {
    sessions = buildProgressionCycleSessions(block, cycleInBlock, isDeload);
  } else {

  // ==================== BLOCK 1: FORCE & HYPERTROPHIE ====================
  if (block.id === 1) {
    if (!isDeload) {
      // Progressive overload across cycles 1 -> 4
      const topReps = cycleInBlock <= 2 ? 3 : 2;
      const topRpe = [8.0, 8.5, 8.5, 9.0][cycleInBlock - 1];
      const backSets = cycleInBlock === 1 ? 4 : 4;
      const backReps = cycleInBlock <= 2 ? 5 : 4;
      const backRpe = [7.5, 8.0, 8.0, 8.5][cycleInBlock - 1];
      const volReps = cycleInBlock <= 2 ? 10 : 8;

      // Session A: Force Lourde & Back-Offs Système
      sessions.push({
        slot: 'A',
        type: 'HEAVY',
        title: 'Force Lourde & Back-Offs',
        physiologicalGoal: 'Recrutement neural maximal (2–3 reps lourdes) + volume de force autorégulé à −4 % système.',
        rationale: `Cycle ${cycleInBlock}/4 du Bloc 1 : on réintroduit des charges >88–92 % 1RM système dès le Top Set, puis les back-offs se calent à −4 % de la charge système réelle du jour.`,
        exercises: [
          makeExercise({
            id: 'top_heavy',
            name: 'Tractions lestées — Top Set',
            role: 'TOP_SET',
            badge: 'TOP SET LOURD',
            sets: 1,
            reps: topReps,
            targetRpe: topRpe,
            restSec: 240,
            loadMode: 'rpe',
            cue: 'Intention explosive dès le départ · Passe la mi-course avec engagement maximal.'
          }),
          makeExercise({
            id: 'backoffs',
            name: 'Tractions lestées — Back-Offs',
            role: 'BACKOFF',
            badge: 'BACK-OFF −4 % SYS',
            sets: backSets,
            reps: backReps,
            targetRpe: backRpe,
            restSec: 210,
            loadMode: 'backoffDrop',
            backoffDropPct: 0.04,
            backoffSourceId: 'top_heavy',
            cue: 'Calculé automatiquement à −4 % de la charge système du Top Set · Qualité identique sur chaque série.'
          }),
          makeExercise({
            id: 'submax_vol',
            name: 'Tractions lestées — Force Sous-Max',
            role: 'VOLUME',
            badge: `SOUS-MAX ${volReps} REPS`,
            sets: 3,
            reps: volReps,
            targetRpe: 8.0,
            restSec: 150,
            loadMode: 'rpe',
            cue: 'Volume productif sans aller à l’échec · Ajuste la charge pour garder ~2 reps en réserve.'
          })
        ]
      });

      // Session B: Clusters Explosifs Mi-Course & Hypertrophie
      const clusterSets = cycleInBlock <= 2 ? 4 : 5;
      const clusterPct = [0.855, 0.865, 0.875, 0.885][cycleInBlock - 1];
      const hypSets = cycleInBlock === 4 ? 4 : 3;
      const hypReps = cycleInBlock === 1 ? 9 : 8;

      sessions.push({
        slot: 'B',
        type: 'POWER_VOLUME',
        title: 'Clusters Mi-Course & Volume',
        physiologicalGoal: 'Vitesse concentrique sur le passage mi-course (clusters 20 s) + hypertrophie fonctionnelle.',
        rationale: `Cycle ${cycleInBlock}/4 : les clusters (2+2 avec 20 s intra-série) à ${Math.round(clusterPct * 1000) / 10} % de ta charge système préservent la vitesse et la puissance (Latella et al.) pile sur ton point de blocage.`,
        exercises: [
          makeExercise({
            id: 'clusters_mid',
            name: 'Tractions Clusters (2 + 2)',
            role: 'CLUSTER',
            badge: `CLUSTERS ${Math.round(clusterPct * 1000) / 10} %`,
            sets: clusterSets,
            reps: 4,
            repsLabel: '2 + 2',
            targetRpe: 7.5 + (cycleInBlock >= 3 ? 0.5 : 0),
            restSec: 180,
            loadMode: 'systemPct',
            systemPct: clusterPct,
            isCluster: true,
            clusterSpec: '2 reps · 20 s pause · 2 reps',
            cue: '2 reps explosives → pose 20 s → 2 reps explosives. Accélération maximale après mi-course.'
          }),
          makeExercise({
            id: 'hyp_main',
            name: 'Tractions lestées — Volume Hypertrophie',
            role: 'VOLUME',
            badge: `HYPERTROPHIE ${hypReps} REPS`,
            sets: hypSets,
            reps: hypReps,
            targetRpe: 8.0 + (cycleInBlock === 4 ? 0.5 : 0),
            restSec: 150,
            loadMode: 'rpe',
            cue: 'Amplitude complète, rythme contrôlé · Construis de la masse contractile sans brûler le SNC.'
          }),
          makeExercise({
            id: 'endur_fin',
            name: 'Tractions lestées — Renfort Sous-Max',
            role: 'ENDURANCE',
            badge: 'SOUS-MAX 12 REPS',
            sets: 2,
            reps: 12,
            targetRpe: 8.0,
            restSec: 120,
            loadMode: 'rpe',
            cue: 'Séries propres à haute densité · Stoppe avec ~2 reps en réserve.'
          })
        ]
      });

      // Session C: Anchor Neural & Endurance de Force (+20 / +30 / PDC)
      const useEmom = cycleInBlock === 1 || cycleInBlock === 3;
      const emomPct = cycleInBlock === 1 ? 0.745 : 0.765; // ~+30 to +32.5 kg
      const bwTargetReps = [20, 21, 22, 24][cycleInBlock - 1];

      sessions.push({
        slot: 'C',
        type: 'ENDURANCE',
        title: useEmom ? 'Anchor Neural & EMOM Densité' : 'Anchor Neural & Endurance +20/PDC',
        physiologicalGoal: 'Maintien de la coordination lourde (Anchor) + tolérance métabolique et capacité de répétitions.',
        rationale: 'Le Top Double à RPE 7,5 maintient le recrutement lourd sans fatigue, puis le bloc densité/endurance fait progresser +30, +20 kg et PDC.',
        exercises: [
          makeExercise({
            id: 'anchor',
            name: 'Tractions lestées — Anchor Neural',
            role: 'ANCHOR',
            badge: 'ANCHOR NEURAL',
            sets: 1,
            reps: 2,
            targetRpe: 7.5,
            restSec: 210,
            loadMode: 'rpe',
            cue: '2 reps très rapides et propres (~2–3 RIR). Signal nerveux pur, zéro épuisement.'
          }),
          useEmom
            ? makeExercise({
                id: 'emom_density',
                name: 'EMOM 10 min — Densité Lourde',
                role: 'EMOM',
                badge: 'EMOM 10×3',
                sets: 1,
                reps: 30,
                repsLabel: '10′ × 3',
                targetRpe: 8.0,
                restSec: 60,
                loadMode: 'systemPct',
                systemPct: emomPct,
                isEmom: true,
                emomMinutes: 10,
                cue: '3 reps au début de chaque minute pendant 10 min (30 reps totales). RPE ≤ 7 jusqu’à min 7.'
              })
            : makeExercise({
                id: 'endur_20',
                name: 'Tractions lestées — Endurance +20',
                role: 'ENDURANCE',
                badge: 'ENDURANCE +20',
                sets: 4,
                reps: cycleInBlock === 2 ? 14 : 15,
                targetRpe: 8.0 + (cycleInBlock === 4 ? 0.5 : 0),
                restSec: 120,
                loadMode: 'fixedAdded',
                fixedAddedKg: 20,
                cue: 'Rythme fluide et régulier à +20 kg · Note le RPE exact de chaque série.'
              }),
          makeExercise({
            id: 'bw_endur',
            name: 'Tractions Poids de Corps',
            role: 'BODYWEIGHT',
            badge: 'ENDURANCE PDC',
            sets: 3,
            reps: bwTargetReps,
            targetRpe: 8.0 + (cycleInBlock === 4 ? 0.5 : 0),
            restSec: 120,
            loadMode: 'bodyweight',
            cue: `Objectif ${bwTargetReps} reps propres par série (1–2 RIR) · Pas d’échec sale.`
          })
        ]
      });
    } else {
      // Cycle 5: Deload actif (dissipation de fatigue avant Bloc 2)
      sessions.push(
        {
          slot: 'A',
          type: 'DELOAD',
          title: 'Deload — Rappel Nerveux',
          physiologicalGoal: 'Dissiper la fatigue accumulée sur les 4 cycles tout en gardant la tension mécanique.',
          rationale: 'Volume divisé par ~2, intensité conservée modérée : tu arrives surcompensé au Bloc 2 Force Spécifique.',
          exercises: [
            makeExercise({
              id: 'deload_top',
              name: 'Tractions lestées — Rappel Lourd',
              role: 'TOP_SET',
              badge: 'DELOAD NERVEUX',
              sets: 1,
              reps: 2,
              targetRpe: 7.0,
              restSec: 210,
              loadMode: 'rpe',
              cue: 'Rapide, net, facile (3 RIR). Garde du jus.'
            }),
            makeExercise({
              id: 'deload_back',
              name: 'Tractions lestées — Volume Léger',
              role: 'VOLUME',
              badge: 'DELOAD',
              sets: 3,
              reps: 4,
              targetRpe: 6.5,
              restSec: 180,
              loadMode: 'backoffDrop',
              backoffDropPct: 0.06,
              backoffSourceId: 'deload_top',
              cue: 'Exécution ultra-propre et explosive, zéro fatigue.'
            })
          ]
        },
        {
          slot: 'B',
          type: 'DELOAD',
          title: 'Deload — Vitesse Sous-Max',
          physiologicalGoal: 'Entretien de la vitesse concentrique sans stress métabolique.',
          rationale: 'Séance courte de fraîcheur musculaire (5 séries faciles).',
          exercises: [
            makeExercise({
              id: 'deload_speed',
              name: 'Tractions Clusters Rapides (2 + 1)',
              role: 'CLUSTER',
              badge: 'DELOAD VITESSE',
              sets: 3,
              reps: 3,
              repsLabel: '2 + 1',
              targetRpe: 6.5,
              restSec: 150,
              loadMode: 'systemPct',
              systemPct: 0.80,
              isCluster: true,
              clusterSpec: '2 reps · 20 s · 1 rep',
              cue: 'Vitesse maximale, arrêt très loin de l’échec.'
            }),
            makeExercise({
              id: 'deload_sub',
              name: 'Tractions lestées — Fluide',
              role: 'VOLUME',
              badge: 'DELOAD',
              sets: 2,
              reps: 8,
              targetRpe: 6.5,
              restSec: 120,
              loadMode: 'rpe',
              cue: 'Congestion légère, sorties propres.'
            })
          ]
        },
        {
          slot: 'C',
          type: 'DELOAD',
          title: 'Deload — Endurance Légère',
          physiologicalGoal: 'Récupération active avant l’entrée dans le Bloc 2 (Force Spécifique).',
          rationale: 'Dernière séance de décharge avant les charges >88–93 % du Bloc 2.',
          exercises: [
            makeExercise({
              id: 'deload_20',
              name: 'Tractions lestées +20 kg',
              role: 'ENDURANCE',
              badge: 'DELOAD +20',
              sets: 2,
              reps: 12,
              targetRpe: 6.5,
              restSec: 120,
              loadMode: 'fixedAdded',
              fixedAddedKg: 20,
              cue: 'Très facile et fluide.'
            }),
            makeExercise({
              id: 'deload_bw',
              name: 'Tractions Poids de Corps',
              role: 'BODYWEIGHT',
              badge: 'DELOAD PDC',
              sets: 2,
              reps: 16,
              targetRpe: 6.5,
              restSec: 120,
              loadMode: 'bodyweight',
              cue: 'Récupération active, zéro lutte.'
            })
          ]
        }
      );
    }
  }

  // ==================== BLOCK 2: FORCE SPÉCIFIQUE & PUISSANCE ====================
  if (block.id === 2) {
    if (!isDeload) {
      const topReps = cycleInBlock <= 2 ? 2 : 1;
      const topRpe = [8.5, 9.0, 8.5, 9.0][cycleInBlock - 1];
      const backReps = cycleInBlock <= 3 ? 3 : 2;
      const subReps = cycleInBlock <= 2 ? 6 : 5;

      // Session A: Force Maximale
      sessions.push({
        slot: 'A',
        type: 'HEAVY',
        title: topReps === 2 ? 'Force Max — Doubles Lourds' : 'Force Max — Singles Lourds',
        physiologicalGoal: 'Surcharge neurale spécifique (90–96 % 1RM système) et consolidation en 2–3 reps.',
        rationale: `Cycle ${cycleInBlock}/4 du Bloc 2 : on franchit le palier des charges très lourdes (+55 à +65+ kg) pour habituer ton système nerveux et ton passage mi-course.`,
        exercises: [
          makeExercise({
            id: 'top_heavy',
            name: topReps === 2 ? 'Tractions lestées — Top Double' : 'Tractions lestées — Top Single',
            role: 'TOP_SET',
            badge: topReps === 2 ? 'TOP DOUBLE' : 'TOP SINGLE',
            sets: 1,
            reps: topReps,
            targetRpe: topRpe,
            restSec: 270,
            loadMode: 'rpe',
            cue: 'Montée en gamme soignée · Engagement total sur le passage mi-course.'
          }),
          makeExercise({
            id: 'backoffs',
            name: 'Tractions lestées — Back-Offs Lourds',
            role: 'BACKOFF',
            badge: 'BACK-OFF −4 % SYS',
            sets: 4,
            reps: backReps,
            targetRpe: 8.0 + (cycleInBlock === 4 ? 0.5 : 0),
            restSec: 240,
            loadMode: 'backoffDrop',
            backoffDropPct: 0.04,
            backoffSourceId: 'top_heavy',
            cue: '−4 % charge système du Top Set · Repos complets 4:00 pour garder une vitesse maximale.'
          }),
          makeExercise({
            id: 'submax_heavy',
            name: 'Tractions lestées — Force Sous-Max',
            role: 'VOLUME',
            badge: `FORCE ${subReps} REPS`,
            sets: cycleInBlock <= 2 ? 2 : 3,
            reps: subReps,
            targetRpe: 8.0,
            restSec: 180,
            loadMode: 'rpe',
            cue: 'Solide, propre, 2 reps en réserve.'
          })
        ]
      });

      // Session B: Clusters Supramaximaux Sous-Max (1+1+1) & Consolidation
      const clusterSets = cycleInBlock === 1 ? 4 : 5;
      const clusterPct = [0.89, 0.90, 0.91, 0.92][cycleInBlock - 1];

      sessions.push({
        slot: 'B',
        type: 'POWER_VOLUME',
        title: 'Clusters Lourds (1+1+1) & Consolidation',
        physiologicalGoal: 'Puissance maximale à ~89–92 % 1RM système sans dégradation de vitesse sur la mi-course.',
        rationale: `Cycle ${cycleInBlock}/4 : ${clusterSets * 3} singles lourds rapides à ${Math.round(clusterPct * 100)} % charge système groupés en clusters de 3 (20 s intra-série) : le meilleur ratio stimulus neural / fatigue.`,
        exercises: [
          makeExercise({
            id: 'clusters_heavy',
            name: 'Tractions Clusters Lourds (1+1+1)',
            role: 'CLUSTER',
            badge: `CLUSTERS ${Math.round(clusterPct * 100)} %`,
            sets: clusterSets,
            reps: 3,
            repsLabel: '1 + 1 + 1',
            targetRpe: 8.0,
            restSec: 210,
            loadMode: 'systemPct',
            systemPct: clusterPct,
            isCluster: true,
            clusterSpec: '1 rep · 20 s · 1 rep · 20 s · 1 rep',
            cue: 'Chaque rep traitée comme un essai max explosif · 20 s de pause entre chaque rep.'
          }),
          makeExercise({
            id: 'vol_40',
            name: 'Tractions lestées — Consolidation Force',
            role: 'VOLUME',
            badge: `CONSOLIDATION ${cycleInBlock <= 2 ? 7 : 6} REPS`,
            sets: 3,
            reps: cycleInBlock <= 2 ? 7 : 6,
            targetRpe: 8.0,
            restSec: 180,
            loadMode: 'rpe',
            cue: 'Maintien de la force sur 6–7 reps à haute qualité mécanique.'
          })
        ]
      });

      // Session C: Maintien Actif Endurance de Force (Dose Minimale Efficace)
      sessions.push({
        slot: 'C',
        type: 'ENDURANCE',
        title: 'Maintien Actif +30 / +20 / PDC',
        physiologicalGoal: 'Préserver l’endurance de force (effets résiduels) sans parasiter la récupération nerveuse du lourd.',
        rationale: '7 séries ciblées à RPE 8 maîtrisé : suffisant pour progresser en endurance grâce à ta hausse de force max, sans créer d’acidose chronique.',
        exercises: [
          makeExercise({
            id: 'maint_30',
            name: 'Tractions lestées — Bloc +30 kg',
            role: 'ENDURANCE',
            badge: 'MAINTIEN +30',
            sets: 3,
            reps: cycleInBlock <= 2 ? 11 : 12,
            targetRpe: 8.0,
            restSec: 150,
            loadMode: 'fixedAdded',
            fixedAddedKg: 30,
            cue: 'Reps propres à +30 kg, rythme constant.'
          }),
          makeExercise({
            id: 'maint_20',
            name: 'Tractions lestées — Bloc +20 kg',
            role: 'ENDURANCE',
            badge: 'MAINTIEN +20',
            sets: 2,
            reps: cycleInBlock <= 2 ? 16 : 17,
            targetRpe: 8.0,
            restSec: 120,
            loadMode: 'fixedAdded',
            fixedAddedKg: 20,
            cue: 'Fluide et rapide, arrêt à ~2 RIR.'
          }),
          makeExercise({
            id: 'maint_bw',
            name: 'Tractions Poids de Corps',
            role: 'BODYWEIGHT',
            badge: 'MAINTIEN PDC',
            sets: 2,
            reps: cycleInBlock <= 2 ? 23 : 25,
            targetRpe: 8.0,
            restSec: 120,
            loadMode: 'bodyweight',
            cue: 'Entretien de la capacité longue au PDC.'
          })
        ]
      });
    } else {
      // Cycle 10: Deload avant Peaking 1RM
      sessions.push(
        {
          slot: 'A',
          type: 'DELOAD',
          title: 'Deload — Transition Peaking',
          physiologicalGoal: 'Fraîcheur neurale complète avant le Bloc 3 (Peaking 1RM).',
          rationale: 'Décharge courte mais lourde-rapide pour garder le SNC éveillé.',
          exercises: [
            makeExercise({
              id: 'deload_top2',
              name: 'Tractions lestées — Single Rapide',
              role: 'TOP_SET',
              badge: 'DELOAD NERVEUX',
              sets: 1,
              reps: 1,
              targetRpe: 7.0,
              restSec: 240,
              loadMode: 'rpe',
              cue: '1 rep très rapide (~3 RIR), zéro grind.'
            }),
            makeExercise({
              id: 'deload_b2',
              name: 'Tractions lestées — Doubles Fluides',
              role: 'VOLUME',
              badge: 'DELOAD',
              sets: 3,
              reps: 2,
              targetRpe: 6.5,
              restSec: 180,
              loadMode: 'backoffDrop',
              backoffDropPct: 0.10,
              backoffSourceId: 'deload_top2',
              cue: 'Explosif et propre.'
            })
          ]
        },
        {
          slot: 'B',
          type: 'DELOAD',
          title: 'Deload — Vitesse & Tension',
          physiologicalGoal: 'Conserver la vitesse de barre sans volume fatigant.',
          rationale: '4 séries propres à 80 % système.',
          exercises: [
            makeExercise({
              id: 'deload_v2',
              name: 'Tractions Vitesse',
              role: 'SPEED',
              badge: 'VITESSE 80 %',
              sets: 4,
              reps: 2,
              targetRpe: 6.0,
              restSec: 150,
              loadMode: 'systemPct',
              systemPct: 0.80,
              cue: 'Accélération maximale sur chaque rep.'
            })
          ]
        },
        {
          slot: 'C',
          type: 'DELOAD',
          title: 'Deload — Rappel Sous-Max',
          physiologicalGoal: 'Mobilité dynamique et récupération avant les pics lourds du Bloc 3.',
          rationale: 'Volume très léger (4 séries).',
          exercises: [
            makeExercise({
              id: 'deload_c2',
              name: 'Tractions lestées +20 kg',
              role: 'ENDURANCE',
              badge: 'DELOAD',
              sets: 2,
              reps: 12,
              targetRpe: 6.5,
              restSec: 120,
              loadMode: 'fixedAdded',
              fixedAddedKg: 20,
              cue: 'Propre et relâché.'
            }),
            makeExercise({
              id: 'deload_bw2',
              name: 'Tractions Poids de Corps',
              role: 'BODYWEIGHT',
              badge: 'DELOAD PDC',
              sets: 2,
              reps: 15,
              targetRpe: 6.0,
              restSec: 120,
              loadMode: 'bodyweight',
              cue: 'Fraîcheur totale pour attaquer le Peaking.'
            })
          ]
        }
      );
    }
  }

  // ==================== BLOCK 3: RÉALISATION / PEAKING 1RM ====================
  if (block.id === 3) {
    if (cycleInBlock <= 3) {
      const peakRpe = [8.5, 9.0, 9.5][cycleInBlock - 1];
      const backSets = cycleInBlock === 3 ? 2 : 3;

      sessions.push(
        {
          slot: 'A',
          type: 'PEAK_HEAVY',
          title: `Peaking 1RM — Single @ RPE ${peakRpe.toString().replace('.', ',')}`,
          physiologicalGoal: 'Montée spécifique vers le 1RM réel avec volume réduit pour maximiser la surcompensation.',
          rationale: `Cycle ${cycleInBlock}/3 de Peaking : on grimpe vers ${peakRpe === 9.5 ? '96–98 %' : peakRpe === 9.0 ? '93–95 %' : '90–92 %'} avec des repos complets de 5 min.`,
          exercises: [
            makeExercise({
              id: 'peak_single',
              name: 'Tractions lestées — Peak Single',
              role: 'TOP_SET',
              badge: `SINGLE RPE ${peakRpe.toString().replace('.', ',')}`,
              sets: 1,
              reps: 1,
              targetRpe: peakRpe,
              restSec: 300,
              loadMode: 'rpe',
              cue: 'Traite ce single comme un essai officiel · Repos complet 5:00 après.'
            }),
            makeExercise({
              id: 'peak_back',
              name: 'Tractions lestées — Back-Offs Lourds',
              role: 'BACKOFF',
              badge: 'BACK-OFF −5 % SYS',
              sets: backSets,
              reps: 2,
              targetRpe: 8.0,
              restSec: 270,
              loadMode: 'backoffDrop',
              backoffDropPct: 0.05,
              backoffSourceId: 'peak_single',
              cue: 'Doubles lourds explosifs à −5 % système du single.'
            }),
            ...(cycleInBlock <= 2
              ? [
                  makeExercise({
                    id: 'peak_anchor_sub',
                    name: 'Tractions lestées — Rappel Force',
                    role: 'VOLUME',
                    badge: 'RAPPEL 5 REPS',
                    sets: 1,
                    reps: 5,
                    targetRpe: 7.5,
                    restSec: 180,
                    loadMode: 'rpe',
                    cue: '1 seule série propre de maintien.'
                  })
                ]
              : [])
          ]
        },
        {
          slot: 'B',
          type: 'SPEED',
          title: 'Vitesse Lourde & Explosivité',
          physiologicalGoal: 'Maximiser la vitesse de développement de force (RFD) sans accumuler de fatigue.',
          rationale: 'Le peaking repose sur l’intensité + la vitesse tout en coupant le volume fatigant.',
          exercises: [
            makeExercise({
              id: 'peak_speed',
              name: 'Tractions Explosives Lourdeur Modérée',
              role: 'SPEED',
              badge: 'VITESSE 83 %',
              sets: cycleInBlock === 3 ? 3 : 4,
              reps: 2,
              targetRpe: 6.5,
              restSec: 180,
              loadMode: 'systemPct',
              systemPct: 0.83,
              cue: 'Intention de tirer la barre le plus vite possible jusqu’au menton · Zéro grind.'
            }),
            makeExercise({
              id: 'peak_speed_sub',
              name: 'Tractions lestées — Consolidation',
              role: 'VOLUME',
              badge: 'PROPRE',
              sets: 2,
              reps: 5,
              targetRpe: 7.0,
              restSec: 150,
              loadMode: 'rpe',
              cue: 'Fluide, 3 reps en réserve.'
            })
          ]
        },
        {
          slot: 'C',
          type: 'MAINTENANCE',
          title: 'Maintien Sous-Max Sans Fatigue',
          physiologicalGoal: 'Conserver le tonus musculaire +20/+30 kg sans interférer avec l’affûtage nerveux.',
          rationale: 'Volume court à RPE 7 plafonné : tu restes frais pour le single de la Séance A suivante.',
          exercises: [
            makeExercise({
              id: 'peak_m30',
              name: 'Tractions lestées +30 kg',
              role: 'ENDURANCE',
              badge: 'MAINTIEN LÉGER',
              sets: 3,
              reps: 9,
              targetRpe: 7.0,
              restSec: 150,
              loadMode: 'fixedAdded',
              fixedAddedKg: 30,
              cue: 'Rapide et facile, jamais proche de l’échec.'
            }),
            makeExercise({
              id: 'peak_m20',
              name: 'Tractions lestées +20 kg',
              role: 'ENDURANCE',
              badge: 'MAINTIEN LÉGER',
              sets: 2,
              reps: 14,
              targetRpe: 7.0,
              restSec: 120,
              loadMode: 'fixedAdded',
              fixedAddedKg: 20,
              cue: 'Congestion douce, sortie fraîche.'
            })
          ]
        }
      );
    } else {
      // Cycle 14: Taper + Test 1RM Officiel
      sessions.push(
        {
          slot: 'A',
          type: 'TAPER',
          title: 'Affûtage — Barre d’Ouverture',
          physiologicalGoal: 'Valider ta barre d’ouverture en confiance et éliminer toute fatigue résiduelle.',
          rationale: 'Dernière charge lourde maîtrisée (~93 % 1RM) avant le jour de test.',
          exercises: [
            makeExercise({
              id: 'taper_opener',
              name: 'Tractions lestées — Ouverture 1RM',
              role: 'TOP_SET',
              badge: 'OUVERTURE ~93 %',
              sets: 1,
              reps: 1,
              targetRpe: 8.0,
              restSec: 240,
              loadMode: 'systemPct',
              systemPct: 0.93,
              cue: 'Doit passer proprement avec 2 reps en réserve.'
            }),
            makeExercise({
              id: 'taper_back',
              name: 'Tractions Vitesse',
              role: 'SPEED',
              badge: 'AFFÛTAGE',
              sets: 2,
              reps: 2,
              targetRpe: 6.0,
              restSec: 180,
              loadMode: 'systemPct',
              systemPct: 0.80,
              cue: 'Rapide et léger.'
            })
          ]
        },
        {
          slot: 'B',
          type: 'TAPER',
          title: 'Activation Nerveuse (Primer)',
          physiologicalGoal: 'Maintenir l’excitabilité neuromusculaire 2–3 jours avant le Test 1RM.',
          rationale: 'Séance express (3 séries) : tu dois quitter la barre plus frais qu’en arrivant.',
          exercises: [
            makeExercise({
              id: 'taper_primer',
              name: 'Tractions Explosives Primer',
              role: 'SPEED',
              badge: 'PRIMER 76 %',
              sets: 3,
              reps: 2,
              targetRpe: 5.5,
              restSec: 150,
              loadMode: 'systemPct',
              systemPct: 0.76,
              cue: 'Vitesse maximale, zéro fatigue.'
            })
          ]
        },
        {
          slot: 'C',
          type: 'TEST_1RM',
          title: 'JOUR DE TEST — 1RM STRICT',
          physiologicalGoal: 'Exprimer ton nouveau maximum strict sur 3 essais calibrés (repos 5 min).',
          rationale: 'Aboutissement des Blocs 1, 2 et 3 : valide ton nouveau palier vers +80 kg pour recalibrer le cycle suivant.',
          exercises: [
            makeExercise({
              id: 'test_att1',
              name: 'Essai 1 — Sécurisation (96 %)',
              role: 'TEST_1RM',
              badge: 'ESSAI 1/3',
              sets: 1,
              reps: 1,
              targetRpe: 8.5,
              restSec: 300,
              loadMode: 'systemPct',
              systemPct: 0.96,
              isTest: true,
              cue: 'Barre d’entrée solide pour prendre confiance · Repos complet 5:00.'
            }),
            makeExercise({
              id: 'test_att2',
              name: 'Essai 2 — Record Visé (101 %)',
              role: 'TEST_1RM',
              badge: 'ESSAI 2/3 · PR',
              sets: 1,
              reps: 1,
              targetRpe: 9.5,
              restSec: 330,
              loadMode: 'systemPct',
              systemPct: 1.015,
              isTest: true,
              cue: 'Engagement maximal sur le passage mi-course · Ajuste selon la vitesse de l’Essai 1.'
            }),
            makeExercise({
              id: 'test_att3',
              name: 'Essai 3 — Tentative Bonus (103,5 %)',
              role: 'TEST_1RM',
              badge: 'ESSAI 3/3 · BONUS',
              sets: 1,
              reps: 1,
              targetRpe: 10.0,
              restSec: 300,
              loadMode: 'systemPct',
              systemPct: 1.035,
              isTest: true,
              cue: 'Optionnel si l’Essai 2 passe avec marge · Mentionne le RPE exact.'
            })
          ]
        }
      );
    }
  }

  // ==================== BLOCK 4: ENDURANCE DE FORCE & RECORDS ====================
  if (block.id === 4) {
    if (cycleInBlock <= 3) {
      const sub40Reps = [9, 9, 10][cycleInBlock - 1];
      const sub30Reps = [12, 13, 14][cycleInBlock - 1];
      const end20Reps = [17, 18, 19][cycleInBlock - 1];
      const endBwReps = [24, 26, 28][cycleInBlock - 1];

      sessions.push(
        {
          slot: 'A',
          type: 'ENDURANCE_HEAVY',
          title: 'Anchor 1RM & Force-Endurance +40/+30',
          physiologicalGoal: 'Verrouiller le nouveau 1RM (Anchor 1×1) puis pousser la capacité de reps à +40 et +30 kg.',
          rationale: `Cycle ${cycleInBlock}/3 du Bloc 4 : grâce à ton nouveau 1RM, +40 kg et +30 kg représentent un % plus faible — on convertit cette réserve en répétitions.`,
          exercises: [
            makeExercise({
              id: 'b4_anchor',
              name: 'Tractions lestées — Anchor 1RM',
              role: 'ANCHOR',
              badge: 'ANCHOR 1RM',
              sets: 1,
              reps: 1,
              targetRpe: 7.5,
              restSec: 210,
              loadMode: 'rpe',
              cue: '1 rep lourde et rapide (~2–3 RIR) : garde ton 1RM intact pendant tout le bloc endurance.'
            }),
            makeExercise({
              id: 'b4_40',
              name: 'Tractions lestées — Séries +40 kg',
              role: 'ENDURANCE',
              badge: 'OBJECTIF +40',
              sets: 3,
              reps: sub40Reps,
              targetRpe: 8.5,
              restSec: 180,
              loadMode: 'fixedAdded',
              fixedAddedKg: 40,
              cue: `Objectif ${sub40Reps} reps propres à +40 kg · Rythme agressif et régulier.`
            }),
            makeExercise({
              id: 'b4_30',
              name: 'Tractions lestées — Séries +30 kg',
              role: 'ENDURANCE',
              badge: 'OBJECTIF +30',
              sets: 3,
              reps: sub30Reps,
              targetRpe: 8.5,
              restSec: 150,
              loadMode: 'fixedAdded',
              fixedAddedKg: 30,
              cue: 'Soutiens la cadence sur les dernières reps.'
            })
          ]
        },
        {
          slot: 'B',
          type: 'DENSITY',
          title: 'Haute Densité — EMOM & Repos 1 min',
          physiologicalGoal: 'Tolérance à l’acidose locale et récupération intra-séance (EMOM + repos courts 60 s).',
          rationale: 'Combinaison d’un EMOM structuré et de séries à 1 min de repos pour élever ton plafond métabolique sur +20/+30 kg.',
          exercises: [
            makeExercise({
              id: 'b4_emom',
              name: cycleInBlock === 2 ? 'EMOM 10 min × 5 @ +20 kg' : 'EMOM 12 min × 3 @ +32,5 kg',
              role: 'EMOM',
              badge: cycleInBlock === 2 ? 'EMOM 10×5' : 'EMOM 12×3',
              sets: 1,
              reps: cycleInBlock === 2 ? 50 : 36,
              repsLabel: cycleInBlock === 2 ? '10′ × 5' : '12′ × 3',
              targetRpe: 8.5,
              restSec: 60,
              loadMode: 'fixedAdded',
              fixedAddedKg: cycleInBlock === 2 ? 20 : 32.5,
              isEmom: true,
              emomMinutes: cycleInBlock === 2 ? 10 : 12,
              cue: 'Départ pile à chaque minute · Maintiens une vitesse franche jusqu’au dernier tour.'
            }),
            makeExercise({
              id: 'b4_short_rest',
              name: 'Tractions Repos Courts (1:00)',
              role: 'ENDURANCE',
              badge: 'REPOS 1:00',
              sets: 4,
              reps: 9,
              targetRpe: 8.5,
              restSec: 60,
              loadMode: 'fixedAdded',
              fixedAddedKg: 20,
              cue: 'Chrono strict 1:00 entre séries · Enregistre les reps réellement tenues.'
            })
          ]
        },
        {
          slot: 'C',
          type: 'ENDURANCE',
          title: 'Séries Longues +20 kg & PDC',
          physiologicalGoal: 'Spécificité maximale en séries longues pour préparer la semaine de records.',
          rationale: 'Volume élevé en endurance de force ciblée sur +20 kg et PDC.',
          exercises: [
            makeExercise({
              id: 'b4_20_long',
              name: 'Tractions lestées — Longues +20 kg',
              role: 'ENDURANCE',
              badge: 'OBJECTIF +20',
              sets: 3,
              reps: end20Reps,
              targetRpe: 8.5 + (cycleInBlock === 3 ? 0.5 : 0),
              restSec: 150,
              loadMode: 'fixedAdded',
              fixedAddedKg: 20,
              cue: `Vise ${end20Reps} reps propres à +20 kg · Gestion respiratoire active.`
            }),
            makeExercise({
              id: 'b4_bw_long',
              name: 'Tractions Poids de Corps — Longues',
              role: 'BODYWEIGHT',
              badge: 'OBJECTIF PDC',
              sets: 3,
              reps: endBwReps,
              targetRpe: 8.5 + (cycleInBlock === 3 ? 0.5 : 0),
              restSec: 150,
              loadMode: 'bodyweight',
              cue: `Vise ${endBwReps} reps strictes par série.`
            })
          ]
        }
      );
    } else {
      // Cycle 18: Validation des Records d'Endurance (+40, +30, +20, PDC)
      sessions.push(
        {
          slot: 'A',
          type: 'TEST_REP',
          title: 'RECORD DAY — Max Reps +40 kg',
          physiologicalGoal: 'Valider un nouveau record officiel de répétitions strictes à +40 kg.',
          rationale: 'Anchor léger d’activation nerveuse puis 1 série maximale officielle à +40 kg.',
          exercises: [
            makeExercise({
              id: 'rec_anchor',
              name: 'Activation Nerveuse',
              role: 'ANCHOR',
              badge: 'ACTIVATION',
              sets: 1,
              reps: 1,
              targetRpe: 7.0,
              restSec: 240,
              loadMode: 'rpe',
              cue: '1 rep propre pour potentiation avant le max reps.'
            }),
            makeExercise({
              id: 'rec_40',
              name: 'TEST MAX REPS — +40 kg',
              role: 'TEST_REP',
              badge: 'RECORD +40 KG',
              sets: 1,
              reps: 12,
              repsLabel: 'MAX',
              targetRpe: 10.0,
              restSec: 240,
              loadMode: 'fixedAdded',
              fixedAddedKg: 40,
              isTest: true,
              cue: 'Objectif : battre ton record de 10 reps strictes à +40 kg !'
            })
          ]
        },
        {
          slot: 'B',
          type: 'TEST_REP',
          title: 'RECORD DAY — Max Reps +30 & +20 kg',
          physiologicalGoal: 'Valider les nouveaux records à +30 kg et +20 kg avec récupération complète entre les deux.',
          rationale: 'Tests officiels de fin de macrocycle.',
          exercises: [
            makeExercise({
              id: 'rec_30',
              name: 'TEST MAX REPS — +30 kg',
              role: 'TEST_REP',
              badge: 'RECORD +30 KG',
              sets: 1,
              reps: 16,
              repsLabel: 'MAX',
              targetRpe: 10.0,
              restSec: 360,
              loadMode: 'fixedAdded',
              fixedAddedKg: 30,
              isTest: true,
              cue: 'Objectif : battre 14 reps à +30 kg · Prends 6:00 de repos complet avant +20 kg.'
            }),
            makeExercise({
              id: 'rec_20',
              name: 'TEST MAX REPS — +20 kg',
              role: 'TEST_REP',
              badge: 'RECORD +20 KG',
              sets: 1,
              reps: 22,
              repsLabel: 'MAX',
              targetRpe: 10.0,
              restSec: 240,
              loadMode: 'fixedAdded',
              fixedAddedKg: 20,
              isTest: true,
              cue: 'Objectif : battre 20 reps strictes à +20 kg.'
            })
          ]
        },
        {
          slot: 'C',
          type: 'TEST_REP',
          title: 'RECORD DAY — Max Reps PDC Strict',
          physiologicalGoal: 'Valider le nouveau record absolu au poids de corps avant de lancer le Macrocycle suivant.',
          rationale: 'Clôture du Macrocycle : tes nouvelles performances recalibrent automatiquement le Macrocycle suivant vers +80 kg.',
          exercises: [
            makeExercise({
              id: 'rec_bw',
              name: 'TEST MAX REPS — Poids de Corps',
              role: 'TEST_REP',
              badge: 'RECORD PDC',
              sets: 1,
              reps: 36,
              repsLabel: 'MAX',
              targetRpe: 10.0,
              restSec: 180,
              loadMode: 'bodyweight',
              isTest: true,
              cue: 'Objectif : battre 34 tractions strictes au PDC !'
            })
          ]
        }
      );
    }
  }
  } // end elite tier

  return sessions.map((s, idx) => ({
    id: `M${macrocycleNumber}-${block.code}-C${cycleInBlock}-${s.slot}`,
    macrocycle: macrocycleNumber,
    tier,
    blockId: block.id,
    blockCode: block.code,
    blockName: block.name,
    blockShortName: block.shortName,
    blockColor: block.color,
    cycleInBlock,
    totalCyclesInBlock: block.cycles,
    globalCycle: globalCycleIndex,
    sessionInCycle: idx + 1,
    isDeload,
    ...s
  }));
}

/**
 * Generate an entire 54-session Macrocycle deterministically.
 * Defaults to 'elite' when called without a tier so existing elite tests & calls stay identical.
 */
export function generateMacrocycle(macrocycleNumber = 1, tier = 'elite') {
  const resolvedTier = tier === 'foundations' || tier === 'progression' ? tier : 'elite';
  const allSessions = [];
  let globalCycle = 1;
  let seqIndex = 0;

  for (const block of BLOCK_DEFINITIONS) {
    for (let c = 1; c <= block.cycles; c++) {
      const cycleSessions = buildCycleSessions(macrocycleNumber, block, c, globalCycle, resolvedTier);
      for (const s of cycleSessions) {
        allSessions.push({
          ...s,
          sequenceIndex: seqIndex,
          sequenceNumber: seqIndex + 1
        });
        seqIndex++;
      }
      globalCycle++;
    }
  }

  return {
    macrocycleNumber,
    tier: resolvedTier,
    totalSessions: allSessions.length,
    blocks: BLOCK_DEFINITIONS,
    sessions: allSessions
  };
}

/**
 * Resolve concrete target loads & sets for a session given the athlete's current profile,
 * today's bodyweight, active autoregulation modifiers, and any Top Set already logged in the session.
 */
export function resolveSessionPrescriptions(
  session,
  profile,
  todayBodyweightKg,
  activeModifier = null,
  loggedExercises = {},
  options = {}
) {
  const bw = todayBodyweightKg || profile.bodyweightKg;
  const inc = profile.incrementKg || 1.25;
  const e1rm = profile.workingE1rmSystemKg;
  const bias = profile.enduranceBias || 0;
  const useNominal = Boolean(options?.useNominal);

  const volumeScale = useNominal ? 1.0 : (activeModifier?.volumeScale ?? 1.0);
  const rpeCapDelta = useNominal ? 0 : (activeModifier?.rpeCapDelta ?? 0);
  const calibration = useNominal
    ? { ...DEFAULT_CALIBRATION }
    : { ...DEFAULT_CALIBRATION, ...(profile.calibration || {}) };

  let cumulativePriorSets = 0;

  const resolvedExercises = session.exercises.map((ex) => {
    const priorWorkingSets = cumulativePriorSets;

    // Apply autoregulation volume reduction gracefully (keep at least 1 set; don't touch single top sets/tests/EMOMs)
    let effectiveSets = ex.sets;
    if (volumeScale < 1 && ex.sets >= 2 && !ex.isTest && !ex.isEmom && ex.role !== 'TOP_SET' && ex.role !== 'ANCHOR') {
      effectiveSets = Math.max(1, Math.round(ex.sets * volumeScale));
    }

    // Apply RPE cap adjustment if protective/fatigue modifier is active (never alter test RPE 10)
    const effectiveRpe = ex.isTest
      ? ex.targetRpe
      : Math.max(6.0, Math.min(9.5, Math.round((ex.targetRpe + rpeCapDelta) * 2) / 2));

    let suggestedAddedKg = 0;
    let suggestedSystemKg = bw;
    let percent1rmSystem = Math.round((bw / e1rm) * 1000) / 10;
    let loadExplanation = '';
    let freshAddedKg = null;
    let fatigueDiscountPct = 0;
    let effectiveBackoffDropPct = ex.backoffDropPct;

    let dynamicName = ex.name;
    let dynamicBadge = ex.badge;
    let dynamicRepsLabel = ex.repsLabel;
    const athleteAdded1rm = Math.max(0, e1rm - bw);

    if (ex.loadMode === 'bodyweight') {
      suggestedAddedKg = 0;
      suggestedSystemKg = bw;
      percent1rmSystem = Math.round((bw / e1rm) * 1000) / 10;
      loadExplanation = 'Poids de corps';
    } else if (ex.loadMode === 'addedPct') {
      // Percentage of athlete's added 1RM (guarantees realistic belt load for Foundations tier!)
      const rawAdded = athleteAdded1rm * (ex.addedPct || 0.5);
      const minBelt = athleteAdded1rm >= inc * 2 ? inc : 0;
      suggestedAddedKg = Math.max(minBelt, roundToIncrement(rawAdded, inc, false));
      suggestedSystemKg = Math.round((bw + suggestedAddedKg) * 10) / 10;
      percent1rmSystem = Math.round((suggestedSystemKg / e1rm) * 1000) / 10;
      loadExplanation = `Calibré sur ton max lesté (${percent1rmSystem} % sys)`;
    } else if (ex.loadMode === 'benchmarkPct') {
      // Dynamic personal benchmark tier (e.g. +15 / +10 kg for +25 kg athlete)
      const rawBench = athleteAdded1rm * (ex.benchmarkPct || 0.5);
      const minBench = athleteAdded1rm >= inc * 2 ? inc : 0;
      suggestedAddedKg = Math.max(minBench, roundToIncrement(rawBench, inc, false));
      suggestedSystemKg = Math.round((bw + suggestedAddedKg) * 10) / 10;
      percent1rmSystem = Math.round((suggestedSystemKg / e1rm) * 1000) / 10;
      const loadTag = formatAddedKg(suggestedAddedKg);
      if (ex.isTest) {
        dynamicName = `TEST MAX REPS — ${loadTag}`;
        dynamicBadge = `RECORD ${loadTag.toUpperCase()}`;
      } else {
        dynamicName = `Tractions lestées — ${loadTag}`;
        dynamicBadge = `PALIER ${loadTag.toUpperCase()}`;
      }
      loadExplanation = `Palier personnel ${loadTag} (${percent1rmSystem} % sys)`;
    } else if (ex.loadMode === 'emomAdaptive') {
      // Weighted EMOM when systemPct stays comfortably weighted (>= 5 kg), else scaled PDC EMOM!
      const pred = predictLoadFromSystemPercent({
        systemPct: ex.systemPct || 0.77,
        e1rmSystemKg: e1rm,
        bodyweightKg: bw,
        incrementKg: inc
      });
      if (pred.addedKg >= 5) {
        suggestedAddedKg = pred.addedKg;
        suggestedSystemKg = pred.systemKg;
        percent1rmSystem = pred.percent1rmSystem;
        const mins = ex.emomMinutes || 10;
        const perMin = 3;
        dynamicRepsLabel = `${mins}′ × ${perMin}`;
        dynamicName = `EMOM ${mins} min × ${perMin} @ ${formatAddedKg(suggestedAddedKg)}`;
        dynamicBadge = `EMOM ${mins}×${perMin}`;
        loadExplanation = `EMOM lesté (${percent1rmSystem} % charge système)`;
      } else {
        suggestedAddedKg = 0;
        suggestedSystemKg = bw;
        percent1rmSystem = Math.round((bw / e1rm) * 1000) / 10;
        loadExplanation = 'EMOM calibré au poids du corps';
      }
    } else if (ex.loadMode === 'fixedAdded') {
      const candidateAdded = roundToIncrement(ex.fixedAddedKg, inc, false);
      const candidateSys = bw + candidateAdded;
      // Check if this fixed benchmark load is realistic for the athlete's profile;
      // if they have a much lower 1RM (e.g. a training partner), adapt cleanly to their curve!
      const curvePred = predictAddedLoadKg({
        reps: ex.reps,
        targetRpe: effectiveRpe,
        e1rmSystemKg: e1rm,
        bodyweightKg: bw,
        incrementKg: inc,
        enduranceBias: bias
      });
      const candidateRatioToCurve = candidateSys / Math.max(1, curvePred.systemKg);

      if (!ex.isTest && !ex.isEmom && candidateRatioToCurve > 1.07) {
        suggestedAddedKg = curvePred.addedKg;
        suggestedSystemKg = curvePred.systemKg;
        percent1rmSystem = curvePred.percent1rmSystem;
        loadExplanation = `Adapté à ton profil (${formatAddedKg(curvePred.addedKg)} · ${curvePred.percent1rmSystem} % sys)`;
      } else {
        suggestedAddedKg = candidateAdded;
        suggestedSystemKg = Math.round(candidateSys * 10) / 10;
        percent1rmSystem = Math.round((suggestedSystemKg / e1rm) * 1000) / 10;
        loadExplanation = `Charge repère ${formatAddedKg(suggestedAddedKg)}`;
      }
    } else if (ex.loadMode === 'systemPct') {
      const pred = predictLoadFromSystemPercent({
        systemPct: ex.systemPct,
        e1rmSystemKg: e1rm,
        bodyweightKg: bw,
        incrementKg: inc
      });
      suggestedAddedKg = pred.addedKg;
      suggestedSystemKg = pred.systemKg;
      percent1rmSystem = pred.percent1rmSystem;
      loadExplanation = `${Math.round(ex.systemPct * 100)} % charge système (${pred.systemKg} kg tot.)`;
    } else if (ex.loadMode === 'backoffDrop') {
      effectiveBackoffDropPct = Math.max(
        0.02,
        Math.min(0.12, Math.round((ex.backoffDropPct + (calibration.backoffDropOffset || 0)) * 1000) / 1000)
      );
      const dropLabel = Math.round(effectiveBackoffDropPct * 1000) / 10;
      // Check if source Top Set has been logged in this session
      const sourceLogs = loggedExercises[ex.backoffSourceId] || [];
      const lastSource = sourceLogs.length > 0 ? sourceLogs[sourceLogs.length - 1] : null;
      if (lastSource) {
        const topSys = bw + Math.max(0, lastSource.addedKg);
        const dropSys = topSys * (1 - effectiveBackoffDropPct);
        suggestedAddedKg = roundToIncrement(dropSys - bw, inc, false);
        suggestedSystemKg = Math.round((bw + suggestedAddedKg) * 10) / 10;
        percent1rmSystem = Math.round((suggestedSystemKg / e1rm) * 1000) / 10;
        loadExplanation = `Auto-calculé : −${String(dropLabel).replace('.', ',')} % du Top Set (${formatAddedKg(lastSource.addedKg)})`;
      } else {
        // Fallback estimate before Top Set is logged: estimate Top Set then apply drop
        const srcEx = session.exercises.find((e) => e.id === ex.backoffSourceId);
        const estTop = srcEx
          ? predictAddedLoadKg({
              reps: srcEx.reps,
              targetRpe: srcEx.targetRpe,
              e1rmSystemKg: e1rm,
              bodyweightKg: bw,
              incrementKg: inc,
              enduranceBias: bias
            })
          : { systemKg: e1rm * 0.90 };
        const dropSys = estTop.systemKg * (1 - effectiveBackoffDropPct);
        suggestedAddedKg = roundToIncrement(dropSys - bw, inc, false);
        suggestedSystemKg = Math.round((bw + suggestedAddedKg) * 10) / 10;
        percent1rmSystem = Math.round((suggestedSystemKg / e1rm) * 1000) / 10;
        loadExplanation = `Estimé −${String(dropLabel).replace('.', ',')} % sys (s’ajustera après le Top Set)`;
      }
    } else {
      // Default: 'rpe' mode from individual curve + acute intra-session fatigue decay when placed after >= 2 working sets
      const pred = predictAddedLoadKg({
        reps: ex.reps,
        targetRpe: effectiveRpe,
        e1rmSystemKg: e1rm,
        bodyweightKg: bw,
        incrementKg: inc,
        enduranceBias: bias
      });
      freshAddedKg = pred.addedKg;

      const fatigueMult =
        !ex.isTest && priorWorkingSets >= 2
          ? computeIntraSessionFatigueMultiplier(priorWorkingSets, calibration.fatiguePerPriorSet)
          : 1.0;

      if (fatigueMult < 1.0) {
        const fatiguedSys = pred.systemKg * fatigueMult;
        suggestedAddedKg = roundToIncrement(fatiguedSys - bw, inc, false);
        suggestedSystemKg = Math.round((bw + suggestedAddedKg) * 10) / 10;
        percent1rmSystem = Math.round((suggestedSystemKg / e1rm) * 1000) / 10;
        fatigueDiscountPct = Math.round((1 - fatigueMult) * 1000) / 10;

        // Also compute baseline nominal (0.9%/set default) so the athlete can compare Affiné vs Nominal clearly
        const nominalMult = computeIntraSessionFatigueMultiplier(priorWorkingSets, DEFAULT_CALIBRATION.fatiguePerPriorSet);
        const nominalAddedKg = roundToIncrement(pred.systemKg * nominalMult - bw, inc, false);

        if (!useNominal && Math.abs(suggestedAddedKg - nominalAddedKg) >= 0.5) {
          loadExplanation = `Affiné fatigue (−${String(fatigueDiscountPct).replace('.', ',')} % après ${priorWorkingSets} sér.) · Base nominale : ${formatAddedKg(nominalAddedKg)} · Frais : ${formatAddedKg(freshAddedKg)}`;
        } else {
          loadExplanation = `Fatigue cumulée (−${String(fatigueDiscountPct).replace('.', ',')} % après ${priorWorkingSets} sér.) · estimé ${formatAddedKg(suggestedAddedKg)} (frais : ${formatAddedKg(freshAddedKg)})`;
        }
      } else {
        suggestedAddedKg = pred.addedKg;
        suggestedSystemKg = pred.systemKg;
        percent1rmSystem = pred.percent1rmSystem;
        loadExplanation = `Courbe perso (${pred.systemKg} kg tot. · ${pred.percent1rmSystem} %)`;
      }
    }

    // Dynamic rep target hint for endurance/bodyweight tests, personalized BW working sets,
    // adaptive EMOMs, and safe Rep-Floor Guard when an RPE set clamps to PDC!
    let dynamicRepTarget = ex.reps;
    const bwMaxFresh = Math.max(
      predictRepsForLoad({
        addedKg: 0,
        targetRpe: 10,
        e1rmSystemKg: e1rm,
        bodyweightKg: bw,
        enduranceBias: bias
      }),
      Number(profile.knownBwMaxReps) || 0
    );

    if (ex.isTest && ex.role === 'TEST_REP') {
      dynamicRepTarget = predictRepsForLoad({
        addedKg: suggestedAddedKg,
        targetRpe: 10,
        e1rmSystemKg: e1rm,
        bodyweightKg: bw,
        enduranceBias: bias
      });
    } else if (ex.isEmom && suggestedAddedKg === 0 && ex.bwRepFraction) {
      const mins = ex.emomMinutes || 10;
      const perMin = Math.max(2, Math.min(8, Math.round(bwMaxFresh * ex.bwRepFraction)));
      dynamicRepTarget = mins * perMin;
      dynamicRepsLabel = `${mins}′ × ${perMin}`;
      dynamicName = `EMOM ${mins} min × ${perMin} (PDC)`;
      dynamicBadge = `EMOM ${mins}×${perMin}`;
    } else if (ex.loadMode === 'bodyweight') {
      if (ex.bwRepFraction) {
        // Density (1:00) or volume BW sets scaled directly from athlete's real BW max
        dynamicRepTarget = Math.max(3, Math.round(bwMaxFresh * ex.bwRepFraction));
      } else {
        const fatigueMultBw =
          priorWorkingSets >= 2
            ? computeIntraSessionFatigueMultiplier(priorWorkingSets, calibration.fatiguePerPriorSet)
            : 1.0;
        const predictedBwReps = predictRepsForLoad({
          addedKg: 0,
          targetRpe: effectiveRpe,
          e1rmSystemKg: e1rm * fatigueMultBw,
          bodyweightKg: bw,
          enduranceBias: bias
        });
        // Keep default prescription when feasible; auto-scale down if athlete has a lower BW max
        if (predictedBwReps < ex.reps - 2) {
          dynamicRepTarget = Math.max(5, predictedBwReps);
        }
      }
    } else if (ex.loadMode === 'benchmarkPct' && !ex.isTest) {
      const fatigueMultBench =
        priorWorkingSets >= 2
          ? computeIntraSessionFatigueMultiplier(priorWorkingSets, calibration.fatiguePerPriorSet)
          : 1.0;
      const predBenchReps = predictRepsForLoad({
        addedKg: suggestedAddedKg,
        targetRpe: effectiveRpe,
        e1rmSystemKg: e1rm * fatigueMultBench,
        bodyweightKg: bw,
        enduranceBias: bias
      });
      dynamicRepTarget = Math.max(4, predBenchReps);
    } else if ((ex.loadMode === 'rpe' || ex.loadMode === 'backoffDrop') && suggestedAddedKg === 0 && !ex.isTest && !ex.isEmom && !ex.isCluster) {
      // Rep-Floor Guard: if an RPE set hits the PDC floor, never prescribe impossible reps (> feasible BW reps)!
      const fatigueMultGuard =
        priorWorkingSets >= 2
          ? computeIntraSessionFatigueMultiplier(priorWorkingSets, calibration.fatiguePerPriorSet)
          : 1.0;
      const feasibleBwReps = predictRepsForLoad({
        addedKg: 0,
        targetRpe: effectiveRpe,
        e1rmSystemKg: e1rm * fatigueMultGuard,
        bodyweightKg: bw,
        enduranceBias: bias
      });
      if (feasibleBwReps < ex.reps) {
        dynamicRepTarget = Math.max(3, feasibleBwReps);
      }
    }

    // Accumulate hard prior sets for subsequent exercises in this session
    const setsContribution = ex.isEmom ? 3 : effectiveSets;
    cumulativePriorSets += setsContribution;

    return {
      ...ex,
      name: dynamicName,
      badge: dynamicBadge,
      reps: dynamicRepTarget,
      repsLabel: ex.isCluster || ex.isEmom || ex.isTest ? dynamicRepsLabel : `${dynamicRepTarget}`,
      effectiveSets,
      effectiveRpe,
      suggestedAddedKg,
      suggestedSystemKg,
      percent1rmSystem,
      loadExplanation,
      priorWorkingSets,
      freshAddedKg,
      fatigueDiscountPct,
      effectiveBackoffDropPct,
      dynamicRepTarget
    };
  });

  const totalWorkingSets = resolvedExercises.reduce((acc, ex) => acc + (ex.isEmom ? 3 : ex.effectiveSets), 0);

  return {
    ...session,
    resolvedExercises,
    totalWorkingSets,
    activeModifier
  };
}
