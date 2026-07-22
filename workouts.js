const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON);

let mode = localStorage.getItem('workout-mode') || 'gym';
let allWorkouts = [];
let allExercises = {};

function setMode(m) {
  mode = m;
  localStorage.setItem('workout-mode', m);
  document.getElementById('gym-btn').classList.toggle('active', m === 'gym');
  document.getElementById('home-btn').classList.toggle('active', m === 'home');
  loadWorkouts();
}

async function init() {
  mode = localStorage.getItem('workout-mode') || 'gym';
  document.getElementById('gym-btn').classList.toggle('active', mode === 'gym');
  document.getElementById('home-btn').classList.toggle('active', mode === 'home');
  await Promise.all([loadExercises(), loadWorkouts()]);
  bindUI();
}

async function loadExercises() {
  const { data } = await sb.schema('workout').from('exercises').select('id, name, muscle_group, equipment');
  (data || []).forEach(e => { allExercises[e.id] = e; });
}

async function loadWorkouts() {
  const { data, error } = await sb
    .schema('workout')
    .from('workouts')
    .select(`*, workout_exercises(exercise_id, sets, reps, rest_seconds, notes, sort_order)`)
    .eq('mode', mode)
    .order('workout_type');
  if (error) { console.error(error); return; }
  allWorkouts = data || [];
  renderGrid();
}

function renderGrid() {
  const grid = document.getElementById('workout-grid');
  if (!allWorkouts.length) {
    grid.innerHTML = '<div class="empty">No workouts found for this mode.</div>';
    return;
  }

  const byType = {};
  allWorkouts.forEach(w => {
    if (!byType[w.workout_type]) byType[w.workout_type] = [];
    byType[w.workout_type].push(w);
  });

  const typeOrder = ['push', 'pull', 'legs'];
  grid.innerHTML = typeOrder
    .filter(t => byType[t])
    .flatMap(t => byType[t])
    .map(w => {
      const exs = (w['workout_exercises'] || []);
      const muscleGroups = [...new Set(exs.map(e => allExercises[e.exercise_id]?.muscle_group).filter(Boolean))];
      return `
        <div class="workout-card" data-id="${w.id}">
          <div style="margin-bottom:0.5rem;">${typeChip(w.workout_type)}</div>
          <h3>${esc(w.name)}</h3>
          <div class="exercise-count">${exs.length} exercise${exs.length !== 1 ? 's' : ''}</div>
          <div class="muscle-tags">
            ${muscleGroups.map(m => `<span class="tag">${esc(m)}</span>`).join('')}
          </div>
        </div>
      `;
    }).join('');

  grid.querySelectorAll('.workout-card').forEach(card => {
    card.addEventListener('click', () => openWorkout(card.dataset.id));
  });
}

function openWorkout(id) {
  const w = allWorkouts.find(x => x.id === id);
  if (!w) return;

  document.getElementById('wm-name').textContent = w.name;
  document.getElementById('wm-chip').innerHTML = typeChip(w.workout_type);
  document.getElementById('wm-description').textContent = w.description || '';

  const exs = (w['workout_exercises'] || [])
    .slice()
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));

  const exEl = document.getElementById('wm-exercises');
  if (!exs.length) {
    exEl.innerHTML = '<div class="empty">No exercises in this workout.</div>';
  } else {
    exEl.innerHTML = exs.map((we, i) => {
      const ex = allExercises[we.exercise_id];
      const setsReps = [we.sets && `${we.sets} sets`, we.reps && `${we.reps} reps`].filter(Boolean).join(' × ');
      return `
        <div class="exercise-list-item">
          <div class="ex-number">${i + 1}</div>
          <div class="ex-info">
            <strong>${esc(ex?.name || 'Unknown')}</strong>
            <span>${esc(ex?.muscle_group || '')}${ex?.equipment ? ' · ' + esc(ex.equipment) : ''}</span>
            ${we.notes ? `<span style="display:block;color:var(--text-muted);font-size:0.78rem;margin-top:0.1rem;">${esc(we.notes)}</span>` : ''}
          </div>
          <div class="ex-sets-reps">${setsReps}</div>
        </div>
      `;
    }).join('');
  }

  document.getElementById('workout-modal').classList.add('open');
}

function bindUI() {
  document.getElementById('wm-close').addEventListener('click', () => {
    document.getElementById('workout-modal').classList.remove('open');
  });
  document.getElementById('workout-modal').addEventListener('click', e => {
    if (e.target === e.currentTarget) e.currentTarget.classList.remove('open');
  });
}

function typeChip(type) {
  return `<span class="workout-chip chip-${type}">${type}</span>`;
}

function esc(str) {
  return String(str ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

init();
