/**
 * ELITE PULL-UP COACH — Automated Verification Suite (Apple JavaScriptCore / ESM)
 * Run with:
 *   /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc -m tests/run-tests.mjs
 */

import {
  DEFAULT_PROFILE,
  INITIAL_RECORDS,
  roundToIncrement,
  predictAddedLoadKg,
  predictRepsForLoad,
  estimateE1rmFromSet,
  calculateSystemLoadDrop,
  generateWarmupRamp
} from '../js/engine/curve.js';

import {
  generateMacrocycle,
  resolveSessionPrescriptions,
  determineProgramTier
} from '../js/engine/program.js';

import {
  computeEffectiveDeltaRpe,
  evaluateIntraSessionSet,
  refinePersonalCalibration,
  computeSessionMetrics,
  getSessionAddedTonnageKg,
  getSessionSystemTonnageKg,
  analyzeCompletedSession,
  detectNewRecords
} from '../js/engine/autoregulation.js';

import { store } from '../js/store.js';

let passed = 0;
let failed = 0;

function assert(cond, msg) {
  if (!cond) {
    failed++;
    print(`FAIL: ${msg}`);
  } else {
    passed++;
  }
}

function assertApprox(actual, expected, tol, msg) {
  if (Math.abs(actual - expected) > tol) {
    failed++;
    print(`FAIL: ${msg} (got ${actual}, expected ${expected} ± ${tol})`);
  } else {
    passed++;
  }
}

// 1. Curve calibration against the athlete's real profile (78.5 kg BW, 146 kg system e1RM)
{
  const bw = 78.5;
  const e1rm = 146.0;

  assertApprox(predictAddedLoadKg({ reps: 1, targetRpe: 10, e1rmSystemKg: e1rm, bodyweightKg: bw }).addedKg, 67.5, 0.01, '1RM calibrated to +67.5 kg');
  assertApprox(predictAddedLoadKg({ reps: 2, targetRpe: 10, e1rmSystemKg: e1rm, bodyweightKg: bw }).addedKg, 57.5, 1.25, '2RM calibrated to +57.5 kg');
  assertApprox(predictAddedLoadKg({ reps: 3, targetRpe: 10, e1rmSystemKg: e1rm, bodyweightKg: bw }).addedKg, 55.0, 0.01, '3RM calibrated to +55.0 kg');
  assertApprox(predictAddedLoadKg({ reps: 5, targetRpe: 10, e1rmSystemKg: e1rm, bodyweightKg: bw }).addedKg, 50.0, 0.01, '5RM calibrated to +50.0 kg');
  assertApprox(predictAddedLoadKg({ reps: 7, targetRpe: 10, e1rmSystemKg: e1rm, bodyweightKg: bw }).addedKg, 45.0, 0.01, '7RM calibrated to +45.0 kg');
  assertApprox(predictAddedLoadKg({ reps: 10, targetRpe: 10, e1rmSystemKg: e1rm, bodyweightKg: bw }).addedKg, 40.0, 0.01, '10RM calibrated to +40.0 kg');
  assertApprox(predictAddedLoadKg({ reps: 14, targetRpe: 10, e1rmSystemKg: e1rm, bodyweightKg: bw }).addedKg, 30.0, 0.01, '14RM calibrated to +30.0 kg');
  assertApprox(predictAddedLoadKg({ reps: 20, targetRpe: 10, e1rmSystemKg: e1rm, bodyweightKg: bw }).addedKg, 20.0, 0.01, '20RM calibrated to +20.0 kg');
  assertApprox(predictRepsForLoad({ addedKg: 0, targetRpe: 10, e1rmSystemKg: e1rm, bodyweightKg: bw }), 34, 1, 'PDC max reps calibrated to ~34');

  // Working sets at RPE 8 match real athlete training:
  // 8 reps @ RPE 8 = 10 eff reps -> +40 kg; 3 reps @ RPE 8 = 5 eff reps -> +50 kg
  assertApprox(predictAddedLoadKg({ reps: 8, targetRpe: 8, e1rmSystemKg: e1rm, bodyweightKg: bw }).addedKg, 40.0, 0.01, '8 reps @ RPE 8 predicts +40 kg');
  assertApprox(predictAddedLoadKg({ reps: 3, targetRpe: 8, e1rmSystemKg: e1rm, bodyweightKg: bw }).addedKg, 50.0, 0.01, '3 reps @ RPE 8 predicts +50 kg');

  // Bodyweight fluctuation sensitivity (+2.5 kg heavier today -> -2.5 kg added load)
  const normal = predictAddedLoadKg({ reps: 3, targetRpe: 8, e1rmSystemKg: e1rm, bodyweightKg: 78.5 }).addedKg;
  const heavier = predictAddedLoadKg({ reps: 3, targetRpe: 8, e1rmSystemKg: e1rm, bodyweightKg: 81.0 }).addedKg;
  assertApprox(normal - heavier, 2.5, 0.01, 'Bodyweight shift adjusts added load strictly in system load');

  // Strict 1.25 kg rounding
  assert(roundToIncrement(46.8, 1.25) === 46.25, 'Rounds 46.8 to 46.25');
  assert(roundToIncrement(46.9, 1.25) === 47.5, 'Rounds 46.9 to 47.5');
  assert(roundToIncrement(-5, 1.25) === 0, 'Clamps negative added loads to 0');

  // e1RM back-calculation consistency
  const est = estimateE1rmFromSet({ addedKg: 55, bodyweightKg: 78.5, reps: 3, rpe: 10 });
  assertApprox(est.e1rmSystemKg, 146.0, 0.2, 'e1RM from +55x3 @10 recovers 146.0 kg sys');
  assert(est.reliability === 'high', '3 reps @10 has high reliability');

  // Warmup ramp sanity
  const ramp = generateWarmupRamp(55, 78.5, 1.25);
  assert(ramp.length >= 4 && ramp[0].addedKg === 0 && ramp[ramp.length - 1].addedKg < 55, 'Warmup ramp progressive and strictly below target');
}

// 2. Macrocycle generation & resolution across ALL 54 sessions
{
  const macro = generateMacrocycle(1);
  assert(macro.totalSessions === 54, `Macrocycle has 54 sessions (got ${macro.totalSessions})`);
  assert(macro.blocks.length === 4, 'Macrocycle has 4 blocks');

  let allValid = true;
  for (const s of macro.sessions) {
    const resolved = resolveSessionPrescriptions(s, DEFAULT_PROFILE, 78.5, null, {});
    if (!resolved.title || !resolved.physiologicalGoal || !resolved.rationale || resolved.resolvedExercises.length === 0) {
      allValid = false;
      print(`Invalid session metadata: ${s.id}`);
    }
    for (const ex of resolved.resolvedExercises) {
      if (Number.isNaN(ex.suggestedAddedKg) || ex.suggestedAddedKg < 0) {
        allValid = false;
        print(`Invalid suggestedAddedKg on ${s.id}/${ex.id}: ${ex.suggestedAddedKg}`);
      }
      // Every added load must be a strict multiple of 1.25 kg
      const rem = Math.abs((ex.suggestedAddedKg * 100) % 125);
      if (rem > 0.01 && Math.abs(rem - 125) > 0.01) {
        allValid = false;
        print(`Non-1.25 increment on ${s.id}/${ex.id}: ${ex.suggestedAddedKg}`);
      }
    }
  }
  assert(allValid, 'All 54 sessions resolve cleanly with strict 1.25 kg multiples');

  // Live Top Set -> Back-Off dynamic system drop recalculation
  const s1 = macro.sessions[0];
  const withTop = resolveSessionPrescriptions(s1, DEFAULT_PROFILE, 78.5, null, {
    top_heavy: [{ addedKg: 55, reps: 3, rpe: 8 }]
  });
  const backoff = withTop.resolvedExercises.find((e) => e.id === 'backoffs');
  const expectedDrop = calculateSystemLoadDrop({ topSetAddedKg: 55, bodyweightKg: 78.5, dropFraction: 0.04, incrementKg: 1.25 });
  assert(backoff.suggestedAddedKg === expectedDrop.addedKg, `Back-off dynamically matches -4% of +55 kg top set (${backoff.suggestedAddedKg} === ${expectedDrop.addedKg})`);

  // Verify load monotonicity (Top Set > Back-Off > Submax Volume) on every HEAVY session
  let allMonotonic = true;
  for (const s of macro.sessions.filter((x) => x.type === 'HEAVY')) {
    const r = resolveSessionPrescriptions(s, DEFAULT_PROFILE, 78.5, null, {});
    const [e1, e2, e3] = r.resolvedExercises;
    if (!(e1.suggestedAddedKg > e2.suggestedAddedKg && e2.suggestedAddedKg > e3.suggestedAddedKg)) {
      allMonotonic = false;
      print(`Non-monotonic loads on ${s.id}: ${e1.suggestedAddedKg} -> ${e2.suggestedAddedKg} -> ${e3.suggestedAddedKg}`);
    }
  }
  assert(allMonotonic, 'All HEAVY sessions have strictly monotonic descending loads (Top > Back-Off > Submax)');
}

// 3. Level 1 Intra-Session Autoregulation
{
  const macro = generateMacrocycle(1);
  const resolved = resolveSessionPrescriptions(macro.sessions[0], DEFAULT_PROFILE, 78.5, null, {});
  const backEx = resolved.resolvedExercises.find((e) => e.id === 'backoffs'); // targetRpe 7.5, sets 3

  const onTarget = evaluateIntraSessionSet({
    exercise: backEx,
    loggedSet: { addedKg: 43.75, reps: 5, rpe: 7.5 },
    bodyweightKg: 78.5
  });
  assert(onTarget.action === 'KEEP' && onTarget.message === null, 'On-target set keeps load quietly');

  const tooHard = evaluateIntraSessionSet({
    exercise: backEx,
    loggedSet: { addedKg: 43.75, reps: 5, rpe: 8.5 },
    bodyweightKg: 78.5
  });
  assert(tooHard.action === 'REDUCE' && tooHard.suggestedNextAddedKg < 43.75, 'ΔRPE +1.0 suggests gentle reduction');

  const tooEasy = evaluateIntraSessionSet({
    exercise: backEx,
    loggedSet: { addedKg: 43.75, reps: 5, rpe: 6.5 },
    bodyweightKg: 78.5
  });
  assert(tooEasy.action === 'INCREASE' && tooEasy.suggestedNextAddedKg > 43.75, 'ΔRPE -1.0 authorizes +1.25 kg bump');

  // Rep shortfall test: prescribed 5 reps @ RPE 7.5 (~+45 kg), athlete only gets 4 reps @ RPE 7.5
  const missedRep = evaluateIntraSessionSet({
    exercise: backEx,
    loggedSet: { addedKg: 45, reps: 4, rpe: 7.5 },
    bodyweightKg: 78.5
  });
  assert(missedRep.deltaRpe === 1.0 && missedRep.action === 'REDUCE', `Missing 1 rep at prescribed load triggers +1.0 effective ΔRPE & REDUCE (got ${missedRep.deltaRpe}/${missedRep.action})`);

  // Deliberately heavier load with fewer reps -> NO false shortfall penalty
  const heavierFewerReps = computeEffectiveDeltaRpe({
    exercise: backEx,
    loggedSet: { addedKg: 50, reps: 4, rpe: 7.5 }
  });
  assert(heavierFewerReps === 0, `Heavier load (+5 kg) with 1 fewer rep does not falsely penalize ΔRPE (got ${heavierFewerReps})`);
}

// 4. Level 2 Inter-Session Autoregulation Hysteresis & Safety Override
{
  const macro = generateMacrocycle(1);
  const s1 = resolveSessionPrescriptions(macro.sessions[0], DEFAULT_PROFILE, 78.5, null, {});

  // 4A: Single isolated hard session -> MUST HOLD (anti-overreaction!)
  const hardLogs = {
    top_heavy: [{ addedKg: 50, reps: 3, rpe: 9.0 }],
    backoffs: [
      { addedKg: 42.5, reps: 5, rpe: 9.0 },
      { addedKg: 42.5, reps: 5, rpe: 9.0 },
      { addedKg: 42.5, reps: 5, rpe: 9.0 }
    ],
    submax_vol: [
      { addedKg: 37.5, reps: 8, rpe: 9.0 },
      { addedKg: 37.5, reps: 8, rpe: 9.0 },
      { addedKg: 37.5, reps: 8, rpe: 9.0 }
    ]
  };
  const mHard = computeSessionMetrics({ resolvedSession: s1, loggedExercises: hardLogs, bodyweightKg: 78.5 });
  const isolatedRes = analyzeCompletedSession({
    resolvedSession: s1,
    metrics: mHard,
    checkin: { bodyweightKg: 78.5, fatigue: 7, sessionRpe: 9, elbowPain: 0, shoulderPain: 0, forearmPain: 0 },
    profile: DEFAULT_PROFILE,
    recentHistory: [{ isDeload: false, avgDeltaRpe: 0.0, fatigue: 4, bestE1rmSystemKg: 146.0 }]
  });
  assert(isolatedRes.coachDecision.decisionType === 'HOLD_ISOLATED', `Single hard session holds (got ${isolatedRes.coachDecision.decisionType})`);
  assert(isolatedRes.nextSessionModifier === null, 'Single hard session applies NO modifier');

  // 4B: Second consecutive hard session -> triggers controlled fatigue adjustment!
  const driftRes = analyzeCompletedSession({
    resolvedSession: s1,
    metrics: mHard,
    checkin: { bodyweightKg: 78.5, fatigue: 7, sessionRpe: 9, elbowPain: 0, shoulderPain: 0, forearmPain: 0 },
    profile: DEFAULT_PROFILE,
    recentHistory: [{ isDeload: false, avgDeltaRpe: 1.1, fatigue: 7, bestE1rmSystemKg: 143.0 }]
  });
  assert(driftRes.coachDecision.decisionType === 'FATIGUE_ADJUSTMENT', `2 consecutive hard sessions trigger FATIGUE_ADJUSTMENT (got ${driftRes.coachDecision.decisionType})`);
  assert(driftRes.nextSessionModifier && driftRes.nextSessionModifier.volumeScale < 1, 'Fatigue adjustment reduces next session volume');

  // 4C: Forearm pain 8/10 & elbow pain 5/10 NEVER auto-reduce the next session!
  const painRes = analyzeCompletedSession({
    resolvedSession: s1,
    metrics: mHard,
    checkin: { bodyweightKg: 78.5, fatigue: 5, sessionRpe: 8, elbowPain: 5, shoulderPain: 0, forearmPain: 8 },
    profile: DEFAULT_PROFILE,
    recentHistory: []
  });
  assert(painRes.nextSessionModifier === null, `Pain/forearm pump NEVER forces a next-session reduction (got ${painRes.nextSessionModifier?.type})`);
  assert(painRes.coachDecision.explanation.includes('indicatif'), 'High elbow/shoulder score adds advisory note without forcing deload');

  // 4C-bis: Outlier session (e.g., heavy meal before workout) archives cleanly without touching calibration or e1RM
  const outlierRes = analyzeCompletedSession({
    resolvedSession: s1,
    loggedExercises: hardLogs,
    metrics: mHard,
    checkin: { bodyweightKg: 78.5, fatigue: 8, sessionRpe: 9.5, elbowPain: 0, shoulderPain: 0, forearmPain: 7, isOutlier: true },
    profile: DEFAULT_PROFILE,
    recentHistory: [{ isDeload: false, avgDeltaRpe: 1.1, fatigue: 7, bestE1rmSystemKg: 143.0 }]
  });
  assert(outlierRes.coachDecision.decisionType === 'OUTLIER_EXCLUDED', 'Outlier session marked OUTLIER_EXCLUDED');
  assert(outlierRes.nextSessionModifier === null && outlierRes.updatedCalibration.fatiguePerPriorSet === DEFAULT_PROFILE.calibration.fatiguePerPriorSet, 'Outlier leaves calibration & next session untouched');

  // 4D: Two consecutive easy sessions -> gentle curve upgrade capped <= +2.5 kg
  const easyLogs = {
    top_heavy: [{ addedKg: 50, reps: 3, rpe: 6.5 }],
    backoffs: [
      { addedKg: 42.5, reps: 5, rpe: 6.5 },
      { addedKg: 42.5, reps: 5, rpe: 6.5 },
      { addedKg: 42.5, reps: 5, rpe: 6.5 }
    ],
    submax_vol: [
      { addedKg: 37.5, reps: 8, rpe: 7.0 },
      { addedKg: 37.5, reps: 8, rpe: 7.0 },
      { addedKg: 37.5, reps: 8, rpe: 7.0 }
    ]
  };
  const mEasy = computeSessionMetrics({ resolvedSession: s1, loggedExercises: easyLogs, bodyweightKg: 78.5 });
  const upRes = analyzeCompletedSession({
    resolvedSession: s1,
    metrics: mEasy,
    checkin: { bodyweightKg: 78.5, fatigue: 3, sessionRpe: 7, elbowPain: 0, shoulderPain: 0, forearmPain: 0 },
    profile: DEFAULT_PROFILE,
    recentHistory: [{ isDeload: false, avgDeltaRpe: -0.9, fatigue: 3, bestE1rmSystemKg: 149.0 }]
  });
  assert(upRes.coachDecision.decisionType === 'UPGRADE_CURVE', `2 consecutive easy sessions upgrade curve (got ${upRes.coachDecision.decisionType})`);
  assert(upRes.newE1rmSystemKg > DEFAULT_PROFILE.workingE1rmSystemKg && upRes.newE1rmSystemKg <= DEFAULT_PROFILE.workingE1rmSystemKg + 2.5, 'Curve upgrade bounded safely within +2.5 kg');
}

// 5. Record Detection: Straight sets record PRs; EMOM/Cluster never fake straight-set PRs
{
  const mixedSets = [
    { addedKg: 30, reps: 30, rpe: 8, isStraightSet: false }, // EMOM total reps -> MUST NOT beat 14RM @ +30
    { addedKg: 40, reps: 11, rpe: 9.5, isStraightSet: true }, // Real PR beating 10RM @ +40!
    { addedKg: 70, reps: 1, rpe: 9.5, isStraightSet: true }   // New heavy 1RM PR above 67.5!
  ];
  const { updatedRecords, newPrs } = detectNewRecords(mixedSets, 78.5, INITIAL_RECORDS);
  assert(newPrs.length === 2, `Detected exactly 2 real straight-set PRs (got ${newPrs.length})`);
  const rec30 = updatedRecords.find((r) => r.addedKg === 30);
  const rec40 = updatedRecords.find((r) => r.addedKg === 40);
  const rec70 = updatedRecords.find((r) => r.addedKg === 70);
  assert(rec30.reps === 14, 'EMOM did NOT corrupt +30 kg record');
  assert(rec40.reps === 11 && rec40.status === 'validated', '+40 kg PR updated to 11 reps validated');
  assert(rec70 && rec70.reps === 1 && rec70.status === 'validated', '+70 kg brand new heavy PR inserted at top');
}

// 6. Custom Friend Profile Initialization (2-point curve fit & auto-scaled endurance blocks)
{
  // Friend weighs 82 kg, 1RM +45 kg (127 kg sys), max 18 reps strict BW (steeper curve than main athlete)
  store.initializeCustomProfile({
    bodyweightKg: 82,
    current1rmAddedKg: 45,
    bwMaxReps: 18,
    targetAdded1rmKg: 60,
    incrementKg: 1.25
  });
  const st = store.getState();
  assert(st.profile.bodyweightKg === 82 && st.profile.workingE1rmSystemKg === 127.0, 'Friend profile sets 82 kg BW and 127 kg system e1RM');
  assert(st.profile.enduranceBias < -0.02, `Friend steeper curve gets negative enduranceBias (got ${st.profile.enduranceBias})`);
  assert(st.records[0].addedKg === 45 && st.records[0].reps === 1, 'Friend records start at +45 kg');
  const recBw = st.records.find((r) => r.addedKg === 0);
  assert(recBw && recBw.reps === 18, 'Friend BW record set to 18 reps');

  // Verify Bloc 1 C (BW 3x20 default) auto-scales down cleanly for 18-rep max friend
  const macro = store.getMacrocycle(1);
  const b1c = resolveSessionPrescriptions(macro.sessions[2], st.profile, 82, null, {});
  const bwEx = b1c.resolvedExercises.find((e) => e.id === 'bw_endur');
  assert(bwEx.reps < 18 && bwEx.reps >= 12, `Friend BW endurance target scaled realistically below 18 max (got ${bwEx.reps})`);

  // Verify Bloc 4 A (+40 kg default) auto-scales down cleanly for +45 kg 1RM friend!
  const b4a = resolveSessionPrescriptions(macro.sessions[42], st.profile, 82, null, {});
  const ex40 = b4a.resolvedExercises.find((e) => e.id === 'b4_40');
  assert(ex40.suggestedAddedKg < 30 && ex40.suggestedAddedKg >= 15, `Friend Bloc 4 3x9 scaled safely below +40 kg (got +${ex40.suggestedAddedKg} kg)`);

  // Verify main athlete (+67.5 kg, 78.5 kg) STILL keeps exact +40 kg and 20 reps BW untouched!
  const mainB1c = resolveSessionPrescriptions(macro.sessions[2], DEFAULT_PROFILE, 78.5, null, {});
  const mainBw = mainB1c.resolvedExercises.find((e) => e.id === 'bw_endur');
  const mainB4a = resolveSessionPrescriptions(macro.sessions[42], DEFAULT_PROFILE, 78.5, null, {});
  const mainEx40 = mainB4a.resolvedExercises.find((e) => e.id === 'b4_40');
  assert(mainBw.reps === 20, `Main athlete keeps 20 reps BW untouched (got ${mainBw.reps})`);
  assert(mainEx40.suggestedAddedKg === 40, `Main athlete keeps exact +40 kg untouched (got +${mainEx40.suggestedAddedKg} kg)`);
}

// 7. Intra-session Fatigue Decay & Self-Refining Personal Learning
{
  const macro = generateMacrocycle(1);
  const s1 = resolveSessionPrescriptions(macro.sessions[0], DEFAULT_PROFILE, 78.5, null, {});
  const exTop = s1.resolvedExercises[0];
  const exBack = s1.resolvedExercises[1];
  const exSub = s1.resolvedExercises[2];

  // Immediately on Session 1: Top=+50, Back=+45, End-of-session 3x10=@+30 kg (NOT +35 kg fresh!)
  assert(exTop.suggestedAddedKg === 50, `Session 1 Top Set stays +50 kg fresh (got +${exTop.suggestedAddedKg})`);
  assert(exBack.suggestedAddedKg === 45, `Session 1 Back-Offs stay +45 kg (got +${exBack.suggestedAddedKg})`);
  assert(exSub.suggestedAddedKg === 30 && exSub.freshAddedKg === 35, `Session 1 Ex 3 applies fatigue decay -> +30 kg vs +35 kg fresh (got +${exSub.suggestedAddedKg})`);

  // Simulate the athlete's EXACT real Workout #1 (drop sets +30 -> +26.25 -> +22.5 -> PDC@6 + forearm 8/10)
  const loggedRealSession1 = {
    top_heavy: [{ addedKg: 50, reps: 3, rpe: 9 }],
    backoffs: [
      { addedKg: 45, reps: 5, rpe: 9 },
      { addedKg: 40, reps: 5, rpe: 8 },
      { addedKg: 40, reps: 5, rpe: 8 },
      { addedKg: 40, reps: 5, rpe: 8.5 }
    ],
    submax_vol: [
      { addedKg: 30, reps: 10, rpe: 9.5 },
      { addedKg: 26.25, reps: 10, rpe: 9.5 },
      { addedKg: 22.5, reps: 10, rpe: 8.5 },
      { addedKg: 0, reps: 10, rpe: 6 }
    ]
  };
  const { updatedCalibration } = refinePersonalCalibration({
    resolvedSession: s1,
    loggedExercises: loggedRealSession1,
    bodyweightKg: 78.5,
    profile: DEFAULT_PROFILE
  });
  // Verify Set-1-only + ±0.15%/set cap prevents over-dropping after 1 session!
  const rateShift = updatedCalibration.fatiguePerPriorSet - DEFAULT_PROFILE.calibration.fatiguePerPriorSet;
  assert(rateShift > 0 && rateShift <= 0.00151, `1-session fatigue shift gently capped <= +0.15%/set (got +${(rateShift * 100).toFixed(2)}%/set)`);

  // Verify Session 2 (B1-C1-B) stays strong & realistic after Workout #1 AND nominal comparison works
  const refinedProfile = { ...DEFAULT_PROFILE, calibration: updatedCalibration };
  const s2Cal = resolveSessionPrescriptions(macro.sessions[1], refinedProfile, 78.5, null, {});
  const s2Nom = resolveSessionPrescriptions(macro.sessions[1], refinedProfile, 78.5, null, {}, { useNominal: true });
  assert(s2Cal.resolvedExercises[0].suggestedAddedKg === 46.25, 'Session 2 Clusters stay +46.25 kg');
  assert(s2Cal.resolvedExercises[1].suggestedAddedKg >= 32.5, `Session 2 Volume does NOT crash to +31.25 after 1 off day (got +${s2Cal.resolvedExercises[1].suggestedAddedKg} kg)`);
  assert(s2Nom.resolvedExercises[1].suggestedAddedKg === 33.75, `Nominal comparison shows baseline +33.75 kg (got +${s2Nom.resolvedExercises[1].suggestedAddedKg} kg)`);

  // Verify NO RPE-mode exercise has confusing hardcoded '+35/+40' or '+25/+30' ranges in title/badge
  let noHardcodedKgTitles = true;
  for (const s of macro.sessions) {
    for (const ex of s.exercises) {
      if (ex.loadMode === 'rpe' && /\+\d/.test(`${ex.name} ${ex.badge}`)) {
        noHardcodedKgTitles = false;
        print(`Hardcoded kg found in RPE exercise: ${s.id} -> ${ex.name} / ${ex.badge}`);
      }
    }
  }
  assert(noHardcodedKgTitles, 'Zero RPE-mode exercises contain confusing hardcoded kg ranges in title/badge');

  // Verify back-off drop offset adapts gently (+0.6% max per session)
  const backLearn = refinePersonalCalibration({
    resolvedSession: s1,
    loggedExercises: loggedRealSession1,
    bodyweightKg: 78.5,
    profile: DEFAULT_PROFILE
  });
  assert(backLearn.updatedCalibration.backoffDropOffset > 0 && backLearn.updatedCalibration.backoffDropOffset <= 0.0061, `Back-off drop offset gently capped <= +0.6%/session (got +${(backLearn.updatedCalibration.backoffDropOffset * 100).toFixed(2)}%)`);
}

// 8. v9 Commercial Features: Added Tonnage, System Tonnage, Guided Calibration Session & Strict Legacy Import Preservation
{
  // 8A: Tonnage math (added-only vs system PDC+added) & retroactive calculation on legacy backups
  const macro = generateMacrocycle(1);
  const s1 = resolveSessionPrescriptions(macro.sessions[0], DEFAULT_PROFILE, 78.5, null, {});
  const tonnageLogs = {
    top_heavy: [{ addedKg: 50, reps: 10, rpe: 8 }],
    backoffs: [
      { addedKg: 50, reps: 10, rpe: 8 },
      { addedKg: 50, reps: 10, rpe: 8 }
    ],
    submax_vol: [{ addedKg: 0, reps: 20, rpe: 8 }] // PDC set: 0 kg added tonnage, 1570 kg system tonnage!
  };
  const mTon = computeSessionMetrics({ resolvedSession: s1, loggedExercises: tonnageLogs, bodyweightKg: 78.5 });
  assert(mTon.totalAddedTonnageKg === 1500, `Added tonnage for 3x10@+50 + 20 PDC is strictly 1500 kg (got ${mTon.totalAddedTonnageKg})`);
  assert(mTon.totalSystemTonnageKg === Math.round(30 * (78.5 + 50) + 20 * 78.5), `System tonnage includes PDC cleanly (got ${mTon.totalSystemTonnageKg})`);

  // Legacy history entry without totalAddedTonnageKg computes retroactively from allSets
  const legacyEntry = {
    bodyweightKg: 78.5,
    metrics: {
      totalSystemTonnageKg: 5425,
      allSets: [
        { addedKg: 50, reps: 10 },
        { addedKg: 50, reps: 10 },
        { addedKg: 50, reps: 10 },
        { addedKg: 0, reps: 20 }
      ]
    }
  };
  assert(getSessionAddedTonnageKg(legacyEntry) === 1500, 'Retroactive added tonnage works on pre-v9 backups');
  assert(getSessionSystemTonnageKg(legacyEntry) === 5425, 'System tonnage getter preserves stored value');

  // 8B: Onboarding known records using a multi-rep best set (e.g. +40 kg x 5 + 22 PDC)
  store.initializeCustomProfile({
    bodyweightKg: 75,
    current1rmAddedKg: 40,
    bestSetReps: 5,
    bwMaxReps: 22,
    targetAdded1rmKg: null,
    incrementKg: 1.25
  });
  const stKnown = store.getState();
  assert(stKnown.onboardingCompleted === true && stKnown.calibrationSession === null, 'Known records completes onboarding cleanly');
  assert(stKnown.profile.workingE1rmSystemKg > 75 + 45, `5RM @ +40 kg estimates realistic 1RM > +45 kg (got sys ${stKnown.profile.workingE1rmSystemKg})`);

  // 8C: Guided Séance 0 Calibration (3 tests -> auto Test 2 load -> fitted curve -> launches Bloc 1)
  store.startCalibrationSession({ bodyweightKg: 76, targetAdded1rmKg: 65, incrementKg: 1.25 });
  assert(store.getState().calibrationSession !== null && store.getState().onboardingCompleted === true, 'Calibration session starts cleanly');

  store.logCalibrationStep('heavy', { addedKg: 40, reps: 3, rpe: 9 });
  const est1 = store.getCalibrationEstimate();
  assert(est1.ready && est1.e1rmAddedKg >= 50 && est1.suggestedSubmaxKg > 10 && est1.suggestedSubmaxKg < 40, `Test 1 auto-computes realistic Test 2 submax load (e1RM +${est1.e1rmAddedKg}, Test 2 +${est1.suggestedSubmaxKg})`);

  store.logCalibrationStep('submax', { addedKg: est1.suggestedSubmaxKg, reps: 12, rpe: 9 });
  store.logCalibrationStep('bw', { addedKg: 0, reps: 24, rpe: 9.5 });
  const calDone = store.finishCalibrationSession();
  assert(calDone !== null && store.getState().calibrationSession === null, 'Finishing calibration transitions cleanly to Bloc 1');
  assert(store.getState().currentSessionIndex === 0 && store.getState().records.some((r) => r.status === 'validated'), 'Calibration populates validated test points and starts Bloc 1 Session 1');

  // 8D: CRITICAL INVARIANCE CHECK — Importing Gabriel's exact v2 backup MUST bypass onboarding AND keep his curves 100% unchanged!
  const gabrielBackup = JSON.stringify({
    version: 2,
    profile: { ...DEFAULT_PROFILE },
    macrocycleNumber: 1,
    currentSessionIndex: 1,
    activeModifier: null,
    history: [legacyEntry],
    records: INITIAL_RECORDS
  });
  store.importJson(gabrielBackup);
  const stGab = store.getState();
  assert(stGab.onboardingCompleted === true && stGab.calibrationSession === null, 'Imported Gabriel backup skips onboarding completely');
  assert(stGab.profile.bodyweightKg === 78.5 && stGab.profile.workingE1rmSystemKg === 146.0 && stGab.profile.enduranceBias === 0, 'Imported Gabriel profile & curve parameters are 100% identical');
  assert(stGab.currentSessionIndex === 1 && stGab.history.length === 1, 'Imported Gabriel session index & history are 100% preserved');

  const gabS1 = resolveSessionPrescriptions(macro.sessions[0], stGab.profile, 78.5, null, {});
  assert(
    gabS1.resolvedExercises[0].suggestedAddedKg === 50 &&
    gabS1.resolvedExercises[1].suggestedAddedKg === 45 &&
    gabS1.resolvedExercises[2].suggestedAddedKg === 30,
    `Gabriel Session 1 prescriptions remain bit-for-bit identical (+50 / +45 / +30, got +${gabS1.resolvedExercises[0].suggestedAddedKg} / +${gabS1.resolvedExercises[1].suggestedAddedKg} / +${gabS1.resolvedExercises[2].suggestedAddedKg})`
  );
  assert(stGab.programTier === 'elite', 'Gabriel automatically stays on elite tier');
}

// 9. Adaptive 3-Tier Engine (<1.25x Foundations, 1.25-1.47x Progression, >=1.48x Elite)
{
  // 9A: Tier detection boundaries
  assert(determineProgramTier({ bodyweightKg: 75, workingE1rmSystemKg: 85 }) === 'foundations', '+10 kg @ 75 BW selects foundations');
  assert(determineProgramTier({ bodyweightKg: 75, workingE1rmSystemKg: 100 }) === 'progression', '+25 kg @ 75 BW selects progression');
  assert(determineProgramTier({ bodyweightKg: 75, workingE1rmSystemKg: 110 }) === 'progression', '+35 kg @ 75 BW selects progression');
  assert(determineProgramTier({ bodyweightKg: 78.5, workingE1rmSystemKg: 146 }) === 'elite', '+67.5 kg @ 78.5 BW selects elite');

  // 9B: All 54 sessions of Foundations (+10 kg, 10 PDC) & Progression (+25 kg, 15 PDC) resolve cleanly
  const p10 = { ...DEFAULT_PROFILE, bodyweightKg: 75, workingE1rmSystemKg: 85, enduranceBias: 0.1, knownBwMaxReps: 10 };
  const m10 = generateMacrocycle(1, 'foundations');
  assert(m10.totalSessions === 54, 'Foundations macrocycle has 54 sessions');
  let fValid = true;
  for (const s of m10.sessions) {
    const r = resolveSessionPrescriptions(s, p10, 75, null, {});
    for (const ex of r.resolvedExercises) {
      if (Number.isNaN(ex.suggestedAddedKg) || ex.suggestedAddedKg < 0 || ex.reps <= 0) fValid = false;
      // Foundations must NEVER prescribe >10 straight BW reps to a 10-rep max athlete!
      if (!ex.isEmom && !ex.isTest && ex.suggestedAddedKg === 0 && ex.reps > 10) {
        fValid = false;
        print(`Impossible BW reps on foundations ${s.id}/${ex.id}: ${ex.reps}`);
      }
    }
  }
  assert(fValid, 'All 54 Foundations sessions resolve with realistic loads & feasible BW reps');
  const f1 = resolveSessionPrescriptions(m10.sessions[0], p10, 75, null, {});
  assert(f1.resolvedExercises[0].suggestedAddedKg === 5 && f1.resolvedExercises[0].effectiveSets === 4, 'Foundations S1 gives real multi-set weighted work (4x3 @ +5 kg)');
  assert(f1.resolvedExercises[1].reps === 6, `Foundations S1 BW volume scales to 6 reps for 10 PDC max (got ${f1.resolvedExercises[1].reps})`);

  // 9C: Progression (+25 kg, 15 PDC) gets multi-set heavy work, NO duplicate PDC after EMOM, and realistic Block 4 records!
  const p25 = { ...DEFAULT_PROFILE, bodyweightKg: 75, workingE1rmSystemKg: 100, enduranceBias: 0.036, knownBwMaxReps: 15 };
  const m25 = generateMacrocycle(1, 'progression');
  assert(m25.totalSessions === 54, 'Progression macrocycle has 54 sessions');
  const pr1 = resolveSessionPrescriptions(m25.sessions[0], p25, 75, null, {});
  const pr3 = resolveSessionPrescriptions(m25.sessions[2], p25, 75, null, {});
  const pr52 = resolveSessionPrescriptions(m25.sessions[51], p25, 75, null, {});
  assert(pr1.resolvedExercises[0].effectiveSets === 3 && pr1.resolvedExercises[0].suggestedAddedKg >= 12.5, 'Progression S1 prescribes 3 heavy working sets (not a timid single)');
  assert(pr3.resolvedExercises[1].isEmom && pr3.resolvedExercises[2].suggestedAddedKg > 0, 'Progression S3 follows PDC EMOM with weighted volume (no duplicate PDC block)');
  assert(pr52.resolvedExercises[1].suggestedAddedKg === 15 && pr52.resolvedExercises[1].name.includes('+15 kg'), `Progression Record Day scales to +15 kg (not +40 kg, got ${pr52.resolvedExercises[1].name})`);

  // 9D: Store auto-assigns tier on onboarding/calibration cleanly
  store.initializeCustomProfile({ bodyweightKg: 75, current1rmAddedKg: 25, bestSetReps: 1, bwMaxReps: 15, targetAdded1rmKg: 40, incrementKg: 1.25 });
  assert(store.getState().programTier === 'progression', 'Onboarding +25 kg auto-selects progression tier');
  store.initializeCustomProfile({ bodyweightKg: 75, current1rmAddedKg: 10, bestSetReps: 1, bwMaxReps: 10, targetAdded1rmKg: 25, incrementKg: 1.25 });
  assert(store.getState().programTier === 'foundations', 'Onboarding +10 kg auto-selects foundations tier');
}

print(`\n=== ELITE PULL-UP COACH TEST SUITE ===`);
print(`PASSED: ${passed} | FAILED: ${failed}`);
if (failed > 0) {
  throw new Error(`${failed} test(s) failed`);
}
