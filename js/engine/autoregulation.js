/**
 * ELITE PULL-UP COACH — Deterministic 3-Level Autoregulation Engine
 *
 * Level 1 (Intra-session):
 *   - Real-time ΔRPE evaluation after each set
 *   - Dynamic system load drop calculation from actual Top Set
 *   - Calm micro-adjustments for remaining sets only when |ΔRPE| >= 1.0
 *
 * Level 2 (Inter-session with strict 3-session rolling hysteresis):
 *   - Never overreacts to a single hard session ("Un mauvais jour ≠ une tendance")
 *   - Immediate safety override only on joint pain >= 4/10
 *   - Fatigue reduction (-20% volume) only on confirmed 2-3 session drift
 *   - Gentle curve recalibration (+1.25% to +2.0%) on confirmed positive adaptation or official PR
 *
 * Level 3 (Transparent Audit Log & Post-Session Coach Verdict):
 *   - Every decision (including "HOLD") is persisted with exact quantitative justification.
 */

import {
  DEFAULT_CALIBRATION,
  computeIntraSessionFatigueMultiplier,
  getPercentAtEffectiveReps,
  estimateE1rmFromSet,
  roundToIncrement,
  formatAddedKg,
  formatKg,
  formatRpe
} from './curve.js';

/**
 * Compute effective ΔRPE combining BOTH perceived RPE delta and repetition shortfall/surplus
 * relative to the prescribed load & target reps.
 *
 * Example: prescribed 4 reps @ RPE 8 (+47.5 kg):
 *   - Doing 3 reps @ RPE 8 at +47.5 kg => 1 rep short => effectiveDeltaRpe = +1.0
 *   - Doing 3 reps @ RPE 9 at +47.5 kg => 1 rep short + 1 RPE hotter => effectiveDeltaRpe = +2.0
 *   - Deliberately lifting heavier (+52.5 kg) for 3 reps @ RPE 8 => no shortfall penalty!
 */
export function computeEffectiveDeltaRpe({ exercise, loggedSet }) {
  const targetRpe = exercise.effectiveRpe ?? exercise.targetRpe;
  const rawRpeDelta = loggedSet.rpe - targetRpe;

  if (exercise.isTest || exercise.isEmom) {
    return Math.round(rawRpeDelta * 10) / 10;
  }

  const targetReps = exercise.dynamicRepTarget || exercise.reps || 1;
  const actualReps = Number(loggedSet.reps) || targetReps;
  const suggestedKg = exercise.suggestedAddedKg ?? 0;
  const actualKg = Math.max(0, Number(loggedSet.addedKg) || 0);
  const repDiff = targetReps - actualReps;

  let repAdjustment = 0;

  // Shortfall penalty when athlete misses reps at (or below) the prescribed load
  if (repDiff > 0 && actualKg <= suggestedKg + 1.25) {
    repAdjustment =
      targetReps <= 8
        ? Math.min(3.0, repDiff * 1.0)
        : Math.min(2.5, (repDiff / targetReps) * 8.0);
  }
  // Surplus bonus when athlete beats reps at (or above) the prescribed load
  else if (repDiff < 0 && actualKg >= Math.max(0, suggestedKg - 1.25)) {
    const extra = -repDiff;
    repAdjustment =
      targetReps <= 8
        ? -Math.min(2.0, extra * 0.75)
        : -Math.min(2.0, (extra / targetReps) * 6.0);
  }

  return Math.round((rawRpeDelta + repAdjustment) * 10) / 10;
}

/**
 * LEVEL 1 — Evaluate a newly logged set inside an active exercise block
 * and return an actionable suggestion for the next set (or null if on target).
 */
export function evaluateIntraSessionSet({
  exercise,
  loggedSet,
  bodyweightKg,
  incrementKg = 1.25,
  enduranceBias = 0
}) {
  const deltaRpe = computeEffectiveDeltaRpe({ exercise, loggedSet });
  const targetReps = exercise.dynamicRepTarget || exercise.reps || 1;
  const missedReps = !exercise.isTest && !exercise.isEmom && loggedSet.reps < targetReps;
  const isStraightSet = !exercise.isEmom && !exercise.isCluster;
  const est = isStraightSet
    ? estimateE1rmFromSet({
        addedKg: loggedSet.addedKg,
        bodyweightKg,
        reps: loggedSet.reps,
        rpe: loggedSet.rpe,
        enduranceBias
      })
    : null;

  const actualSystemKg = bodyweightKg + Math.max(0, loggedSet.addedKg);

  // Tests and single-set blocks don't emit intra-block load adjustments
  if (exercise.isTest || exercise.effectiveSets <= 1 || exercise.loadMode === 'bodyweight') {
    return {
      deltaRpe,
      estimate: est,
      action: 'INFO',
      suggestedNextAddedKg: loggedSet.addedKg,
      message: null
    };
  }

  if (deltaRpe >= 1.5) {
    const dropKg = Math.max(incrementKg, roundToIncrement(actualSystemKg * 0.04, incrementKg, false));
    const nextAdded = Math.max(0, roundToIncrement(loggedSet.addedKg - dropKg, incrementKg, false));
    const reasonPrefix = missedReps
      ? `${loggedSet.reps}/${targetReps} reps (écart +${formatRpe(deltaRpe)} RPE eff.)`
      : `RPE +${formatRpe(deltaRpe)} vs cible`;
    return {
      deltaRpe,
      estimate: est,
      action: 'REDUCE',
      severity: 'warn',
      suggestedNextAddedKg: nextAdded,
      message: `${reasonPrefix} → Allège à ${formatAddedKg(nextAdded)} sur la série suivante pour tenir les ${targetReps} reps propres.`
    };
  }

  if (deltaRpe >= 1.0) {
    const dropKg = Math.max(incrementKg, roundToIncrement(actualSystemKg * 0.025, incrementKg, false));
    const nextAdded = Math.max(0, roundToIncrement(loggedSet.addedKg - dropKg, incrementKg, false));
    const reasonPrefix = missedReps
      ? `${loggedSet.reps}/${targetReps} reps réalisées`
      : `RPE +${formatRpe(deltaRpe)} vs cible`;
    return {
      deltaRpe,
      estimate: est,
      action: 'REDUCE',
      severity: 'caution',
      suggestedNextAddedKg: nextAdded,
      message: `${reasonPrefix} → Suggestion douce : ${formatAddedKg(nextAdded)} sur la prochaine série.`
    };
  }

  if (deltaRpe <= -1.0 && !exercise.isCluster) {
    const bumpKg = deltaRpe <= -1.5 ? incrementKg * 2 : incrementKg;
    const nextAdded = roundToIncrement(loggedSet.addedKg + bumpKg, incrementKg, false);
    return {
      deltaRpe,
      estimate: est,
      action: 'INCREASE',
      severity: 'positive',
      suggestedNextAddedKg: nextAdded,
      message: `Marge nette (${formatRpe(deltaRpe)} RPE) → Tu peux monter à ${formatAddedKg(nextAdded)} si la vitesse reste explosive.`
    };
  }

  return {
    deltaRpe,
    estimate: est,
    action: 'KEEP',
    severity: 'ok',
    suggestedNextAddedKg: loggedSet.addedKg,
    message: null
  };
}

/**
 * Refine individual intra-session fatigue decay & back-off drop offsets
 * from actual session data using smooth bounded EWMA so future sessions
 * automatically match how THIS athlete fatigues from start to end of a workout
 * without distorting their fresh heavy Top Set curve.
 */
export function refinePersonalCalibration({
  resolvedSession,
  loggedExercises,
  bodyweightKg,
  profile
}) {
  const prevCal = { ...DEFAULT_CALIBRATION, ...(profile.calibration || {}) };
  const nextCal = { ...prevCal };
  const notes = [];

  if (resolvedSession.isDeload || resolvedSession.type === 'TEST_1RM' || resolvedSession.type === 'TEST_REP') {
    return { updatedCalibration: nextCal, calibrationNotes: notes };
  }

  const e1rmSys = profile.workingE1rmSystemKg;
  const bias = profile.enduranceBias || 0;

  // 1. Learn intra-session fatigue rate from fatigued RPE-prescribed straight sets (priorWorkingSets >= 2)
  // IMPORTANT: Use ONLY Set 1 of each fatigued exercise block (not drop-sets S2/S3 after overshooting S1,
  // and never cool-down extra sets like BW x 10 @ RPE 6!) so burnout drop-sets never pull future weights down.
  const observedRates = [];
  for (const ex of resolvedSession.resolvedExercises) {
    if (
      ex.loadMode === 'rpe' &&
      !ex.isCluster &&
      !ex.isEmom &&
      !ex.isTest &&
      (ex.priorWorkingSets || 0) >= 2
    ) {
      const sets = loggedExercises[ex.id] || [];
      const firstValidSet = sets.find((s) => s.reps > 0 && s.rpe >= 7.0 && s.rpe <= 10);
      if (!firstValidSet) continue;

      const actualSys = bodyweightKg + Math.max(0, Number(firstValidSet.addedKg) || 0);
      const effReps = Math.max(1, firstValidSet.reps + (10 - firstValidSet.rpe));
      const freshExpectedSys = e1rmSys * getPercentAtEffectiveReps(effReps, bias);
      if (freshExpectedSys <= 0) continue;

      const observedDecay = 1 - actualSys / freshExpectedSys;
      const rawRate = observedDecay / ex.priorWorkingSets;
      observedRates.push(Math.max(0.002, Math.min(0.018, rawRate)));
    }
  }

  if (observedRates.length > 0) {
    const meanRate = observedRates.reduce((a, b) => a + b, 0) / observedRates.length;
    const alpha = 0.22;
    const rawDelta = (meanRate - prevCal.fatiguePerPriorSet) * alpha;
    // Strict per-session cap (±0.15%/set) so 1 single off day can never cause a big drop!
    const cappedDelta = Math.max(-0.0015, Math.min(0.0015, rawDelta));
    const nextVal = prevCal.fatiguePerPriorSet + cappedDelta;
    nextCal.fatiguePerPriorSet = Math.round(Math.max(0.003, Math.min(0.016, nextVal)) * 10000) / 10000;
    nextCal.fatigueSamples = (prevCal.fatigueSamples || 0) + 1;

    if (Math.abs(nextCal.fatiguePerPriorSet - prevCal.fatiguePerPriorSet) >= 0.0004) {
      const prevPct = (prevCal.fatiguePerPriorSet * 100).toFixed(2).replace('.', ',');
      const nextPct = (nextCal.fatiguePerPriorSet * 100).toFixed(2).replace('.', ',');
      notes.push(`Fatigue intra-séance affinée doucement (${prevPct} % → ${nextPct} %/série)`);
    }
  }

  // 2. Learn personal back-off drop offset relative to the Top Set (capped smoothly ±0.6% per session)
  const observedOffsets = [];
  for (const ex of resolvedSession.resolvedExercises) {
    if (ex.loadMode === 'backoffDrop' && ex.backoffSourceId) {
      const topLogs = loggedExercises[ex.backoffSourceId] || [];
      const backLogs = (loggedExercises[ex.id] || []).slice(0, ex.effectiveSets);
      if (topLogs.length === 0 || backLogs.length === 0) continue;

      const topSet = topLogs[topLogs.length - 1];
      const topSys = bodyweightKg + Math.max(0, Number(topSet.addedKg) || 0);
      if (topSys <= 0) continue;

      for (const s of backLogs) {
        if (!s.reps || s.rpe < 7.0 || s.rpe > 10) continue;
        const actualSys = bodyweightKg + Math.max(0, Number(s.addedKg) || 0);
        const effDeltaRpe = computeEffectiveDeltaRpe({ exercise: ex, loggedSet: s });
        const idealBackoffSys = actualSys * (1 - effDeltaRpe * 0.025);
        const idealDropPct = 1 - idealBackoffSys / topSys;
        const rawOffset = idealDropPct - ex.backoffDropPct;
        observedOffsets.push(Math.max(-0.025, Math.min(0.035, rawOffset)));
      }
    }
  }

  if (observedOffsets.length > 0) {
    const meanOffset = observedOffsets.reduce((a, b) => a + b, 0) / observedOffsets.length;
    const alpha = 0.22;
    const prevOff = prevCal.backoffDropOffset || 0;
    const rawDelta = (meanOffset - prevOff) * alpha;
    const cappedDelta = Math.max(-0.006, Math.min(0.006, rawDelta));
    const nextOff = prevOff + cappedDelta;
    nextCal.backoffDropOffset = Math.round(Math.max(-0.02, Math.min(0.03, nextOff)) * 10000) / 10000;
    nextCal.backoffSamples = (prevCal.backoffSamples || 0) + 1;

    if (Math.abs(nextCal.backoffDropOffset - prevOff) >= 0.002) {
      const offPct = (nextCal.backoffDropOffset * 100).toFixed(1).replace('.', ',');
      notes.push(`Back-offs affinés (${nextCal.backoffDropOffset >= 0 ? '+' : ''}${offPct} % de décote)`);
    }
  }

  return { updatedCalibration: nextCal, calibrationNotes: notes };
}

/**
 * Compute quantitative summary metrics for a completed session.
 */
export function computeSessionMetrics({
  resolvedSession,
  loggedExercises,
  bodyweightKg,
  enduranceBias = 0,
  calibration = DEFAULT_CALIBRATION
}) {
  let rpeDeltaSum = 0;
  let rpeDeltaCount = 0;
  let totalSets = 0;
  let totalReps = 0;
  let totalAddedTonnageKg = 0;
  let totalSystemTonnageKg = 0;
  let bestE1rmSystemKg = null;
  let bestE1rmAddedKg = null;
  let bestE1rmReliability = 'low';
  let bestTopSet = null;
  let loadAtRpe8Bands = {}; // keys: '2r', '5r', '8r'

  const allSets = [];

  for (const ex of resolvedSession.resolvedExercises) {
    const sets = loggedExercises[ex.id] || [];
    for (const set of sets) {
      totalSets++;
      const reps = Number(set.reps) || 0;
      const addedKg = Math.max(0, Number(set.addedKg) || 0);
      const rpe = Number(set.rpe) || ex.effectiveRpe;
      const sysKg = bodyweightKg + addedKg;

      totalReps += reps;
      totalAddedTonnageKg += addedKg * reps;
      totalSystemTonnageKg += sysKg * reps;

      const targetRpe = ex.effectiveRpe ?? ex.targetRpe;
      const deltaRpe = computeEffectiveDeltaRpe({
        exercise: ex,
        loggedSet: { addedKg, reps, rpe }
      });
      if (!ex.isTest) {
        rpeDeltaSum += deltaRpe;
        rpeDeltaCount++;
      }

      const isStraightSet = !ex.isEmom && !ex.isCluster;
      const fatigueMult =
        (ex.priorWorkingSets || 0) >= 2 && ex.loadMode === 'rpe'
          ? computeIntraSessionFatigueMultiplier(ex.priorWorkingSets, calibration.fatiguePerPriorSet)
          : 1.0;

      // Normalize fatigued end-of-session sets back to fresh equivalent for e1RM estimation
      const normalizedAddedForE1rm =
        fatigueMult < 1.0 ? Math.max(0, sysKg / fatigueMult - bodyweightKg) : addedKg;

      const est = isStraightSet
        ? estimateE1rmFromSet({
            addedKg: normalizedAddedForE1rm,
            bodyweightKg,
            reps,
            rpe,
            enduranceBias
          })
        : null;

      allSets.push({
        exerciseId: ex.id,
        exerciseName: ex.name,
        role: ex.role,
        isStraightSet,
        addedKg,
        reps,
        rpe,
        targetRpe,
        deltaRpe: Math.round(deltaRpe * 10) / 10,
        e1rmSystemKg: est ? est.e1rmSystemKg : null,
        reliability: est ? est.reliability : 'low'
      });

      // Track best reliable e1RM (prefer 'high', then 'medium')
      if (est && (est.reliability === 'high' || est.reliability === 'medium')) {
        const rank = (r) => (r === 'high' ? 2 : r === 'medium' ? 1 : 0);
        const betterReliability = rank(est.reliability) > rank(bestE1rmReliability);
        const sameReliabilityHigher =
          rank(est.reliability) === rank(bestE1rmReliability) &&
          (bestE1rmSystemKg === null || est.e1rmSystemKg > bestE1rmSystemKg);

        if (bestE1rmSystemKg === null || betterReliability || sameReliabilityHigher) {
          bestE1rmSystemKg = est.e1rmSystemKg;
          bestE1rmAddedKg = est.e1rmAddedKg;
          bestE1rmReliability = est.reliability;
        }
      }

      if (ex.role === 'TOP_SET' || ex.role === 'ANCHOR' || ex.role === 'TEST_1RM') {
        if (!bestTopSet || addedKg > bestTopSet.addedKg) {
          bestTopSet = { addedKg, reps, rpe, e1rmAddedKg: est?.e1rmAddedKg ?? null };
        }
      }

      // Compute normalized Load @ RPE 8 for key rep bands (straight sets only, near RPE 7-9.5)
      if (isStraightSet && rpe >= 7 && rpe <= 9.5) {
        // Normalize load to RPE 8 using ~2.5% per RPE point approximation locally
        const normSysAtRpe8 = sysKg * (1 + (8 - rpe) * 0.025);
        const normAddedAtRpe8 = Math.round((normSysAtRpe8 - bodyweightKg) * 10) / 10;
        if (reps >= 1 && reps <= 3) {
          loadAtRpe8Bands['1-3r'] = Math.max(loadAtRpe8Bands['1-3r'] ?? -999, normAddedAtRpe8);
        } else if (reps >= 4 && reps <= 6) {
          loadAtRpe8Bands['4-6r'] = Math.max(loadAtRpe8Bands['4-6r'] ?? -999, normAddedAtRpe8);
        } else if (reps >= 7 && reps <= 10) {
          loadAtRpe8Bands['7-10r'] = Math.max(loadAtRpe8Bands['7-10r'] ?? -999, normAddedAtRpe8);
        }
      }
    }
  }

  const avgDeltaRpe = rpeDeltaCount > 0 ? Math.round((rpeDeltaSum / rpeDeltaCount) * 100) / 100 : 0;

  return {
    totalSets,
    totalReps,
    totalAddedTonnageKg: Math.round(totalAddedTonnageKg),
    totalSystemTonnageKg: Math.round(totalSystemTonnageKg),
    avgDeltaRpe,
    bestE1rmSystemKg,
    bestE1rmAddedKg,
    bestE1rmReliability,
    bestTopSet,
    loadAtRpe8Bands,
    allSets
  };
}

/**
 * Retrieve added-weight-only tonnage for a completed history entry.
 * Backwards-compatible: computes retroactively from allSets on older imported backups.
 */
export function getSessionAddedTonnageKg(historyEntry) {
  const m = historyEntry?.metrics;
  if (!m) return 0;
  if (typeof m.totalAddedTonnageKg === 'number' && !Number.isNaN(m.totalAddedTonnageKg)) {
    return Math.round(m.totalAddedTonnageKg);
  }
  const sets = Array.isArray(m.allSets) ? m.allSets : [];
  const sum = sets.reduce((acc, s) => acc + Math.max(0, Number(s.addedKg) || 0) * (Number(s.reps) || 0), 0);
  return Math.round(sum);
}

/**
 * Retrieve total system tonnage (bodyweight + added weight) for a completed history entry.
 */
export function getSessionSystemTonnageKg(historyEntry) {
  const m = historyEntry?.metrics;
  if (!m) return 0;
  if (typeof m.totalSystemTonnageKg === 'number' && !Number.isNaN(m.totalSystemTonnageKg)) {
    return Math.round(m.totalSystemTonnageKg);
  }
  const bw = Number(historyEntry?.bodyweightKg) || 0;
  const sets = Array.isArray(m.allSets) ? m.allSets : [];
  const sum = sets.reduce((acc, s) => acc + (bw + Math.max(0, Number(s.addedKg) || 0)) * (Number(s.reps) || 0), 0);
  return Math.round(sum);
}

/**
 * LEVEL 2 & 3 — Analyze completed session against recent history (3-session hysteresis window)
 * and return:
 *   - updated workingE1rmSystemKg & enduranceBias
 *   - nextSessionModifier (null or targeted adjustment)
 *   - coachDecision (transparent audit entry & post-session verdict)
 */
export function analyzeCompletedSession({
  resolvedSession,
  loggedExercises = null,
  metrics,
  checkin,
  profile,
  recentHistory
}) {
  const {
    fatigue = 4,
    sessionRpe = 8,
    elbowPain = 0,
    shoulderPain = 0,
    forearmPain = 0,
    isOutlier = false,
    note = ''
  } = checkin;

  // Forearm pump is normal acute congestion in pull-ups and NEVER triggers any reduction.
  // Elbow/shoulder scores are tracked purely as informational monitoring (never force a deload).
  const structuralJointPain = Math.max(elbowPain, shoulderPain);
  const currentE1rmSys = profile.workingE1rmSystemKg;
  let newE1rmSys = currentE1rmSys;
  let newEnduranceBias = profile.enduranceBias || 0;
  let nextSessionModifier = null;

  // Build 3-session rolling window (excluding deloads & outlier sessions from drift calculations)
  const priorNonDeload = recentHistory
    .filter((h) => !h.isDeload && !h.isOutlier)
    .slice(-2);

  const windowSessions =
    resolvedSession.isDeload || isOutlier
      ? priorNonDeload
      : [...priorNonDeload, { avgDeltaRpe: metrics.avgDeltaRpe, fatigue, bestE1rmSystemKg: metrics.bestE1rmSystemKg }];

  const rollingAvgDeltaRpe =
    windowSessions.length > 0
      ? Math.round((windowSessions.reduce((s, x) => s + (x.avgDeltaRpe || 0), 0) / windowSessions.length) * 100) / 100
      : 0;

  // Check consecutive drift flags (both effective ΔRPE and confirmed e1RM drop)
  const lastTwo = windowSessions.slice(-2);
  const twoConsecutiveHard =
    lastTwo.length === 2 && lastTwo.every((x) => x.avgDeltaRpe >= 0.85);
  const twoConsecutiveEasy =
    lastTwo.length === 2 && lastTwo.every((x) => x.avgDeltaRpe <= -0.65);
  const twoConsecutiveE1rmDrop =
    lastTwo.length === 2 &&
    lastTwo.every((x) => x.bestE1rmSystemKg && x.bestE1rmSystemKg <= currentE1rmSys * 0.965);
  const threeConsecutiveHard =
    windowSessions.length === 3 &&
    windowSessions.every((x) => x.avgDeltaRpe >= 0.85);

  let decisionType = 'HOLD_NOMINAL';
  let decisionBadge = 'PROGRAMME MAINTENU';
  let decisionTone = 'ok'; // 'ok' | 'positive' | 'warn' | 'alert'
  let headline = 'Séance parfaitement dans la cible.';
  let explanation = `ΔRPE moyen de ${metrics.avgDeltaRpe >= 0 ? '+' : ''}${formatRpe(metrics.avgDeltaRpe)} (tendance 3 séances : ${rollingAvgDeltaRpe >= 0 ? '+' : ''}${formatRpe(rollingAvgDeltaRpe)}). Le bloc suit sa trajectoire nominale sans modification.`;

  // 0. OUTLIER SESSION (e.g., heavy meal before workout, poor sleep) -> archive cleanly without altering calibration!
  if (isOutlier && resolvedSession.type !== 'TEST_1RM') {
    decisionType = 'OUTLIER_EXCLUDED';
    decisionBadge = 'SÉANCE ATYPIQUE (EXCLUE CALIB.)';
    decisionTone = 'ok';
    headline = 'Séance archivée sans impacter les charges futures.';
    explanation = 'Tu as marqué cette séance comme atypique (contexte externe : repas, sommeil, stress…). Tes séries restent dans l’historique et tes records, mais la courbe et la fatigue future ne sont pas modifiées.';
  }
  // 1. PRIORITY ONE: Official 1RM Test Calibration
  else if (resolvedSession.type === 'TEST_1RM' && metrics.bestE1rmSystemKg) {
    const testedBest = metrics.allSets
      .filter((s) => s.reps === 1)
      .reduce((best, s) => {
        const sys = checkin.bodyweightKg + s.addedKg;
        return sys > best ? sys : best;
      }, 0);

    if (testedBest > currentE1rmSys) {
      newE1rmSys = Math.round(testedBest * 10) / 10;
      decisionType = 'TEST_CALIBRATION_UP';
      decisionBadge = 'NOUVEAU 1RM CALIBRÉ';
      decisionTone = 'positive';
      headline = `Nouveau plafond validé : ${formatAddedKg(newE1rmSys - checkin.bodyweightKg)} !`;
      explanation = `Ta courbe système passe de ${formatKg(currentE1rmSys)} à ${formatKg(newE1rmSys)}. Toutes les charges cibles du Bloc 4 et du Macrocycle suivant s’alignent sur ce nouveau niveau.`;
    } else {
      decisionType = 'TEST_CALIBRATION_HOLD';
      decisionBadge = 'TEST ENREGISTRÉ';
      decisionTone = 'ok';
      headline = 'Test 1RM complété et archivé.';
      explanation = `Meilleur essai système à ${formatKg(testedBest || currentE1rmSys)}. La base de travail (${formatKg(currentE1rmSys)}) est conservée pour attaquer le Bloc 4 Endurance de Force.`;
    }
  }
  // 2. PRIORITY TWO: Confirmed Multi-Session Fatigue / Performance Drift (Hysteresis!)
  else if (
    !resolvedSession.isDeload &&
    (twoConsecutiveHard ||
      twoConsecutiveE1rmDrop ||
      (windowSessions.length === 3 && rollingAvgDeltaRpe >= 0.9 && fatigue >= 7))
  ) {
    decisionType = 'FATIGUE_ADJUSTMENT';
    decisionBadge = threeConsecutiveHard ? 'RECALIBRATION − & ALLÈGEMENT' : 'ALLÈGEMENT CONTRÔLÉ';
    decisionTone = 'warn';

    if (threeConsecutiveHard || twoConsecutiveE1rmDrop) {
      const dropKg = Math.min(2.5, Math.max(1.25, currentE1rmSys * 0.015));
      newE1rmSys = Math.round((currentE1rmSys - dropKg) * 10) / 10;
    }

    nextSessionModifier = {
      type: 'FATIGUE',
      volumeScale: 0.78,
      rpeCapDelta: -0.5,
      reason: `Tendance difficile confirmée (ΔRPE effectif +${formatRpe(rollingAvgDeltaRpe)}) : −20 % de volume et −0,5 RPE sur la prochaine séance.`
    };
    headline =
      newE1rmSys < currentE1rmSys
        ? `Charges recalibrées (${formatKg(newE1rmSys)} sys) + allègement ciblé.`
        : 'Dérive de fatigue confirmée sur plusieurs séances.';
    explanation = `Écart moyen de +${formatRpe(metrics.avgDeltaRpe)} RPE effectif (tendance glissante +${formatRpe(rollingAvgDeltaRpe)}, fatigue ${fatigue}/10). On allège la séance suivante (~20 % de volume)${newE1rmSys < currentE1rmSys ? ` et on recale légèrement la courbe de référence (${formatKg(newE1rmSys)} sys)` : ''} pour relancer la progression sans casser le bloc.`;
  }
  // 3. PRIORITY THREE: Confirmed Positive Adaptation (Gentle Curve Upgrade)
  else if (
    !resolvedSession.isDeload &&
    fatigue <= 6 &&
    (twoConsecutiveEasy ||
      (metrics.bestE1rmSystemKg &&
        metrics.bestE1rmReliability === 'high' &&
        metrics.bestE1rmSystemKg >= currentE1rmSys * 1.022 &&
        priorNonDeload.length >= 1 &&
        (priorNonDeload[priorNonDeload.length - 1].bestE1rmSystemKg ?? 0) >= currentE1rmSys * 1.015))
  ) {
    const gainPct = twoConsecutiveEasy ? 0.0175 : 0.015;
    const rawGain = Math.min(2.5, Math.max(1.25, currentE1rmSys * gainPct));
    newE1rmSys = Math.round((currentE1rmSys + rawGain) * 10) / 10;
    decisionType = 'UPGRADE_CURVE';
    decisionBadge = 'RECALIBRATION +';
    decisionTone = 'positive';
    headline = `Progression confirmée : courbe relevée de +${formatKg(rawGain)}.`;
    explanation = `Deux séances consécutives plus faciles que prévu (ΔRPE glissant ${formatRpe(rollingAvgDeltaRpe)}) avec excellente récupération. L’estimation de force système monte à ${formatKg(newE1rmSys)} (e1RM ~${formatAddedKg(newE1rmSys - checkin.bodyweightKg)}) en conservant intacte la structure du bloc.`;
  }
  // 4. HYSTERESIS GUARD: Single Isolated Hard Session -> HOLD!
  else if (!resolvedSession.isDeload && metrics.avgDeltaRpe >= 0.9) {
    decisionType = 'HOLD_ISOLATED';
    decisionBadge = 'MAINTENU (HYSTÉRÉSIS)';
    decisionTone = 'ok';
    headline = 'Séance plus exigeante que prévu — programme volontairement maintenu.';
    explanation = `ΔRPE de +${formatRpe(metrics.avgDeltaRpe)} aujourd’hui, mais tendance glissante maîtrisée (${rollingAvgDeltaRpe >= 0 ? '+' : ''}${formatRpe(rollingAvgDeltaRpe)}). Un seul jour difficile ne justifie pas de modifier la programmation : simple surveillance sur la prochaine séance.`;
  }
  // 5. Gentle Endurance Bias Calibration on Endurance/Rep-Test Sessions
  else if (resolvedSession.type === 'TEST_REP' || resolvedSession.type === 'ENDURANCE') {
    if (metrics.avgDeltaRpe <= -1.0 && fatigue <= 6) {
      newEnduranceBias = Math.min(0.08, Math.round((newEnduranceBias + 0.008) * 1000) / 1000);
      decisionType = 'ENDURANCE_CALIBRATION';
      decisionBadge = 'ENDURANCE EN HAUSSE';
      decisionTone = 'positive';
      headline = 'Très grosse capacité de répétitions sur cette séance.';
      explanation = `Tes séries longues passent nettement plus facilement que prévu (ΔRPE ${formatRpe(metrics.avgDeltaRpe)}). La pente d’endurance de ta courbe est légèrement relevée sans toucher au plan.`;
    }
  }

  // Deload completion note
  if (resolvedSession.isDeload && decisionType === 'HOLD_NOMINAL') {
    decisionBadge = 'DELOAD VALIDÉ';
    headline = 'Séance de décharge parfaitement exécutée.';
    explanation = 'Fatigue réduite tout en gardant la qualité nerveuse. Tu accumules de la fraîcheur pour le bloc suivant.';
  }

  // Informational-only structural joint note (never forces a reduction)
  if (structuralJointPain >= 5) {
    explanation += ` · Suivi articulaire : gêne coude/épaule (${structuralJointPain}/10) notée à titre indicatif (aucune réduction imposée — ajuste librement si elle persiste à l’échauffement).`;
  }

  // Refine personal intra-session fatigue & back-off calibration (skipped if marked as outlier)
  const { updatedCalibration, calibrationNotes } =
    loggedExercises && !isOutlier
      ? refinePersonalCalibration({
          resolvedSession,
          loggedExercises,
          bodyweightKg: checkin.bodyweightKg || profile.bodyweightKg,
          profile
        })
      : {
          updatedCalibration: { ...DEFAULT_CALIBRATION, ...(profile.calibration || {}) },
          calibrationNotes: []
        };

  const fullExplanation =
    calibrationNotes.length > 0
      ? `${explanation} · ${calibrationNotes.join(' · ')}.`
      : explanation;

  const coachDecision = {
    id: `DEC-${Date.now()}`,
    dateIso: new Date().toISOString(),
    sessionId: resolvedSession.id,
    sessionTitle: resolvedSession.title,
    decisionType,
    decisionBadge,
    decisionTone,
    headline,
    explanation: fullExplanation,
    calibrationNotes,
    metricsSnapshot: {
      avgDeltaRpe: metrics.avgDeltaRpe,
      rollingAvgDeltaRpe,
      bestE1rmSystemKg: metrics.bestE1rmSystemKg,
      bestE1rmAddedKg: metrics.bestE1rmAddedKg,
      fatigue,
      sessionRpe,
      maxJointPain: structuralJointPain,
      forearmPain,
      isOutlier,
      e1rmBeforeKg: currentE1rmSys,
      e1rmAfterKg: newE1rmSys
    },
    note
  };

  return {
    newE1rmSystemKg: newE1rmSys,
    newEnduranceBias,
    updatedCalibration,
    nextSessionModifier,
    coachDecision
  };
}

/**
 * Detect any new personal records beaten during a completed session.
 */
export function detectNewRecords(allSets, bodyweightKg, currentRecords) {
  const newPrs = [];
  const todayStr = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });

  // Group best reps per exact added load (strict continuous sets only; never EMOM/clusters)
  const bestByLoad = new Map();
  for (const s of allSets) {
    if (s.isStraightSet === false) continue;
    const key = Math.round(s.addedKg * 100) / 100;
    const prev = bestByLoad.get(key);
    if (!prev || s.reps > prev.reps) {
      bestByLoad.set(key, s);
    }
  }

  const updatedRecords = currentRecords.map((r) => ({ ...r }));

  for (const [addedKg, bestSet] of bestByLoad.entries()) {
    const existingIdx = updatedRecords.findIndex((r) => Math.abs(r.addedKg - addedKg) < 0.01);
    if (existingIdx >= 0) {
      const existing = updatedRecords[existingIdx];
      if (bestSet.reps > existing.reps) {
        const diff = bestSet.reps - existing.reps;
        updatedRecords[existingIdx] = {
          ...existing,
          reps: bestSet.reps,
          bodyweightKg,
          status: 'validated',
          date: todayStr,
          note: `Validé en prépa (+${diff} rep${diff > 1 ? 's' : ''} · RPE ${formatRpe(bestSet.rpe)})`
        };
        newPrs.push({
          addedKg,
          reps: bestSet.reps,
          previousReps: existing.reps
        });
      } else if (bestSet.reps === existing.reps && existing.status === 'historical') {
        updatedRecords[existingIdx] = {
          ...existing,
          bodyweightKg,
          status: 'validated',
          date: todayStr,
          note: `Confirmé en prépa (RPE ${formatRpe(bestSet.rpe)})`
        };
      }
    } else if (addedKg > 67.5 && bestSet.reps >= 1) {
      // Brand new heavy 1RM+ record above historical max!
      updatedRecords.push({
        addedKg,
        reps: bestSet.reps,
        bodyweightKg,
        status: 'validated',
        date: todayStr,
        note: `Nouveau record absolu (RPE ${formatRpe(bestSet.rpe)})`
      });
      newPrs.push({
        addedKg,
        reps: bestSet.reps,
        previousReps: 0
      });
    }
  }

  updatedRecords.sort((a, b) => b.addedKg - a.addedKg);

  return {
    updatedRecords,
    newPrs
  };
}
