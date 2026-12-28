/**
 * ELITE PULL-UP COACH — Persistent Local Store (Offline-First, iOS-Safe)
 *
 * Persists every logged set immediately to localStorage so iPhone Safari
 * tab suspension or screen lock never loses mid-workout data.
 */

import {
  DEFAULT_CALIBRATION,
  DEFAULT_PROFILE,
  INITIAL_RECORDS,
  estimateE1rmFromSet,
  predictRepsForLoad,
  roundToIncrement,
  solveEnduranceBias,
  solveEnduranceBiasFromPoints,
  formatAddedKg
} from './engine/curve.js';
import { generateMacrocycle, resolveSessionPrescriptions, determineProgramTier } from './engine/program.js';
import {
  evaluateIntraSessionSet,
  computeSessionMetrics,
  analyzeCompletedSession,
  detectNewRecords
} from './engine/autoregulation.js';

const STORAGE_KEY = 'elite_pullup_coach_state_v1';

function createInitialState({ onboardingCompleted = false, programTier = 'elite' } = {}) {
  const macro = generateMacrocycle(1, programTier);
  const firstSession = macro.sessions[0];
  return {
    version: 3,
    onboardingCompleted,
    programTier,
    calibrationSession: null,
    profile: { ...DEFAULT_PROFILE, calibration: { ...DEFAULT_CALIBRATION } },
    macrocycleNumber: 1,
    currentSessionIndex: 0,
    activeModifier: null,
    activeWorkout: createEmptyDraft(firstSession.id, DEFAULT_PROFILE.bodyweightKg),
    history: [],
    records: INITIAL_RECORDS.map((r) => ({ ...r })),
    decisionLog: [
      {
        id: 'DEC-INIT',
        dateIso: new Date().toISOString(),
        sessionId: 'INIT',
        sessionTitle: 'Calibrage initial validé',
        decisionType: 'INIT',
        decisionBadge: 'DÉPART DIRECT · BLOC 1',
        decisionTone: 'positive',
        headline: 'Profil calibré sur 78,5 kg PDC · 1RM système 146,0 kg (+67,5 kg).',
        explanation:
          'Courbe individuelle ancrée sur tes performances réelles (3×6 @ +45, 3×8 @ +40, 3×10 @ +35, 34 PDC). Départ direct au Bloc 1 sans calibration préalable, file séquentielle libre sans calendrier imposé.',
        metricsSnapshot: {
          avgDeltaRpe: 0,
          rollingAvgDeltaRpe: 0,
          e1rmBeforeKg: 146.0,
          e1rmAfterKg: 146.0
        },
        note: ''
      }
    ],
    lastVerdict: null
  };
}

function createEmptyDraft(sessionId, bodyweightKg) {
  return {
    sessionId,
    bodyweightKg,
    startedAt: null,
    loggedExercises: {},
    overridesByExercise: {}
  };
}

function normalizeAndMigrateState(parsed) {
  // Any existing saved state or imported backup bypasses onboarding strictly
  // and keeps 100% of its profile, curve, calibration, history, and records untouched!
  const tempProfile = {
    ...DEFAULT_PROFILE,
    ...(parsed.profile || {}),
    calibration: { ...DEFAULT_CALIBRATION, ...(parsed.profile?.calibration || {}) },
    theme: parsed.profile?.theme === 'dark' ? 'dark' : 'light'
  };
  const resolvedTier =
    parsed.programTier === 'foundations' || parsed.programTier === 'progression' || parsed.programTier === 'elite'
      ? parsed.programTier
      : determineProgramTier(tempProfile);

  const merged = {
    ...createInitialState({ onboardingCompleted: true, programTier: resolvedTier }),
    ...parsed,
    programTier: resolvedTier,
    onboardingCompleted: parsed.onboardingCompleted === false ? false : true,
    calibrationSession: parsed.calibrationSession || null,
    profile: tempProfile
  };

  if ((parsed.version || 1) < 2) {
    if (merged.activeModifier && merged.activeModifier.type === 'PROTECTIVE') {
      merged.activeModifier = null;
    }
    if ((merged.profile.calibration.fatigueSamples || 0) <= 2 && merged.profile.calibration.fatiguePerPriorSet > 0.0105) {
      merged.profile.calibration.fatiguePerPriorSet = 0.0102;
    }
    if ((merged.profile.calibration.backoffSamples || 0) <= 2 && Math.abs(merged.profile.calibration.backoffDropOffset || 0) > 0.006) {
      merged.profile.calibration.backoffDropOffset =
        Math.sign(merged.profile.calibration.backoffDropOffset) * 0.006;
    }
  }
  merged.version = 3;

  return merged;
}

class CoachStore {
  constructor() {
    this.listeners = new Set();
    this.macroCache = new Map();
    this.state = this.load();
    this.ensureDraftMatchesCurrentSession();
  }

  load() {
    try {
      if (typeof localStorage === 'undefined') return createInitialState();
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createInitialState();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || !parsed.profile) {
        return createInitialState();
      }
      return normalizeAndMigrateState(parsed);
    } catch {
      return createInitialState();
    }
  }

  save() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      }
    } catch {
      // Ignore storage quota errors gracefully
    }
    this.notify();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify() {
    for (const fn of this.listeners) {
      try {
        fn(this.state);
      } catch (err) {
        console.error('Store listener error:', err);
      }
    }
  }

  getState() {
    return this.state;
  }

  getMacrocycle(num = this.state.macrocycleNumber) {
    const tier = this.state.programTier || determineProgramTier(this.state.profile);
    const key = `${num}:${tier}`;
    if (!this.macroCache.has(key)) {
      this.macroCache.set(key, generateMacrocycle(num, tier));
    }
    return this.macroCache.get(key);
  }

  getCurrentSessionTemplate() {
    const macro = this.getMacrocycle(this.state.macrocycleNumber);
    const idx = Math.max(0, Math.min(macro.sessions.length - 1, this.state.currentSessionIndex));
    return macro.sessions[idx];
  }

  ensureDraftMatchesCurrentSession() {
    const current = this.getCurrentSessionTemplate();
    if (!this.state.activeWorkout || this.state.activeWorkout.sessionId !== current.id) {
      this.state.activeWorkout = createEmptyDraft(current.id, this.state.profile.bodyweightKg);
    }
  }

  getCurrentResolvedSession(options = {}) {
    this.ensureDraftMatchesCurrentSession();
    const template = this.getCurrentSessionTemplate();
    return resolveSessionPrescriptions(
      template,
      this.state.profile,
      this.state.activeWorkout.bodyweightKg,
      this.state.activeModifier,
      this.state.activeWorkout.loggedExercises,
      options
    );
  }

  setTodayBodyweight(bwKg) {
    const val = Math.max(40, Math.min(160, Math.round(Number(bwKg) * 10) / 10));
    if (Number.isNaN(val)) return;
    this.state.activeWorkout.bodyweightKg = val;
    this.state.profile.bodyweightKg = val;
    this.save();
  }

  logSet(exerciseId, { addedKg, reps, rpe, note = '' }) {
    const resolved = this.getCurrentResolvedSession();
    const exercise = resolved.resolvedExercises.find((e) => e.id === exerciseId);
    if (!exercise) return null;

    if (!this.state.activeWorkout.startedAt) {
      this.state.activeWorkout.startedAt = new Date().toISOString();
    }

    const existing = this.state.activeWorkout.loggedExercises[exerciseId] || [];
    const cleanSet = {
      setIndex: existing.length + 1,
      addedKg: Math.max(0, Math.round(Number(addedKg) * 100) / 100),
      reps: Math.max(1, Math.round(Number(reps))),
      rpe: Math.max(5, Math.min(10, Math.round(Number(rpe) * 2) / 2)),
      note: (note || '').trim(),
      timestamp: new Date().toISOString()
    };

    const evaluation = evaluateIntraSessionSet({
      exercise,
      loggedSet: cleanSet,
      bodyweightKg: this.state.activeWorkout.bodyweightKg,
      incrementKg: this.state.profile.incrementKg,
      enduranceBias: this.state.profile.enduranceBias
    });

    const entry = { ...cleanSet, evaluation };
    this.state.activeWorkout.loggedExercises[exerciseId] = [...existing, entry];

    // Clear manual override once a set is logged unless user re-applies next suggestion
    delete this.state.activeWorkout.overridesByExercise[exerciseId];
    this.state.lastVerdict = null;
    this.save();
    return entry;
  }

  deleteLastSet(exerciseId) {
    const arr = this.state.activeWorkout.loggedExercises[exerciseId];
    if (!arr || arr.length === 0) return;
    this.state.activeWorkout.loggedExercises[exerciseId] = arr.slice(0, -1);
    delete this.state.activeWorkout.overridesByExercise[exerciseId];
    this.save();
  }

  applyAutoregOverride(exerciseId, suggestedAddedKg) {
    this.state.activeWorkout.overridesByExercise[exerciseId] = suggestedAddedKg;
    this.save();
  }

  completeCurrentSession(checkinInput) {
    const resolved = this.getCurrentResolvedSession();
    const bw = this.state.activeWorkout.bodyweightKg || this.state.profile.bodyweightKg;

    const metrics = computeSessionMetrics({
      resolvedSession: resolved,
      loggedExercises: this.state.activeWorkout.loggedExercises,
      bodyweightKg: bw,
      enduranceBias: this.state.profile.enduranceBias,
      calibration: this.state.profile.calibration
    });

    const checkin = {
      bodyweightKg: bw,
      fatigue: Number(checkinInput.fatigue ?? 4),
      sessionRpe: Number(checkinInput.sessionRpe ?? 8),
      elbowPain: Number(checkinInput.elbowPain ?? 0),
      shoulderPain: Number(checkinInput.shoulderPain ?? 0),
      forearmPain: Number(checkinInput.forearmPain ?? 0),
      isOutlier: Boolean(checkinInput.isOutlier),
      note: (checkinInput.note || '').trim()
    };

    const analysis = analyzeCompletedSession({
      resolvedSession: resolved,
      loggedExercises: this.state.activeWorkout.loggedExercises,
      metrics,
      checkin,
      profile: this.state.profile,
      recentHistory: this.state.history.map((h) => ({
        isDeload: h.isDeload,
        isOutlier: Boolean(h.checkin?.isOutlier),
        avgDeltaRpe: h.metrics.avgDeltaRpe,
        fatigue: h.checkin.fatigue,
        bestE1rmSystemKg: h.metrics.bestE1rmSystemKg
      }))
    });

    const prCheck = detectNewRecords(metrics.allSets, bw, this.state.records);

    // Update profile with calibrated model values & learned fatigue/backoff calibration
    this.state.profile.workingE1rmSystemKg = analysis.newE1rmSystemKg;
    this.state.profile.enduranceBias = analysis.newEnduranceBias;
    this.state.profile.calibration = analysis.updatedCalibration;
    this.state.profile.bodyweightKg = bw;

    // Keep knownBwMaxReps synced when athlete validates a new BW PR
    const bwRec = prCheck.updatedRecords.find((r) => r.addedKg === 0);
    if (bwRec && bwRec.reps > (this.state.profile.knownBwMaxReps || 0)) {
      this.state.profile.knownBwMaxReps = bwRec.reps;
    }

    // Persist records & next-session modifier
    this.state.records = prCheck.updatedRecords;
    this.state.activeModifier = analysis.nextSessionModifier;

    // Append completed session to history
    const completedRecord = {
      id: `LOG-${Date.now()}`,
      sessionId: resolved.id,
      macrocycle: resolved.macrocycle,
      blockId: resolved.blockId,
      blockCode: resolved.blockCode,
      blockShortName: resolved.blockShortName,
      blockColor: resolved.blockColor,
      cycleInBlock: resolved.cycleInBlock,
      slot: resolved.slot,
      title: resolved.title,
      type: resolved.type,
      isDeload: resolved.isDeload,
      completedAt: new Date().toISOString(),
      bodyweightKg: bw,
      metrics,
      checkin,
      coachDecision: analysis.coachDecision,
      newPrs: prCheck.newPrs
    };

    this.state.history.push(completedRecord);
    this.state.decisionLog.unshift(analysis.coachDecision);
    if (this.state.decisionLog.length > 100) {
      this.state.decisionLog = this.state.decisionLog.slice(0, 100);
    }

    // Advance sequential queue (roll over seamlessly to Macrocycle N+1 after session 54,
    // automatically promoting tier if the athlete leveled up!)
    const macro = this.getMacrocycle(this.state.macrocycleNumber);
    if (this.state.currentSessionIndex + 1 < macro.sessions.length) {
      this.state.currentSessionIndex += 1;
    } else {
      this.state.macrocycleNumber += 1;
      this.state.currentSessionIndex = 0;
      this.state.programTier = determineProgramTier(this.state.profile);
    }

    const nextTemplate = this.getCurrentSessionTemplate();
    this.state.activeWorkout = createEmptyDraft(nextTemplate.id, bw);
    this.state.lastVerdict = {
      completedSession: completedRecord,
      nextSessionTitle: `${nextTemplate.blockCode} · Cycle ${nextTemplate.cycleInBlock} · ${nextTemplate.title}`
    };

    this.save();
    return completedRecord;
  }

  dismissLastVerdict() {
    this.state.lastVerdict = null;
    this.save();
  }

  jumpToSessionIndex(index) {
    const macro = this.getMacrocycle(this.state.macrocycleNumber);
    const bounded = Math.max(0, Math.min(macro.sessions.length - 1, index));
    this.state.currentSessionIndex = bounded;
    const nextTemplate = this.getCurrentSessionTemplate();
    this.state.activeWorkout = createEmptyDraft(nextTemplate.id, this.state.profile.bodyweightKg);
    this.state.lastVerdict = null;
    this.save();
  }

  updateProfile(patch) {
    this.state.profile = { ...this.state.profile, ...patch };
    if (patch.bodyweightKg) {
      this.state.activeWorkout.bodyweightKg = patch.bodyweightKg;
    }
    // Before Session 1 is archived, keep tier synced if user edits their base 1RM or BW
    if (this.state.history.length === 0 && (patch.workingE1rmSystemKg || patch.bodyweightKg)) {
      this.state.programTier = determineProgramTier(this.state.profile);
      this.ensureDraftMatchesCurrentSession();
    }
    this.save();
  }

  clearActiveModifier() {
    this.state.activeModifier = null;
    this.save();
  }

  resetCalibration() {
    this.state.profile.calibration = { ...DEFAULT_CALIBRATION };
    this.save();
  }

  exportJson() {
    return JSON.stringify(this.state, null, 2);
  }

  importJson(jsonStr) {
    const parsed = JSON.parse(jsonStr);
    if (!parsed || !parsed.profile || !Array.isArray(parsed.history)) {
      throw new Error('Format de sauvegarde invalide.');
    }
    this.state = normalizeAndMigrateState({ ...parsed, onboardingCompleted: true });
    this.ensureDraftMatchesCurrentSession();
    this.save();
  }

  resetAll() {
    const prevTheme = this.state.profile?.theme || 'light';
    const prevSound = this.state.profile?.restSoundEnabled ?? true;
    this.state = createInitialState({ onboardingCompleted: false });
    this.state.profile.theme = prevTheme;
    this.state.profile.restSoundEnabled = prevSound;
    this.save();
  }

  openOnboardingFlow() {
    this.state.onboardingCompleted = false;
    this.save();
  }

  skipOnboarding() {
    this.state.onboardingCompleted = true;
    this.save();
  }

  /**
   * Initialize a tailored athlete profile from known records (supports 1RM OR any best heavy set like 3RM/5RM!)
   * plus optional strict bodyweight max reps to calibrate the individual force-endurance slope.
   */
  initializeCustomProfile({
    bodyweightKg,
    current1rmAddedKg,
    bestSetReps = 1,
    bwMaxReps = null,
    targetAdded1rmKg,
    incrementKg = 1.25,
    extraValidatedRecords = []
  }) {
    const prevTheme = this.state.profile?.theme || 'light';
    const prevSound = this.state.profile?.restSoundEnabled ?? true;
    const inc = Number(incrementKg) > 0 ? Number(incrementKg) : 1.25;
    const bw = Math.max(45, Math.min(150, Math.round(Number(bodyweightKg) * 10) / 10));
    const enteredLoad = Math.max(0, Math.min(130, roundToIncrement(Number(current1rmAddedKg), inc, false)));
    const reps = Math.max(1, Math.min(20, Math.round(Number(bestSetReps) || 1)));

    let e1rmSys = Math.round((bw + enteredLoad) * 10) / 10;
    let added1rm = enteredLoad;
    if (reps > 1) {
      const est = estimateE1rmFromSet({ addedKg: enteredLoad, bodyweightKg: bw, reps, rpe: 10, enduranceBias: 0 });
      if (est && est.e1rmSystemKg > bw) {
        e1rmSys = est.e1rmSystemKg;
        added1rm = Math.max(inc, roundToIncrement(est.e1rmAddedKg, inc, false));
      }
    } else {
      added1rm = Math.max(inc, enteredLoad);
      e1rmSys = Math.round((bw + added1rm) * 10) / 10;
    }

    const rawTarget = Number(targetAdded1rmKg);
    const target =
      !Number.isNaN(rawTarget) && rawTarget > added1rm
        ? Math.min(150, roundToIncrement(rawTarget, inc, false))
        : Math.min(150, roundToIncrement(added1rm + 12.5, inc, false));

    const enduranceBias = bwMaxReps
      ? solveEnduranceBias({ bodyweightKg: bw, e1rmSystemKg: e1rmSys, bwMaxReps: Number(bwMaxReps) })
      : 0;

    return this._commitCalibratedProfile({
      bw,
      added1rm,
      e1rmSys,
      enduranceBias,
      target,
      inc,
      bwMaxReps,
      prevTheme,
      prevSound,
      validatedPoints: [
        ...(reps === 1
          ? [{ addedKg: added1rm, reps: 1, note: '1RM de départ' }]
          : [{ addedKg: enteredLoad, reps, note: `Réf. ${reps}RM de départ` }]),
        ...(bwMaxReps ? [{ addedKg: 0, reps: Math.round(Number(bwMaxReps)), note: 'Max PDC de départ' }] : []),
        ...extraValidatedRecords
      ],
      headline: `Profil calibré : ${bw} kg PDC · 1RM estimé ${formatAddedKg(added1rm)}${bwMaxReps ? ` · ${bwMaxReps} reps PDC` : ''}.`,
      explanation: `Ta courbe personnelle Charge–Répétitions est ajustée sur ton poids de corps et ta pente force/endurance (biais ${enduranceBias >= 0 ? '+' : ''}${Math.round(enduranceBias * 100)} %). Les 54 séances sont prêtes vers ${formatAddedKg(target)} et s’affineront automatiquement à chaque séance.`
    });
  }

  /**
   * Start Guided Calibration Session ("Séance 0") for athletes who don't know their maxes.
   */
  startCalibrationSession({ bodyweightKg, targetAdded1rmKg = null, incrementKg = 1.25 }) {
    const prevTheme = this.state.profile?.theme || 'light';
    const prevSound = this.state.profile?.restSoundEnabled ?? true;
    const inc = Number(incrementKg) > 0 ? Number(incrementKg) : 1.25;
    const bw = Math.max(45, Math.min(150, Math.round(Number(bodyweightKg) * 10) / 10));
    const parsedTarget = Number(targetAdded1rmKg);

    const base = createInitialState({ onboardingCompleted: true });
    base.profile = {
      ...DEFAULT_PROFILE,
      bodyweightKg: bw,
      incrementKg: inc,
      targetAdded1rmKg: !Number.isNaN(parsedTarget) && parsedTarget >= 5 ? parsedTarget : 0,
      theme: prevTheme,
      restSoundEnabled: prevSound
    };
    base.activeWorkout.bodyweightKg = bw;
    base.calibrationSession = {
      bodyweightKg: bw,
      targetAdded1rmKg: !Number.isNaN(parsedTarget) && parsedTarget >= 5 ? parsedTarget : null,
      incrementKg: inc,
      startedAt: new Date().toISOString(),
      steps: {
        heavy: null,
        submax: null,
        bw: null
      }
    };
    this.state = base;
    this.save();
  }

  setCalibrationBodyweight(bwKg) {
    if (!this.state.calibrationSession) return;
    const val = Math.max(45, Math.min(150, Math.round(Number(bwKg) * 10) / 10));
    if (Number.isNaN(val)) return;
    this.state.calibrationSession.bodyweightKg = val;
    this.state.profile.bodyweightKg = val;
    this.save();
  }

  logCalibrationStep(stepKey, { addedKg, reps, rpe }) {
    if (!this.state.calibrationSession || !['heavy', 'submax', 'bw'].includes(stepKey)) return null;
    const clean = {
      addedKg: stepKey === 'bw' ? 0 : Math.max(0, Math.round(Number(addedKg) * 100) / 100),
      reps: Math.max(1, Math.round(Number(reps))),
      rpe: Math.max(6, Math.min(10, Math.round(Number(rpe) * 2) / 2)),
      timestamp: new Date().toISOString()
    };
    this.state.calibrationSession.steps[stepKey] = clean;
    this.save();
    return clean;
  }

  deleteCalibrationStep(stepKey) {
    if (!this.state.calibrationSession || !['heavy', 'submax', 'bw'].includes(stepKey)) return;
    this.state.calibrationSession.steps[stepKey] = null;
    this.save();
  }

  /**
   * Compute live preview of the athlete's curve during Séance 0 Calibration.
   */
  getCalibrationEstimate() {
    const cal = this.state.calibrationSession;
    if (!cal) return null;
    const bw = cal.bodyweightKg || this.state.profile.bodyweightKg;
    const inc = cal.incrementKg || this.state.profile.incrementKg || 1.25;
    const { heavy, submax, bw: bwStep } = cal.steps;

    let e1rmSys = null;
    if (heavy) {
      const est = estimateE1rmFromSet({
        addedKg: heavy.addedKg,
        bodyweightKg: bw,
        reps: heavy.reps,
        rpe: heavy.rpe,
        enduranceBias: 0
      });
      if (est) e1rmSys = est.e1rmSystemKg;
    } else if (submax) {
      const est = estimateE1rmFromSet({
        addedKg: submax.addedKg,
        bodyweightKg: bw,
        reps: submax.reps,
        rpe: submax.rpe,
        enduranceBias: 0
      });
      if (est) e1rmSys = est.e1rmSystemKg;
    } else if (bwStep) {
      const est = estimateE1rmFromSet({
        addedKg: 0,
        bodyweightKg: bw,
        reps: bwStep.reps,
        rpe: bwStep.rpe,
        enduranceBias: 0
      });
      if (est) e1rmSys = est.e1rmSystemKg;
    }

    if (!e1rmSys || e1rmSys <= bw) {
      return {
        ready: false,
        e1rmSystemKg: null,
        e1rmAddedKg: null,
        suggestedSubmaxKg: roundToIncrement(Math.max(10, bw * 0.2), inc, false),
        enduranceBias: 0,
        profileLabel: 'En attente du Test 1'
      };
    }

    const e1rmAddedKg = Math.max(inc, roundToIncrement(e1rmSys - bw, inc, false));
    // Target ~73% of estimated system 1RM (~10-14 reps clean at RPE 9)
    const suggestedSubmaxKg = roundToIncrement(e1rmSys * 0.73 - bw, inc, false);

    const subPoints = [];
    if (submax) subPoints.push(submax);
    if (bwStep) subPoints.push({ addedKg: 0, reps: bwStep.reps, rpe: bwStep.rpe });

    const enduranceBias =
      subPoints.length > 0
        ? solveEnduranceBiasFromPoints({ bodyweightKg: bw, e1rmSystemKg: e1rmSys, points: subPoints })
        : 0;

    const profileLabel =
      enduranceBias >= 0.025
        ? 'Profil Endurant'
        : enduranceBias <= -0.025
          ? 'Profil Force / Explosif'
          : 'Profil Équilibré';

    return {
      ready: true,
      e1rmSystemKg: Math.round(e1rmSys * 10) / 10,
      e1rmAddedKg,
      suggestedSubmaxKg,
      enduranceBias,
      profileLabel
    };
  }

  /**
   * Finalize Séance 0 Calibration, lock in the fitted curve & starting records,
   * and launch Macrocycle 1 · Bloc 1 · Séance 1 cleanly.
   */
  finishCalibrationSession() {
    const cal = this.state.calibrationSession;
    if (!cal) return null;
    const est = this.getCalibrationEstimate();
    if (!est || !est.ready) return null;

    const prevTheme = this.state.profile?.theme || 'light';
    const prevSound = this.state.profile?.restSoundEnabled ?? true;
    const bw = cal.bodyweightKg || this.state.profile.bodyweightKg;
    const inc = cal.incrementKg || 1.25;
    const { heavy, submax, bw: bwStep } = cal.steps;

    const validatedPoints = [];
    if (heavy) validatedPoints.push({ addedKg: heavy.addedKg, reps: heavy.reps, note: `Test 1 · @RPE ${heavy.rpe}` });
    if (submax) validatedPoints.push({ addedKg: submax.addedKg, reps: submax.reps, note: `Test 2 · @RPE ${submax.rpe}` });
    if (bwStep) validatedPoints.push({ addedKg: 0, reps: bwStep.reps, note: `Test 3 PDC · @RPE ${bwStep.rpe}` });

    const userTarget = Number(cal.targetAdded1rmKg);
    const target =
      !Number.isNaN(userTarget) && userTarget > est.e1rmAddedKg
        ? Math.min(150, roundToIncrement(userTarget, inc, false))
        : Math.min(150, roundToIncrement(est.e1rmAddedKg + 12.5, inc, false));

    const bwEstMax = bwStep ? Math.round(bwStep.reps + (10 - bwStep.rpe)) : null;

    return this._commitCalibratedProfile({
      bw,
      added1rm: est.e1rmAddedKg,
      e1rmSys: est.e1rmSystemKg,
      enduranceBias: est.enduranceBias,
      target,
      inc,
      bwMaxReps: bwEstMax,
      prevTheme,
      prevSound,
      validatedPoints,
      headline: `Calibration terminée : 1RM estimé ${formatAddedKg(est.e1rmAddedKg)} · ${est.profileLabel}.`,
      explanation: `Tes tests (Force${submax ? ' + Sous-max' : ''}${bwStep ? ' + PDC' : ''}) ont calibré automatiquement ta courbe individuelle (biais ${est.enduranceBias >= 0 ? '+' : ''}${Math.round(est.enduranceBias * 100)} %). Tes 54 séances sont prêtes vers ${formatAddedKg(target)} !`
    });
  }

  _commitCalibratedProfile({
    bw,
    added1rm,
    e1rmSys,
    enduranceBias,
    target,
    inc,
    bwMaxReps,
    prevTheme,
    prevSound,
    validatedPoints,
    headline,
    explanation
  }) {
    const candidateLoads = [
      added1rm,
      ...validatedPoints.map((p) => p.addedKg),
      60, 55, 50, 45, 40, 35, 30, 25, 20, 15, 10, 0
    ]
      .filter((kg) => kg <= added1rm + 0.01 && kg >= 0)
      .filter((kg, idx, arr) => arr.findIndex((x) => Math.abs(x - kg) < 0.01) === idx)
      .sort((a, b) => b - a);

    const customRecords = candidateLoads.map((kg) => {
      const matched = validatedPoints.find((p) => Math.abs(p.addedKg - kg) < 0.01);
      if (matched) {
        return {
          addedKg: kg,
          reps: matched.reps,
          bodyweightKg: bw,
          status: 'validated',
          date: 'Calibré',
          note: matched.note
        };
      }
      return {
        addedKg: kg,
        reps:
          kg === added1rm
            ? 1
            : kg === 0 && bwMaxReps
              ? Math.round(Number(bwMaxReps))
              : predictRepsForLoad({
                  addedKg: kg,
                  targetRpe: 10,
                  e1rmSystemKg: e1rmSys,
                  bodyweightKg: bw,
                  enduranceBias
                }),
        bodyweightKg: bw,
        status: 'historical',
        date: 'Estimé',
        note: 'Estimé sur ta courbe'
      };
    });

    const nextProfile = {
      ...DEFAULT_PROFILE,
      bodyweightKg: bw,
      workingE1rmSystemKg: e1rmSys,
      enduranceBias,
      knownBwMaxReps: bwMaxReps ? Math.round(Number(bwMaxReps)) : null,
      targetAdded1rmKg: target,
      incrementKg: inc,
      theme: prevTheme,
      restSoundEnabled: prevSound
    };
    const nextTier = determineProgramTier(nextProfile);
    const base = createInitialState({ onboardingCompleted: true, programTier: nextTier });
    base.profile = nextProfile;
    base.activeWorkout.bodyweightKg = bw;
    base.calibrationSession = null;
    base.records = customRecords;
    base.decisionLog = [
      {
        id: `DEC-CAL-${Date.now()}`,
        dateIso: new Date().toISOString(),
        sessionId: 'INIT',
        sessionTitle: 'Profil personnalisé calibré',
        decisionType: 'INIT',
        decisionBadge: 'PROFIL CALIBRÉ · BLOC 1',
        decisionTone: 'positive',
        headline,
        explanation,
        metricsSnapshot: { avgDeltaRpe: 0, rollingAvgDeltaRpe: 0, e1rmBeforeKg: e1rmSys, e1rmAfterKg: e1rmSys },
        note: ''
      }
    ];

    this.state = base;
    this.save();
    return base;
  }
}

export const store = new CoachStore();
