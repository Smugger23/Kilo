import { addDaysISO, toDateISO, setupIdFor } from './utils.js';
import { getAll, putMany, putOne } from './db.js';

export const DEFAULT_META = {
  id: 'settings',
  autoStartTimer: true,
  timerSound: true,
  timerVibrate: true,
  backupReminderDays: 14,
  lastBackupAt: null,
  lastCompletedDayIndex: -1
};

function makeExercise({
  id,
  name,
  muscleGroup,
  weightMode = 'weighted',
  weightStep = 2.5,
  restPreset = 'normal',
  restSeconds = null
}) {
  const secs = restSeconds ?? (restPreset === 'heavy' ? 300 : 180);
  return {
    id,
    name,
    muscleGroup,
    weightMode,
    weightStep,
    restPreset,
    restSeconds: secs,
    isArchived: false
  };
}

function makeSetup(exerciseId, fields = [], note = '') {
  return {
    id: setupIdFor(exerciseId, 'default'),
    exerciseId,
    gymId: 'default',
    fields,
    note,
    photoDataUrl: null,
    updatedAt: new Date().toISOString()
  };
}

export function buildSeedData() {
  const exercises = [
    // === Upper Day (16 exercises from user's sheet) ===
    makeExercise({ id: 'ex_smith_incline', name: 'Smith Incline', muscleGroup: 'Chest', weightStep: 2.5, restPreset: 'heavy' }),
    makeExercise({ id: 'ex_smith_bench', name: 'Smith Bench', muscleGroup: 'Chest', weightStep: 2.5, restPreset: 'heavy' }),
    makeExercise({ id: 'ex_pec_deck', name: 'Pec Deck', muscleGroup: 'Chest', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_wide_lat_pulldown', name: 'Wide Grip Lat Pulldown', muscleGroup: 'Lats', weightStep: 2.5, restPreset: 'heavy' }),
    makeExercise({ id: 'ex_pull_ups', name: 'Pull Ups', muscleGroup: 'Lats', weightMode: 'bw_plus', weightStep: 2.5, restPreset: 'heavy' }),
    makeExercise({ id: 'ex_unilateral_lat', name: 'Unilateral Lat', muscleGroup: 'Lats', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_cable_lat_raise', name: 'Cable Lat Raise', muscleGroup: 'Shoulders', weightStep: 1.25, restPreset: 'normal' }),
    makeExercise({ id: 'ex_shoulder_press', name: 'Shoulder Press', muscleGroup: 'Shoulders', weightStep: 2.5, restPreset: 'heavy' }),
    makeExercise({ id: 'ex_kelsos', name: 'Kelsos', muscleGroup: 'Upper Back', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_upper_back_row', name: 'Upper Back Row', muscleGroup: 'Upper Back', weightStep: 2.5, restPreset: 'heavy' }),
    makeExercise({ id: 'ex_bicep_curl', name: 'Bicep Curl', muscleGroup: 'Biceps', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_preacher_curl', name: 'Preacher Curl', muscleGroup: 'Biceps', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_1arm_tricep_pushdown', name: '1 Arm Tricep Pushdown', muscleGroup: 'Triceps', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_tricep_overhead', name: 'Tricep Overhead', muscleGroup: 'Triceps', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_face_pulls', name: 'Face Pulls', muscleGroup: 'Shoulders', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_rear_delt_flies', name: 'Rear Delt Flies', muscleGroup: 'Shoulders', weightStep: 2.5, restPreset: 'normal' }),

    // === Lower Day (8 exercises from user's sheet) ===
    makeExercise({ id: 'ex_leg_press', name: 'Leg Press', muscleGroup: 'Quads', weightStep: 5, restPreset: 'heavy' }),
    makeExercise({ id: 'ex_leg_ext_1leg', name: 'Leg Extension (1 Leg)', muscleGroup: 'Quads', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_ham_curl', name: 'Ham Curl', muscleGroup: 'Hamstrings', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_hip_thrust', name: 'Hip Thrust', muscleGroup: 'Glutes', weightStep: 5, restPreset: 'heavy' }),
    makeExercise({ id: 'ex_calf_raises_2modes', name: 'Calf Raises (2 Modes)', muscleGroup: 'Calves', weightStep: 5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_cable_crunch', name: 'Cable Crunch', muscleGroup: 'Abs', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_sulek_curls', name: 'Sulek Curls', muscleGroup: 'Forearms', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_leg_raises', name: 'Leg Raises', muscleGroup: 'Abs', weightMode: 'bw', weightStep: 2.5, restPreset: 'normal' }),

    // === Alternate / Backup Exercises from Sheet Notes (12) ===
    makeExercise({ id: 'ex_hack_squat', name: 'Hack Squat', muscleGroup: 'Quads', weightStep: 5, restPreset: 'heavy' }),
    makeExercise({ id: 'ex_cable_lat_alt', name: 'Cable Lateral (Alt)', muscleGroup: 'Shoulders', weightStep: 1.25, restPreset: 'normal' }),
    makeExercise({ id: 'ex_free_preacher_curl', name: 'Free Preacher Curl', muscleGroup: 'Biceps', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_machine_shoulder_press', name: 'Machine Shoulder Press', muscleGroup: 'Shoulders', weightStep: 2.5, restPreset: 'heavy' }),
    makeExercise({ id: 'ex_calf_raise_machine', name: 'Calf Raise Machine', muscleGroup: 'Calves', weightStep: 5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_rear_delt_flies_alt', name: 'Rear Delt Flies (Alt)', muscleGroup: 'Shoulders', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_floor_cable_crunch', name: 'Floor Cable Crunch', muscleGroup: 'Abs', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_pull_ups_bw', name: 'Pull Ups (BW)', muscleGroup: 'Lats', weightMode: 'bw', weightStep: 2.5, restPreset: 'heavy' }),
    makeExercise({ id: 'ex_alt_lat', name: 'Alternative Lat', muscleGroup: 'Lats', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_chest_press', name: 'Chest Press', muscleGroup: 'Chest', weightStep: 2.5, restPreset: 'heavy' }),
    makeExercise({ id: 'ex_uni_cable_row', name: 'Uni Cable Row', muscleGroup: 'Lats', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_row_alt', name: 'Row (Alt)', muscleGroup: 'Upper Back', weightStep: 2.5, restPreset: 'heavy' }),

    // === Curated Common Exercises (30) ===
    makeExercise({ id: 'ex_bb_bench', name: 'Barbell Bench Press', muscleGroup: 'Chest', weightStep: 2.5, restPreset: 'heavy' }),
    makeExercise({ id: 'ex_incline_db_press', name: 'Incline Dumbbell Press', muscleGroup: 'Chest', weightStep: 2.5, restPreset: 'heavy' }),
    makeExercise({ id: 'ex_cable_chest_fly', name: 'Cable Chest Fly', muscleGroup: 'Chest', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_dips_weighted', name: 'Weighted Dips', muscleGroup: 'Chest', weightMode: 'bw_plus', weightStep: 2.5, restPreset: 'heavy' }),
    makeExercise({ id: 'ex_dips_assisted', name: 'Assisted Dips', muscleGroup: 'Chest', weightMode: 'bw_minus', weightStep: 5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_pull_ups_assisted', name: 'Assisted Pull Ups', muscleGroup: 'Lats', weightMode: 'bw_minus', weightStep: 5, restPreset: 'heavy' }),
    makeExercise({ id: 'ex_straight_arm_pulldown', name: 'Straight Arm Pulldown', muscleGroup: 'Lats', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_chin_ups', name: 'Chin Ups', muscleGroup: 'Lats', weightMode: 'bw_plus', weightStep: 2.5, restPreset: 'heavy' }),
    makeExercise({ id: 'ex_barbell_row', name: 'Barbell Row', muscleGroup: 'Upper Back', weightStep: 2.5, restPreset: 'heavy' }),
    makeExercise({ id: 'ex_chest_supported_row', name: 'Chest-Supported Row', muscleGroup: 'Upper Back', weightStep: 2.5, restPreset: 'heavy' }),
    makeExercise({ id: 'ex_seated_cable_row', name: 'Seated Cable Row', muscleGroup: 'Upper Back', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_db_shrugs', name: 'Dumbbell Shrugs', muscleGroup: 'Upper Back', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_db_lat_raise', name: 'Dumbbell Lateral Raise', muscleGroup: 'Shoulders', weightStep: 1.25, restPreset: 'normal' }),
    makeExercise({ id: 'ex_ohp', name: 'Overhead Press', muscleGroup: 'Shoulders', weightStep: 2.5, restPreset: 'heavy' }),
    makeExercise({ id: 'ex_hammer_curl', name: 'Hammer Curl', muscleGroup: 'Biceps', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_incline_db_curl', name: 'Incline Dumbbell Curl', muscleGroup: 'Biceps', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_ez_bar_curl', name: 'EZ Bar Curl', muscleGroup: 'Biceps', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_rope_pushdown', name: 'Rope Tricep Pushdown', muscleGroup: 'Triceps', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_skullcrushers', name: 'Skullcrushers', muscleGroup: 'Triceps', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_wrist_curl', name: 'Cable Wrist Curl', muscleGroup: 'Forearms', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_reverse_curl', name: 'Reverse Curl', muscleGroup: 'Forearms', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_bb_squat', name: 'Barbell Squat', muscleGroup: 'Quads', weightStep: 5, restPreset: 'heavy' }),
    makeExercise({ id: 'ex_leg_ext', name: 'Leg Extension', muscleGroup: 'Quads', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_bulgarian_split_squat', name: 'Bulgarian Split Squat', muscleGroup: 'Quads', weightStep: 2.5, restPreset: 'heavy' }),
    makeExercise({ id: 'ex_rdl', name: 'Romanian Deadlift', muscleGroup: 'Hamstrings', weightStep: 5, restPreset: 'heavy' }),
    makeExercise({ id: 'ex_lying_ham_curl', name: 'Lying Leg Curl', muscleGroup: 'Hamstrings', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_hip_abduction', name: 'Hip Abduction', muscleGroup: 'Glutes', weightStep: 5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_seated_calf_raise', name: 'Seated Calf Raise', muscleGroup: 'Calves', weightStep: 5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_hanging_knee_raise', name: 'Hanging Knee Raise', muscleGroup: 'Abs', weightMode: 'bw', weightStep: 2.5, restPreset: 'normal' }),
    makeExercise({ id: 'ex_ab_wheel', name: 'Ab Wheel Rollout', muscleGroup: 'Abs', weightMode: 'bw', weightStep: 2.5, restPreset: 'normal' })
  ];

  // Machine setups from user's Google Sheet
  const setups = [
    makeSetup('ex_smith_bench', [{ label: 'Bench', value: '60' }]),
    makeSetup('ex_pec_deck', [{ label: 'Seat', value: '5' }]),
    makeSetup('ex_unilateral_lat', [{ label: 'Seat', value: '4/5' }, { label: 'Back', value: '5' }]),
    makeSetup('ex_cable_lat_raise', [{ label: 'Height', value: '6' }]),
    makeSetup('ex_kelsos', [{ label: 'Setting', value: '6' }]),
    makeSetup('ex_upper_back_row', [{ label: 'Setting', value: '3' }]),
    makeSetup('ex_1arm_tricep_pushdown', [{ label: 'Height', value: '14' }]),
    makeSetup('ex_leg_ext_1leg', [{ label: 'Pins', value: '4512' }]),
    makeSetup('ex_sulek_curls', [{ label: 'Setting', value: '1' }]),
    makeSetup('ex_floor_cable_crunch', [{ label: 'Height', value: '14' }]),
    makeSetup('ex_calf_raise_machine', [], '25 reps on sheet')
  ];

  // Active 2-day rotation: Upper / Lower (Option B)
  const splits = [
    {
      id: 'split_upper_lower',
      name: 'Upper / Lower',
      isActive: true,
      days: [
        {
          id: 'day_upper',
          name: 'Upper',
          exercises: [
            { exerciseId: 'ex_smith_incline', targetSets: 1 },
            { exerciseId: 'ex_smith_bench', targetSets: 1 },
            { exerciseId: 'ex_pec_deck', targetSets: 1 },
            { exerciseId: 'ex_wide_lat_pulldown', targetSets: 1 },
            { exerciseId: 'ex_pull_ups', targetSets: 1 },
            { exerciseId: 'ex_unilateral_lat', targetSets: 1 },
            { exerciseId: 'ex_cable_lat_raise', targetSets: 1 },
            { exerciseId: 'ex_shoulder_press', targetSets: 1 },
            { exerciseId: 'ex_kelsos', targetSets: 1 },
            { exerciseId: 'ex_upper_back_row', targetSets: 1 },
            { exerciseId: 'ex_bicep_curl', targetSets: 1 },
            { exerciseId: 'ex_preacher_curl', targetSets: 1 },
            { exerciseId: 'ex_1arm_tricep_pushdown', targetSets: 1 },
            { exerciseId: 'ex_tricep_overhead', targetSets: 1 },
            { exerciseId: 'ex_face_pulls', targetSets: 1 },
            { exerciseId: 'ex_rear_delt_flies', targetSets: 1 }
          ]
        },
        {
          id: 'day_lower',
          name: 'Lower',
          exercises: [
            { exerciseId: 'ex_leg_press', targetSets: 1 },
            { exerciseId: 'ex_leg_ext_1leg', targetSets: 1 },
            { exerciseId: 'ex_ham_curl', targetSets: 1 },
            { exerciseId: 'ex_hip_thrust', targetSets: 1 },
            { exerciseId: 'ex_calf_raises_2modes', targetSets: 2 },
            { exerciseId: 'ex_cable_crunch', targetSets: 2 },
            { exerciseId: 'ex_sulek_curls', targetSets: 1 },
            { exerciseId: 'ex_leg_raises', targetSets: 1 }
          ]
        }
      ]
    }
  ];

  // Day-0 baseline dated 14 days ago so current week volume starts at 0
  const baselineDateISO = addDaysISO(toDateISO(new Date()), -14);
  const baselineCompletedAt = `${baselineDateISO}T12:00:00.000Z`;

  const entry = (exerciseId, exerciseName, weightMode, sets) => ({
    exerciseId,
    exerciseName,
    weightMode,
    sets: sets.map(([weight, reps]) => ({
      weight,
      reps,
      completed: true,
      beatLast: false,
      isPR: false
    }))
  });

  const sessions = [
    {
      id: 'sess_baseline_sheet',
      splitId: 'split_upper_lower',
      splitDayId: null,
      splitDayName: 'Baseline (Sheet Import)',
      dateISO: baselineDateISO,
      completedAt: baselineCompletedAt,
      isBaseline: true,
      entries: [
        // Upper
        entry('ex_smith_incline', 'Smith Incline', 'weighted', [[40, 9]]),
        entry('ex_smith_bench', 'Smith Bench', 'weighted', [[45, 7]]),
        entry('ex_pec_deck', 'Pec Deck', 'weighted', [[79, 13]]),
        entry('ex_wide_lat_pulldown', 'Wide Grip Lat Pulldown', 'weighted', [[77.5, 11]]),
        entry('ex_pull_ups', 'Pull Ups', 'bw_plus', [[15, 7]]),
        entry('ex_unilateral_lat', 'Unilateral Lat', 'weighted', [[47.5, 10]]),
        entry('ex_cable_lat_raise', 'Cable Lat Raise', 'weighted', [[17.5, 10]]),
        entry('ex_shoulder_press', 'Shoulder Press', 'weighted', [[27.5, 12]]),
        entry('ex_kelsos', 'Kelsos', 'weighted', [[95, 12]]),
        entry('ex_upper_back_row', 'Upper Back Row', 'weighted', [[60, 8]]),
        entry('ex_bicep_curl', 'Bicep Curl', 'weighted', [[15, 6]]),
        entry('ex_preacher_curl', 'Preacher Curl', 'weighted', [[17.5, 7]]),
        entry('ex_1arm_tricep_pushdown', '1 Arm Tricep Pushdown', 'weighted', [[27, 10]]),
        entry('ex_tricep_overhead', 'Tricep Overhead', 'weighted', [[20, 8]]),
        entry('ex_face_pulls', 'Face Pulls', 'weighted', [[12.5, 15]]),
        entry('ex_rear_delt_flies', 'Rear Delt Flies', 'weighted', [[45, 9]]),
        // Lower
        entry('ex_leg_press', 'Leg Press', 'weighted', [[195, 9]]),
        entry('ex_leg_ext_1leg', 'Leg Extension (1 Leg)', 'weighted', [[86, 17]]),
        entry('ex_ham_curl', 'Ham Curl', 'weighted', [[45, 7]]),
        entry('ex_hip_thrust', 'Hip Thrust', 'weighted', [[150, 13]]),
        entry('ex_calf_raises_2modes', 'Calf Raises (2 Modes)', 'weighted', [[130, 12], [93, 17]]),
        entry('ex_cable_crunch', 'Cable Crunch', 'weighted', [[77.5, 12], [77.5, 12]]),
        entry('ex_sulek_curls', 'Sulek Curls', 'weighted', [[55, 20]]),
        entry('ex_leg_raises', 'Leg Raises', 'bw', [[0, 15]]),
        // Alt notes with weight & reps
        entry('ex_hack_squat', 'Hack Squat', 'weighted', [[120, 6]]),
        entry('ex_cable_lat_alt', 'Cable Lateral (Alt)', 'weighted', [[8.75, 15]]),
        entry('ex_free_preacher_curl', 'Free Preacher Curl', 'weighted', [[10, 7]]),
        entry('ex_machine_shoulder_press', 'Machine Shoulder Press', 'weighted', [[20, 9]]),
        entry('ex_rear_delt_flies_alt', 'Rear Delt Flies (Alt)', 'weighted', [[32, 12]]),
        entry('ex_floor_cable_crunch', 'Floor Cable Crunch', 'weighted', [[40, 12]]),
        entry('ex_pull_ups_bw', 'Pull Ups (BW)', 'bw', [[0, 20]]),
        entry('ex_alt_lat', 'Alternative Lat', 'weighted', [[59, 12]]),
        entry('ex_chest_press', 'Chest Press', 'weighted', [[93, 10]]),
        entry('ex_uni_cable_row', 'Uni Cable Row', 'weighted', [[20, 15]]),
        entry('ex_row_alt', 'Row (Alt)', 'weighted', [[86, 6]])
      ]
    }
  ];

  return { exercises, setups, splits, sessions, meta: { ...DEFAULT_META } };
}

export async function seedIfEmpty() {
  const existing = await getAll('exercises');
  if (existing.length > 0) return false;
  const seed = buildSeedData();
  await Promise.all([
    putMany('exercises', seed.exercises),
    putMany('setups', seed.setups),
    putMany('splits', seed.splits),
    putMany('sessions', seed.sessions),
    putOne('meta', seed.meta)
  ]);
  return true;
}
