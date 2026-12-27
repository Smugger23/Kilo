import { getWeekStartISO } from './utils.js';

export function calcE1RM(weight, reps, weightMode = 'weighted') {
  const r = Number(reps) || 0;
  const w = Number(weight) || 0;
  if (r <= 0) return 0;
  if (weightMode === 'bw') return r;
  if (weightMode === 'bw_minus') return 0;
  if (r === 1) return w;
  return Math.round(w * (1 + r / 30) * 10) / 10;
}

function sortSessionsDesc(sessions) {
  return [...sessions].sort((a, b) => {
    const ta = new Date(b.completedAt || b.dateISO).getTime();
    const tb = new Date(a.completedAt || a.dateISO).getTime();
    return ta - tb;
  });
}

export function getLastPerformance(exerciseId, sessions) {
  const ordered = sortSessionsDesc(sessions);
  for (const sess of ordered) {
    const found = sess.entries?.find((e) => e.exerciseId === exerciseId);
    if (!found) continue;
    const completedSets = (found.sets || []).filter((s) => s.completed);
    if (completedSets.length > 0) {
      return {
        dateISO: sess.dateISO,
        isBaseline: Boolean(sess.isBaseline),
        note: (found.sessionNote || '').trim(),
        sets: completedSets
      };
    }
  }
  return null;
}

export function didBeatLast(set, prevSet, weightMode = 'weighted') {
  if (!prevSet) return false;
  const w = Number(set.weight ?? 0);
  const r = Number(set.reps ?? 0);
  const pw = Number(prevSet.weight ?? 0);
  const pr = Number(prevSet.reps ?? 0);

  if (r <= 0) return false;

  if (weightMode === 'bw') {
    return r > pr;
  }

  if (weightMode === 'bw_minus') {
    // Lower assistance is stronger
    if (w < pw && r >= pr) return true;
    if (w === pw && r > pr) return true;
    if (w < pw && r > 0 && pr > 0 && w + 2.5 <= pw) return true;
    return false;
  }

  // weighted or bw_plus
  if (w > pw && r >= pr) return true;
  if (w === pw && r > pr) return true;
  if (w > pw && r > 0 && pr > 0) {
    return calcE1RM(w, r, weightMode) > calcE1RM(pw, pr, weightMode);
  }
  return false;
}

export function getExercisePRs(exerciseId, sessions, weightMode = 'weighted') {
  let bestWeight = null;
  let bestReps = null;
  let bestE1RM = null;
  const bestRepsByWeight = new Map();

  for (const sess of sessions) {
    const entry = sess.entries?.find((e) => e.exerciseId === exerciseId);
    if (!entry) continue;
    for (const set of entry.sets || []) {
      if (!set.completed) continue;
      const w = Number(set.weight ?? 0);
      const r = Number(set.reps ?? 0);
      if (r <= 0) continue;

      if (bestReps === null || r > bestReps) {
        bestReps = r;
      }

      if (weightMode === 'bw') {
        bestWeight = 0;
        bestE1RM = null;
      } else if (weightMode === 'bw_minus') {
        // Least assistance is best weight
        if (bestWeight === null || w < bestWeight) {
          bestWeight = w;
        }
        bestE1RM = null;
      } else {
        if (bestWeight === null || w > bestWeight) {
          bestWeight = w;
        }
        const e1rm = calcE1RM(w, r, weightMode);
        if (bestE1RM === null || e1rm > bestE1RM) {
          bestE1RM = e1rm;
        }
      }

      const prevBestAtW = bestRepsByWeight.get(w);
      if (prevBestAtW === undefined || r > prevBestAtW) {
        bestRepsByWeight.set(w, r);
      }
    }
  }

  return { bestWeight, bestReps, bestE1RM, bestRepsByWeight };
}

export function isSetPR(set, historicalSessions, exerciseId, weightMode = 'weighted') {
  const w = Number(set.weight ?? 0);
  const r = Number(set.reps ?? 0);
  if (r <= 0) return false;

  const prs = getExercisePRs(exerciseId, historicalSessions, weightMode);
  if (prs.bestReps === null) {
    // First ever logged set for this exercise
    return true;
  }

  if (weightMode === 'bw') {
    return r > prs.bestReps;
  }

  if (weightMode === 'bw_minus') {
    if (prs.bestWeight !== null && w < prs.bestWeight) return true;
    const prevAtSameOrLess = [...prs.bestRepsByWeight.entries()]
      .filter(([pw]) => pw <= w)
      .reduce((max, [, pr]) => Math.max(max, pr), 0);
    if (prevAtSameOrLess > 0 && r > prevAtSameOrLess) return true;
    return false;
  }

  // weighted or bw_plus
  if (prs.bestWeight !== null && w > prs.bestWeight) return true;
  const e1rm = calcE1RM(w, r, weightMode);
  if (prs.bestE1RM !== null && e1rm > prs.bestE1RM) return true;

  const prevAtSameOrMore = [...prs.bestRepsByWeight.entries()]
    .filter(([pw]) => pw >= w)
    .reduce((max, [, pr]) => Math.max(max, pr), 0);
  if (prevAtSameOrMore > 0 && r > prevAtSameOrMore) return true;

  return false;
}

export function getExerciseHistory(exerciseId, sessions, weightMode = 'weighted') {
  const list = [];
  for (const sess of sessions) {
    const entry = sess.entries?.find((e) => e.exerciseId === exerciseId);
    if (!entry) continue;
    const sets = (entry.sets || []).filter((s) => s.completed && Number(s.reps) > 0);
    if (!sets.length) continue;

    let topSet = sets[0];
    let topE1RM = calcE1RM(topSet.weight, topSet.reps, weightMode);
    for (const s of sets) {
      if (weightMode === 'bw') {
        if (Number(s.reps) > Number(topSet.reps)) topSet = s;
      } else if (weightMode === 'bw_minus') {
        if (
          Number(s.weight) < Number(topSet.weight) ||
          (Number(s.weight) === Number(topSet.weight) && Number(s.reps) > Number(topSet.reps))
        ) {
          topSet = s;
        }
      } else {
        const score = calcE1RM(s.weight, s.reps, weightMode);
        if (
          Number(s.weight) > Number(topSet.weight) ||
          (Number(s.weight) === Number(topSet.weight) && Number(s.reps) > Number(topSet.reps))
        ) {
          topSet = s;
        }
        if (score > topE1RM) topE1RM = score;
      }
    }

    list.push({
      sessionId: sess.id,
      dateISO: sess.dateISO,
      completedAt: sess.completedAt || sess.dateISO,
      splitDayName: sess.splitDayName || 'Workout',
      isBaseline: Boolean(sess.isBaseline),
      note: (entry.sessionNote || '').trim(),
      sets,
      topWeight: weightMode === 'bw' ? Number(topSet.reps) : Number(topSet.weight),
      topReps: Number(topSet.reps),
      topE1RM: weightMode === 'bw' ? Number(topSet.reps) : topE1RM
    });
  }

  return list.sort((a, b) => new Date(a.completedAt).getTime() - new Date(b.completedAt).getTime());
}

export function getWeeklyMuscleVolume(sessions, exercisesById, weekStartISO) {
  const counts = {};
  for (const sess of sessions) {
    if (sess.isBaseline) continue;
    if (getWeekStartISO(sess.dateISO) !== weekStartISO) continue;
    for (const entry of sess.entries || []) {
      const ex = exercisesById.get(entry.exerciseId);
      const muscle = ex?.muscleGroup || 'Other';
      const doneCount = (entry.sets || []).filter((s) => s.completed && Number(s.reps) > 0).length;
      if (doneCount > 0) {
        counts[muscle] = (counts[muscle] || 0) + doneCount;
      }
    }
  }
  return counts;
}

export function getNextSuggestedDayIndex(split, sessions) {
  if (!split || !Array.isArray(split.days) || split.days.length === 0) return 0;
  const realForSplit = sortSessionsDesc(sessions).filter(
    (s) => !s.isBaseline && s.splitId === split.id && s.splitDayId
  );
  if (realForSplit.length === 0) return 0;
  const lastDayId = realForSplit[0].splitDayId;
  const idx = split.days.findIndex((d) => d.id === lastDayId);
  if (idx === -1) return 0;
  return (idx + 1) % split.days.length;
}

export function pickMostRecentOption(primaryId, altId, sessions) {
  if (!altId) return primaryId;
  const ordered = sortSessionsDesc(sessions).filter((s) => !s.isBaseline);
  for (const sess of ordered) {
    for (const entry of sess.entries || []) {
      if (entry.exerciseId !== primaryId && entry.exerciseId !== altId) continue;
      const hasDone = (entry.sets || []).some((s) => s.completed && Number(s.reps) > 0);
      if (hasDone) return entry.exerciseId;
    }
  }
  return primaryId;
}
