-- ═══════════════════════════════════════════════════════════════════════════
--  WORKOUT SITE — Supabase SQL Setup
--  Run this entire script in the Supabase SQL Editor
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. Create schema
CREATE SCHEMA IF NOT EXISTS workout;

-- 2. Tables
CREATE TABLE IF NOT EXISTS workout.exercises (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name          text NOT NULL,
  muscle_group  text,
  equipment     text,
  category      text,          -- push | pull | legs | core | cardio
  instructions  text,
  created_at    timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS workout.workouts (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name          text NOT NULL,
  workout_type  text NOT NULL,  -- push | pull | legs | rest
  mode          text NOT NULL,  -- gym | home
  description   text,
  created_at    timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS workout.workout_exercises (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workout_id    uuid REFERENCES workout.workouts(id) ON DELETE CASCADE,
  exercise_id   uuid REFERENCES workout.exercises(id) ON DELETE CASCADE,
  sets          int,
  reps          text,           -- text allows "8-12" ranges
  rest_seconds  int,
  notes         text,
  sort_order    int DEFAULT 0
);

CREATE TABLE IF NOT EXISTS workout.plan (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  date          date UNIQUE NOT NULL,
  workout_id    uuid REFERENCES workout.workouts(id) ON DELETE SET NULL,
  mode          text,
  created_at    timestamptz DEFAULT now()
);

-- 3. RLS
ALTER TABLE workout.exercises        ENABLE ROW LEVEL SECURITY;
ALTER TABLE workout.workouts         ENABLE ROW LEVEL SECURITY;
ALTER TABLE workout.workout_exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE workout.plan             ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA workout TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON workout.exercises         TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON workout.workouts          TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON workout.workout_exercises TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON workout.plan              TO anon;

CREATE POLICY "public all" ON workout.exercises         FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "public all" ON workout.workouts          FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "public all" ON workout.workout_exercises FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "public all" ON workout.plan              FOR ALL USING (true) WITH CHECK (true);

-- ═══════════════════════════════════════════════════════════════════════════
--  SEED DATA — Exercises
-- ═══════════════════════════════════════════════════════════════════════════

INSERT INTO workout.exercises (name, muscle_group, equipment, category) VALUES
  -- PUSH (gym)
  ('Barbell Bench Press',        'Chest',      'Barbell',    'push'),
  ('Incline Dumbbell Press',     'Chest',      'Dumbbell',   'push'),
  ('Overhead Press',             'Shoulders',  'Barbell',    'push'),
  ('Dumbbell Lateral Raise',     'Shoulders',  'Dumbbell',   'push'),
  ('Tricep Pushdown',            'Triceps',    'Cable',      'push'),
  ('Skull Crushers',             'Triceps',    'Barbell',    'push'),
  ('Cable Fly',                  'Chest',      'Cable',      'push'),
  ('Dumbbell Shoulder Press',    'Shoulders',  'Dumbbell',   'push'),
  -- PUSH (home)
  ('Push-ups',                   'Chest',      'Bodyweight', 'push'),
  ('Pike Push-ups',              'Shoulders',  'Bodyweight', 'push'),
  ('Tricep Dips',                'Triceps',    'Bodyweight', 'push'),
  ('Diamond Push-ups',           'Triceps',    'Bodyweight', 'push'),
  ('Wide Push-ups',              'Chest',      'Bodyweight', 'push'),
  -- PULL (gym)
  ('Pull-ups',                   'Back',       'Pull-up Bar','pull'),
  ('Barbell Row',                'Back',       'Barbell',    'pull'),
  ('Lat Pulldown',               'Back',       'Cable',      'pull'),
  ('Seated Cable Row',           'Back',       'Cable',      'pull'),
  ('Face Pulls',                 'Rear Delt',  'Cable',      'pull'),
  ('Dumbbell Bicep Curl',        'Biceps',     'Dumbbell',   'pull'),
  ('Hammer Curl',                'Biceps',     'Dumbbell',   'pull'),
  ('Barbell Curl',               'Biceps',     'Barbell',    'pull'),
  -- PULL (home)
  ('Resistance Band Row',        'Back',       'Band',       'pull'),
  ('Resistance Band Bicep Curl', 'Biceps',     'Band',       'pull'),
  ('Inverted Row',               'Back',       'Bodyweight', 'pull'),
  ('Chin-ups',                   'Back',       'Pull-up Bar','pull'),
  -- LEGS (gym)
  ('Barbell Back Squat',         'Quads',      'Barbell',    'legs'),
  ('Romanian Deadlift',          'Hamstrings', 'Barbell',    'legs'),
  ('Leg Press',                  'Quads',      'Machine',    'legs'),
  ('Leg Curl',                   'Hamstrings', 'Machine',    'legs'),
  ('Calf Raise',                 'Calves',     'Machine',    'legs'),
  ('Bulgarian Split Squat',      'Quads',      'Dumbbell',   'legs'),
  ('Hip Thrust',                 'Glutes',     'Barbell',    'legs'),
  ('Leg Extension',              'Quads',      'Machine',    'legs'),
  -- LEGS (home)
  ('Bodyweight Squat',           'Quads',      'Bodyweight', 'legs'),
  ('Reverse Lunge',              'Quads',      'Bodyweight', 'legs'),
  ('Glute Bridge',               'Glutes',     'Bodyweight', 'legs'),
  ('Wall Sit',                   'Quads',      'Bodyweight', 'legs'),
  ('Jump Squat',                 'Quads',      'Bodyweight', 'legs'),
  ('Single-leg Calf Raise',      'Calves',     'Bodyweight', 'legs');

-- ═══════════════════════════════════════════════════════════════════════════
--  SEED DATA — Workouts (GYM)
-- ═══════════════════════════════════════════════════════════════════════════

-- Store exercise UUIDs for FK references
DO $$
DECLARE
  -- Push gym workout
  w_push_gym  uuid;
  w_pull_gym  uuid;
  w_legs_gym  uuid;
  -- Home workouts
  w_push_home uuid;
  w_pull_home uuid;
  w_legs_home uuid;
  -- Exercise IDs
  e_bench     uuid; e_incline   uuid; e_ohp       uuid; e_lateral   uuid;
  e_pushdown  uuid; e_skulls    uuid; e_cablefly  uuid; e_dbshoulder uuid;
  e_pushup    uuid; e_pike      uuid; e_dips      uuid; e_diamond    uuid; e_wide uuid;
  e_pullup    uuid; e_bbrow     uuid; e_pulldown  uuid; e_cablerow   uuid;
  e_facepull  uuid; e_dbcurl    uuid; e_hammer    uuid; e_bbcurl     uuid;
  e_bandrow   uuid; e_bandcurl  uuid; e_invrow    uuid; e_chinup     uuid;
  e_squat     uuid; e_rdl       uuid; e_legpress  uuid; e_legcurl    uuid;
  e_calf      uuid; e_bss       uuid; e_hipthrust uuid; e_legext     uuid;
  e_bwsquat   uuid; e_revlunge  uuid; e_glutebridge uuid; e_wallsit  uuid;
  e_jumpsquat uuid; e_slcalf    uuid;
BEGIN
  -- Fetch exercise IDs
  SELECT id INTO e_bench      FROM workout.exercises WHERE name = 'Barbell Bench Press';
  SELECT id INTO e_incline    FROM workout.exercises WHERE name = 'Incline Dumbbell Press';
  SELECT id INTO e_ohp        FROM workout.exercises WHERE name = 'Overhead Press';
  SELECT id INTO e_lateral    FROM workout.exercises WHERE name = 'Dumbbell Lateral Raise';
  SELECT id INTO e_pushdown   FROM workout.exercises WHERE name = 'Tricep Pushdown';
  SELECT id INTO e_skulls     FROM workout.exercises WHERE name = 'Skull Crushers';
  SELECT id INTO e_cablefly   FROM workout.exercises WHERE name = 'Cable Fly';
  SELECT id INTO e_dbshoulder FROM workout.exercises WHERE name = 'Dumbbell Shoulder Press';
  SELECT id INTO e_pushup     FROM workout.exercises WHERE name = 'Push-ups';
  SELECT id INTO e_pike       FROM workout.exercises WHERE name = 'Pike Push-ups';
  SELECT id INTO e_dips       FROM workout.exercises WHERE name = 'Tricep Dips';
  SELECT id INTO e_diamond    FROM workout.exercises WHERE name = 'Diamond Push-ups';
  SELECT id INTO e_wide       FROM workout.exercises WHERE name = 'Wide Push-ups';
  SELECT id INTO e_pullup     FROM workout.exercises WHERE name = 'Pull-ups';
  SELECT id INTO e_bbrow      FROM workout.exercises WHERE name = 'Barbell Row';
  SELECT id INTO e_pulldown   FROM workout.exercises WHERE name = 'Lat Pulldown';
  SELECT id INTO e_cablerow   FROM workout.exercises WHERE name = 'Seated Cable Row';
  SELECT id INTO e_facepull   FROM workout.exercises WHERE name = 'Face Pulls';
  SELECT id INTO e_dbcurl     FROM workout.exercises WHERE name = 'Dumbbell Bicep Curl';
  SELECT id INTO e_hammer     FROM workout.exercises WHERE name = 'Hammer Curl';
  SELECT id INTO e_bbcurl     FROM workout.exercises WHERE name = 'Barbell Curl';
  SELECT id INTO e_bandrow    FROM workout.exercises WHERE name = 'Resistance Band Row';
  SELECT id INTO e_bandcurl   FROM workout.exercises WHERE name = 'Resistance Band Bicep Curl';
  SELECT id INTO e_invrow     FROM workout.exercises WHERE name = 'Inverted Row';
  SELECT id INTO e_chinup     FROM workout.exercises WHERE name = 'Chin-ups';
  SELECT id INTO e_squat      FROM workout.exercises WHERE name = 'Barbell Back Squat';
  SELECT id INTO e_rdl        FROM workout.exercises WHERE name = 'Romanian Deadlift';
  SELECT id INTO e_legpress   FROM workout.exercises WHERE name = 'Leg Press';
  SELECT id INTO e_legcurl    FROM workout.exercises WHERE name = 'Leg Curl';
  SELECT id INTO e_calf       FROM workout.exercises WHERE name = 'Calf Raise';
  SELECT id INTO e_bss        FROM workout.exercises WHERE name = 'Bulgarian Split Squat';
  SELECT id INTO e_hipthrust  FROM workout.exercises WHERE name = 'Hip Thrust';
  SELECT id INTO e_legext     FROM workout.exercises WHERE name = 'Leg Extension';
  SELECT id INTO e_bwsquat    FROM workout.exercises WHERE name = 'Bodyweight Squat';
  SELECT id INTO e_revlunge   FROM workout.exercises WHERE name = 'Reverse Lunge';
  SELECT id INTO e_glutebridge FROM workout.exercises WHERE name = 'Glute Bridge';
  SELECT id INTO e_wallsit    FROM workout.exercises WHERE name = 'Wall Sit';
  SELECT id INTO e_jumpsquat  FROM workout.exercises WHERE name = 'Jump Squat';
  SELECT id INTO e_slcalf     FROM workout.exercises WHERE name = 'Single-leg Calf Raise';

  -- GYM WORKOUTS
  INSERT INTO workout.workouts (name, workout_type, mode, description)
    VALUES ('Push Day A (Gym)', 'push', 'gym', 'Chest, shoulders, triceps with barbell and cables')
    RETURNING id INTO w_push_gym;

  INSERT INTO workout.workout_exercises (workout_id, exercise_id, sets, reps, rest_seconds, sort_order) VALUES
    (w_push_gym, e_bench,      4, '6-8',   180, 1),
    (w_push_gym, e_incline,    3, '8-12',  120, 2),
    (w_push_gym, e_ohp,        3, '8-10',  120, 3),
    (w_push_gym, e_lateral,    3, '12-15',  60, 4),
    (w_push_gym, e_pushdown,   3, '12-15',  60, 5),
    (w_push_gym, e_cablefly,   3, '12-15',  60, 6);

  INSERT INTO workout.workouts (name, workout_type, mode, description)
    VALUES ('Pull Day A (Gym)', 'pull', 'gym', 'Back, biceps, rear delts with barbell and cables')
    RETURNING id INTO w_pull_gym;

  INSERT INTO workout.workout_exercises (workout_id, exercise_id, sets, reps, rest_seconds, sort_order) VALUES
    (w_pull_gym, e_pullup,   4, '6-8',   180, 1),
    (w_pull_gym, e_bbrow,    4, '6-8',   180, 2),
    (w_pull_gym, e_pulldown, 3, '10-12', 120, 3),
    (w_pull_gym, e_cablerow, 3, '10-12', 120, 4),
    (w_pull_gym, e_facepull, 3, '15-20',  60, 5),
    (w_pull_gym, e_bbcurl,   3, '8-12',   90, 6),
    (w_pull_gym, e_hammer,   2, '12-15',  60, 7);

  INSERT INTO workout.workouts (name, workout_type, mode, description)
    VALUES ('Legs Day A (Gym)', 'legs', 'gym', 'Quads, hamstrings, glutes, calves')
    RETURNING id INTO w_legs_gym;

  INSERT INTO workout.workout_exercises (workout_id, exercise_id, sets, reps, rest_seconds, sort_order) VALUES
    (w_legs_gym, e_squat,     4, '5-8',   240, 1),
    (w_legs_gym, e_rdl,       3, '8-10',  180, 2),
    (w_legs_gym, e_legpress,  3, '10-12', 120, 3),
    (w_legs_gym, e_legcurl,   3, '10-12',  90, 4),
    (w_legs_gym, e_bss,       3, '10-12',  90, 5),
    (w_legs_gym, e_calf,      4, '15-20',  60, 6);

  -- HOME WORKOUTS
  INSERT INTO workout.workouts (name, workout_type, mode, description)
    VALUES ('Push Day (Home)', 'push', 'home', 'Chest, shoulders, triceps — bodyweight only')
    RETURNING id INTO w_push_home;

  INSERT INTO workout.workout_exercises (workout_id, exercise_id, sets, reps, rest_seconds, sort_order) VALUES
    (w_push_home, e_pushup,   4, '15-20',  90, 1),
    (w_push_home, e_wide,     3, '12-15',  60, 2),
    (w_push_home, e_pike,     3, '10-12',  90, 3),
    (w_push_home, e_diamond,  3, '10-12',  90, 4),
    (w_push_home, e_dips,     3, '12-15',  60, 5);

  INSERT INTO workout.workouts (name, workout_type, mode, description)
    VALUES ('Pull Day (Home)', 'pull', 'home', 'Back and biceps with bands and bodyweight')
    RETURNING id INTO w_pull_home;

  INSERT INTO workout.workout_exercises (workout_id, exercise_id, sets, reps, rest_seconds, sort_order) VALUES
    (w_pull_home, e_chinup,   4, 'max',   180, 1),
    (w_pull_home, e_invrow,   3, '10-12', 120, 2),
    (w_pull_home, e_bandrow,  3, '15-20',  60, 3),
    (w_pull_home, e_bandcurl, 3, '12-15',  60, 4);

  INSERT INTO workout.workouts (name, workout_type, mode, description)
    VALUES ('Legs Day (Home)', 'legs', 'home', 'Lower body — no equipment needed')
    RETURNING id INTO w_legs_home;

  INSERT INTO workout.workout_exercises (workout_id, exercise_id, sets, reps, rest_seconds, sort_order) VALUES
    (w_legs_home, e_bwsquat,    4, '20-25',  60, 1),
    (w_legs_home, e_jumpsquat,  3, '12-15',  90, 2),
    (w_legs_home, e_revlunge,   3, '12 each', 90, 3),
    (w_legs_home, e_glutebridge,3, '20-25',  60, 4),
    (w_legs_home, e_wallsit,    3, '45-60s',  60, 5),
    (w_legs_home, e_slcalf,     3, '20 each', 45, 6);

END $$;
