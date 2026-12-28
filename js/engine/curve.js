/**
 * ELITE PULL-UP COACH — Individual Load-Rep-RPE Mathematical Model (System Load)
 *
 * All calculations operate on Total System Load:
 *   M_tot = Bodyweight + AddedLoad
 *
 * Calibrated directly on the athlete's real profile (BW ~78.5 kg, strict pronated straight bar):
 *   1RM = +67.5 kg (146.0 kg sys) | 2RM = +57.5 | 3RM = +55 | 5RM = +50
 *   7RM = +45 | 10RM = +40 | 12RM = +35 | 14RM = +30 | 20RM = +20 | 34RM = PDC
 */

/**
 * Calibrated empirical anchor curve: [effectiveRepsAtRpe10, fractionOf1rmSystem]
 * Monotonically decreasing piecewise-linear / smooth lookup fitted to the athlete's actual data.
 */
export const BASE_ANCHOR_CURVE = [
  [1, 1.000],
  [2, 0.935],
  [3, 0.914],
  [4, 0.897],
  [5, 0.880],
  [6, 0.863],
  [7, 0.846],
  [8, 0.829],
  [10, 0.810],
  [12, 0.777],
  [14, 0.743],
  [16, 0.709],
  [20, 0.675],
  [23, 0.640],
  [26, 0.606],
  [34, 0.538],
  [42, 0.485],
  [50, 0.445]
];

export const DEFAULT_CALIBRATION = {
  fatiguePerPriorSet: 0.009, // 0.9% system load decay per prior hard working set (bounds: 0.3% .. 1.8%)
  backoffDropOffset: 0.0,    // Learned delta on top of prescribed backoffDropPct (bounds: -2.5% .. +3.5%)
  fatigueSamples: 0,
  backoffSamples: 0
};

export const DEFAULT_PROFILE = {
  name: 'Athlète',
  bodyweightKg: 78.5,
  targetAdded1rmKg: 80.0,
  incrementKg: 1.25,
  grip: 'Pronation stricte · Barre droite',
  belt: 'Ceinture Gornation + magnésie liquide',
  stickingPoint: 'Juste après mi-course (profil explosif)',
  workingE1rmSystemKg: 146.0, // 78.5 BW + 67.5 added
  enduranceBias: 0.0,        // Adjusts curve slope for reps >= 8 (-0.14 to +0.10)
  calibration: { ...DEFAULT_CALIBRATION },
  theme: 'light', // 'light' (Bleu Cobalt Pro · Clair sculpté) | 'dark' (Bleu Cobalt Pro · Noir OLED pur)
  restSoundEnabled: true
};

/**
 * Compute acute intra-session fatigue multiplier on System Load based on
 * the number of hard working sets already completed earlier in the session.
 * Bounded safely so total acute fatigue discount never exceeds 12%.
 */
export function computeIntraSessionFatigueMultiplier(priorWorkingSets, fatiguePerPriorSet = 0.009) {
  const n = Math.max(0, Number(priorWorkingSets) || 0);
  if (n < 2) return 1.0;
  const rate = Math.max(0.003, Math.min(0.018, Number(fatiguePerPriorSet) || 0.009));
  const decay = Math.min(0.12, n * rate);
  return Math.round((1 - decay) * 10000) / 10000;
}

/**
 * Initial historical records table supplied by the athlete (with clear validation status).
 */
export const INITIAL_RECORDS = [
  { addedKg: 67.5, reps: 1, bodyweightKg: 78.5, status: 'historical', date: 'Réf. initiale', note: 'Pic historique 1RM' },
  { addedKg: 65.0, reps: 1, bodyweightKg: 78.5, status: 'historical', date: 'Réf. initiale', note: '1RM validé' },
  { addedKg: 60.0, reps: 1, bodyweightKg: 78.5, status: 'historical', date: 'Réf. initiale', note: 'Ancienne donnée non retestée' },
  { addedKg: 57.5, reps: 2, bodyweightKg: 78.5, status: 'historical', date: 'Réf. initiale', note: '2RM' },
  { addedKg: 55.0, reps: 3, bodyweightKg: 78.5, status: 'historical', date: 'Réf. initiale', note: '3RM' },
  { addedKg: 50.0, reps: 5, bodyweightKg: 78.5, status: 'historical', date: 'Réf. initiale', note: '5RM' },
  { addedKg: 47.5, reps: 6, bodyweightKg: 78.5, status: 'historical', date: 'Réf. initiale', note: '6RM' },
  { addedKg: 45.0, reps: 7, bodyweightKg: 78.5, status: 'historical', date: 'Réf. initiale', note: 'Travail actuel : 3×6' },
  { addedKg: 42.5, reps: 8, bodyweightKg: 78.5, status: 'historical', date: 'Réf. initiale', note: '8RM' },
  { addedKg: 40.0, reps: 10, bodyweightKg: 78.5, status: 'historical', date: 'Réf. initiale', note: 'Travail actuel : 3×8' },
  { addedKg: 35.0, reps: 11, bodyweightKg: 78.5, status: 'historical', date: 'Réf. initiale', note: 'Travail actuel : 3×10' },
  { addedKg: 30.0, reps: 14, bodyweightKg: 78.5, status: 'historical', date: 'Réf. initiale', note: '14RM' },
  { addedKg: 25.0, reps: 16, bodyweightKg: 78.5, status: 'historical', date: 'Réf. initiale', note: '16RM' },
  { addedKg: 20.0, reps: 20, bodyweightKg: 78.5, status: 'historical', date: 'Réf. initiale', note: '20RM' },
  { addedKg: 15.0, reps: 23, bodyweightKg: 78.5, status: 'historical', date: 'Réf. initiale', note: '23RM' },
  { addedKg: 10.0, reps: 26, bodyweightKg: 78.5, status: 'historical', date: 'Réf. initiale', note: '26RM' },
  { addedKg: 0.0,  reps: 34, bodyweightKg: 78.5, status: 'validated',  date: 'Actuel', note: '34 strictes (travail 3×20)' }
];

/**
 * Round a value strictly to the athlete's plate increment (default 1.25 kg).
 * Clamps at >= 0 for added load.
 */
export function roundToIncrement(kg, incrementKg = 1.25, allowNegative = false) {
  const step = incrementKg > 0 ? incrementKg : 1.25;
  const rounded = Math.round(kg / step) * step;
  const fixed = Math.round(rounded * 100) / 100;
  return allowNegative ? fixed : Math.max(0, fixed);
}

/**
 * Convert RPE (6.0–10.0) to RIR (0–4).
 */
export function rpeToRir(rpe) {
  return Math.max(0, Math.round((10 - rpe) * 10) / 10);
}

/**
 * Compute % of 1RM system load at a given effective repetition count (reps + RIR).
 * Incorporates optional enduranceBias (shifts high-rep curve smoothly for reps >= 6).
 */
export function getPercentAtEffectiveReps(effectiveReps, enduranceBias = 0) {
  const r = Math.max(1, effectiveReps);
  let basePct = 0.445;

  if (r <= BASE_ANCHOR_CURVE[0][0]) {
    basePct = BASE_ANCHOR_CURVE[0][1];
  } else if (r >= BASE_ANCHOR_CURVE[BASE_ANCHOR_CURVE.length - 1][0]) {
    const last = BASE_ANCHOR_CURVE[BASE_ANCHOR_CURVE.length - 1];
    const extra = r - last[0];
    basePct = Math.max(0.32, last[1] - extra * 0.004);
  } else {
    for (let i = 0; i < BASE_ANCHOR_CURVE.length - 1; i++) {
      const [r1, p1] = BASE_ANCHOR_CURVE[i];
      const [r2, p2] = BASE_ANCHOR_CURVE[i + 1];
      if (r >= r1 && r <= r2) {
        const t = (r - r1) / (r2 - r1);
        basePct = p1 + t * (p2 - p1);
        break;
      }
    }
  }

  // Smooth endurance shift affecting higher rep ranges (starts gently above 5 eff reps)
  if (enduranceBias !== 0 && r > 5) {
    const weight = Math.min(1, (r - 5) / 15);
    basePct = Math.min(0.98, Math.max(0.32, basePct + enduranceBias * weight));
  }

  return basePct;
}

/**
 * Fit an individual enduranceBias parameter so the curve matches BOTH
 * the athlete's 1RM (left anchor) AND their strict bodyweight max reps (right anchor).
 */
export function solveEnduranceBias({ bodyweightKg, e1rmSystemKg, bwMaxReps }) {
  const reps = Number(bwMaxReps);
  if (!reps || reps < 6 || !bodyweightKg || !e1rmSystemKg || e1rmSystemKg <= bodyweightKg) {
    return 0;
  }
  const actualBwPct = bodyweightKg / e1rmSystemKg;
  const basePctAtReps = getPercentAtEffectiveReps(reps, 0);
  const weight = Math.min(1, (reps - 5) / 15);
  if (weight <= 0) return 0;
  const rawBias = (actualBwPct - basePctAtReps) / weight;
  // Clamp safely to preserve strict curve monotonicity
  const clamped = Math.max(-0.14, Math.min(0.10, rawBias));
  return Math.round(clamped * 1000) / 1000;
}

/**
 * Fit an individual enduranceBias parameter from 1 or more sub-max test points
 * (e.g., an intermediate weighted test + bodyweight max test) anchored on e1rmSystemKg.
 * Uses smooth weighted least-squares and reduces identically to solveEnduranceBias
 * when given a single bodyweight point.
 */
export function solveEnduranceBiasFromPoints({ bodyweightKg, e1rmSystemKg, points = [] }) {
  if (!bodyweightKg || !e1rmSystemKg || e1rmSystemKg <= bodyweightKg) return 0;
  let num = 0;
  let den = 0;
  for (const pt of points) {
    if (!pt || !pt.reps || pt.reps <= 0) continue;
    const rpe = pt.rpe ?? 10;
    const effReps = Math.max(1, Number(pt.reps) + (10 - Number(rpe)));
    if (effReps <= 5.5) continue;
    const actualSys = bodyweightKg + Math.max(0, Number(pt.addedKg) || 0);
    const actualPct = actualSys / e1rmSystemKg;
    const basePct = getPercentAtEffectiveReps(effReps, 0);
    const w = Math.min(1, (effReps - 5) / 15);
    if (w <= 0) continue;
    num += w * (actualPct - basePct);
    den += w * w;
  }
  if (den <= 0) return 0;
  const rawBias = num / den;
  const clamped = Math.max(-0.14, Math.min(0.10, rawBias));
  return Math.round(clamped * 1000) / 1000;
}

/**
 * Predict target added load (kg, rounded to plate increment) for given reps & target RPE.
 */
export function predictAddedLoadKg({
  reps,
  targetRpe,
  e1rmSystemKg,
  bodyweightKg,
  incrementKg = 1.25,
  enduranceBias = 0
}) {
  const effectiveReps = Math.max(1, reps + (10 - targetRpe));
  const pct = getPercentAtEffectiveReps(effectiveReps, enduranceBias);
  const targetSystemKg = e1rmSystemKg * pct;
  const rawAdded = targetSystemKg - bodyweightKg;
  return {
    addedKg: roundToIncrement(rawAdded, incrementKg, false),
    systemKg: Math.round(targetSystemKg * 10) / 10,
    percent1rmSystem: Math.round(pct * 1000) / 10
  };
}

/**
 * Predict target added load from a direct % of 1RM system (used for speed/clusters/peaking).
 */
export function predictLoadFromSystemPercent({
  systemPct,
  e1rmSystemKg,
  bodyweightKg,
  incrementKg = 1.25
}) {
  const targetSystemKg = e1rmSystemKg * systemPct;
  const rawAdded = targetSystemKg - bodyweightKg;
  return {
    addedKg: roundToIncrement(rawAdded, incrementKg, false),
    systemKg: Math.round(targetSystemKg * 10) / 10,
    percent1rmSystem: Math.round(systemPct * 1000) / 10
  };
}

/**
 * Predict expected max reps (at RPE 10) or target reps (at targetRpe) for a given added load.
 */
export function predictRepsForLoad({
  addedKg,
  targetRpe = 10,
  e1rmSystemKg,
  bodyweightKg,
  enduranceBias = 0
}) {
  const systemKg = bodyweightKg + addedKg;
  const targetPct = systemKg / e1rmSystemKg;
  if (targetPct >= 1.0) return targetRpe >= 10 ? 1 : 0;

  // Binary search effectiveReps in [1, 60]
  let low = 1;
  let high = 60;
  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2;
    const p = getPercentAtEffectiveReps(mid, enduranceBias);
    if (p > targetPct) {
      low = mid;
    } else {
      high = mid;
    }
  }
  const effectiveReps = (low + high) / 2;
  const reps = effectiveReps - (10 - targetRpe);
  return Math.max(1, Math.round(reps));
}

/**
 * Estimate System e1RM from a logged set.
 * Marks reliability: high (reps <= 6, RPE >= 7), medium (reps 7-12, RPE >= 7), low (high reps or low RPE).
 */
export function estimateE1rmFromSet({
  addedKg,
  bodyweightKg,
  reps,
  rpe,
  enduranceBias = 0
}) {
  if (!reps || reps <= 0 || !rpe || rpe < 5) {
    return null;
  }
  const systemKg = bodyweightKg + Math.max(0, addedKg);
  const effectiveReps = Math.max(1, reps + (10 - rpe));
  const pct = getPercentAtEffectiveReps(effectiveReps, enduranceBias);
  const e1rmSystemKg = systemKg / pct;
  const e1rmAddedKg = e1rmSystemKg - bodyweightKg;

  let reliability = 'low';
  if (reps <= 6 && rpe >= 7 && rpe <= 10) {
    reliability = 'high';
  } else if (reps <= 12 && rpe >= 7 && rpe <= 10) {
    reliability = 'medium';
  }

  return {
    systemKg: Math.round(systemKg * 10) / 10,
    e1rmSystemKg: Math.round(e1rmSystemKg * 10) / 10,
    e1rmAddedKg: Math.round(e1rmAddedKg * 10) / 10,
    relativeStrength: Math.round((e1rmSystemKg / bodyweightKg) * 100) / 100,
    percentUsed: Math.round(pct * 1000) / 10,
    reliability
  };
}

/**
 * Calculate back-off added load based on a completed Top Set's actual system load and drop %.
 */
export function calculateSystemLoadDrop({
  topSetAddedKg,
  bodyweightKg,
  dropFraction,
  incrementKg = 1.25
}) {
  const topSystemKg = bodyweightKg + Math.max(0, topSetAddedKg);
  const targetSystemKg = topSystemKg * (1 - dropFraction);
  const addedKg = roundToIncrement(targetSystemKg - bodyweightKg, incrementKg, false);
  return {
    addedKg,
    systemKg: Math.round((bodyweightKg + addedKg) * 10) / 10
  };
}

/**
 * Generate a smart progressive warm-up ramp up to the first heavy working load.
 * Keeps fatigue minimal while potentiating the CNS.
 */
export function generateWarmupRamp(targetAddedKg, bodyweightKg, incrementKg = 1.25) {
  const steps = [{ addedKg: 0, reps: 6, label: 'PDC · Activation scapulaire & tirage fluide' }];
  if (targetAddedKg <= 15) return steps;

  const fractions = targetAddedKg >= 50
    ? [0.35, 0.62, 0.80, 0.91]
    : targetAddedKg >= 35
      ? [0.40, 0.70, 0.87]
      : [0.50, 0.80];

  const repsMap = targetAddedKg >= 50
    ? [4, 3, 2, 1]
    : targetAddedKg >= 35
      ? [4, 2, 1]
      : [4, 2];

  let prev = 0;
  fractions.forEach((f, idx) => {
    const kg = roundToIncrement(targetAddedKg * f, incrementKg, false);
    if (kg > prev && kg < targetAddedKg) {
      steps.push({
        addedKg: kg,
        reps: repsMap[idx],
        label: idx === fractions.length - 1 ? 'Potentiation · Vitesse max' : 'Montée progressive'
      });
      prev = kg;
    }
  });

  return steps;
}

/**
 * Format added load cleanly for French UI (+55 kg, +53,75 kg, PDC).
 */
export function formatAddedKg(kg) {
  if (!kg || kg <= 0) return 'PDC';
  const str = Number(kg.toFixed(2)).toString().replace('.', ',');
  return `+${str} kg`;
}

export function formatKg(kg) {
  const str = Number(kg.toFixed(2)).toString().replace('.', ',');
  return `${str} kg`;
}

export function formatRpe(rpe) {
  return Number(rpe.toFixed(1)).toString().replace('.', ',');
}

export function formatTonnageKg(kg) {
  const rounded = Math.max(0, Math.round(Number(kg) || 0));
  const grouped = String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F');
  return `${grouped} kg`;
}
