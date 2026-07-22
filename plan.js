const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON);

let mode = localStorage.getItem('workout-mode') || 'gym';
let workouts = [];
let planEntries = {}; // date -> workout_id

// ── MODE ─────────────────────────────────────────────────────────────────────

function setMode(m) {
  mode = m;
  localStorage.setItem('workout-mode', m);
  document.getElementById('gym-btn').classList.toggle('active', m === 'gym');
  document.getElementById('home-btn').classList.toggle('active', m === 'home');
  loadWorkouts();
}

// ── INIT ─────────────────────────────────────────────────────────────────────

async function init() {
  mode = localStorage.getItem('workout-mode') || 'gym';
  document.getElementById('gym-btn').classList.toggle('active', mode === 'gym');
  document.getElementById('home-btn').classList.toggle('active', mode === 'home');

  // Default date range: today → 7 days out
  const today = new Date();
  const end = new Date(today);
  end.setDate(end.getDate() + 6);
  document.getElementById('start-date').value = fmt(today);
  document.getElementById('end-date').value = fmt(end);

  await loadWorkouts();
  await loadPlan();
  bindUI();
}

async function loadWorkouts() {
  const { data, error } = await sb
    .schema('workout')
    .from('workouts')
    .select('*')
    .eq('mode', mode)
    .order('workout_type');
  if (error) { console.error(error); return; }
  workouts = data || [];
  // Refresh selects if grid is rendered
  document.querySelectorAll('.day-card select').forEach(sel => {
    const cur = sel.value;
    populateSelect(sel);
    sel.value = cur;
  });
}

async function loadPlan() {
  const start = document.getElementById('start-date').value;
  const end = document.getElementById('end-date').value;
  if (!start || !end) return;

  const { data, error } = await sb
    .schema('workout')
    .from('plan')
    .select('*')
    .gte('date', start)
    .lte('date', end);
  if (error) { console.error(error); return; }

  planEntries = {};
  (data || []).forEach(p => { planEntries[p.date] = p.workout_id; });

  renderCalendar(start, end);
}

// ── CALENDAR ─────────────────────────────────────────────────────────────────

function renderCalendar(start, end) {
  const grid = document.getElementById('calendar-grid');
  const dates = dateRange(start, end);

  if (!dates.length) {
    grid.innerHTML = '<div class="empty">Select a valid date range.</div>';
    return;
  }

  grid.innerHTML = dates.map(d => {
    const assigned = planEntries[d];
    const w = assigned ? workouts.find(x => x.id === assigned) : null;
    const typeClass = w ? w.workout_type : '';
    const dayName = new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long' });
    const dayDate = new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return `
      <div class="day-card ${typeClass}" data-date="${d}">
        <div class="day-label">${dayName}</div>
        <div class="day-date">${dayDate}</div>
        <select data-date="${d}">
          <option value="">— Rest —</option>
        </select>
        ${w ? `<div class="mt-sm">${typeChip(w.workout_type)}</div>` : ''}
      </div>
    `;
  }).join('');

  // Populate selects and set values
  grid.querySelectorAll('select').forEach(sel => {
    populateSelect(sel);
    const date = sel.dataset.date;
    sel.value = planEntries[date] || '';
    sel.addEventListener('change', () => updateDayCard(sel));
  });
}

function populateSelect(sel) {
  const cur = sel.value;
  sel.innerHTML = '<option value="">— Rest —</option>' +
    workouts.map(w =>
      `<option value="${w.id}">${w.name}</option>`
    ).join('');
  sel.value = cur;
}

function updateDayCard(sel) {
  const date = sel.dataset.date;
  const wid = sel.value;
  const w = wid ? workouts.find(x => x.id === wid) : null;
  const card = sel.closest('.day-card');

  card.className = 'day-card' + (w ? ' ' + w.workout_type : '');

  // Update chip
  let chipEl = card.querySelector('.workout-chip');
  if (chipEl) chipEl.parentElement.remove();
  if (w) {
    const div = document.createElement('div');
    div.className = 'mt-sm';
    div.innerHTML = typeChip(w.workout_type);
    card.appendChild(div);
  }

  if (wid) planEntries[date] = wid;
  else delete planEntries[date];
}

// ── SMART FILL (PPL ROTATION) ─────────────────────────────────────────────────

function smartFill() {
  const start = document.getElementById('start-date').value;
  const end = document.getElementById('end-date').value;
  const dates = dateRange(start, end);
  if (!dates.length) return;

  const types = ['push', 'pull', 'legs'];

  // Find last assigned workout to continue pattern
  let lastType = detectLastType(start);
  let typeIdx = lastType ? (types.indexOf(lastType) + 1) % 3 : 0;

  dates.forEach(d => {
    if (planEntries[d]) return; // don't overwrite existing

    const dayOfWeek = new Date(d + 'T12:00:00').getDay(); // 0=Sun
    if (dayOfWeek === 0) {
      // Sunday = rest
      return;
    }

    const wType = types[typeIdx % 3];
    const pool = workouts.filter(w => w.workout_type === wType);
    if (!pool.length) { typeIdx++; return; }

    const chosen = pool[Math.floor(Math.random() * pool.length)];
    planEntries[d] = chosen.id;

    // Update the select in the DOM
    const sel = document.querySelector(`.day-card[data-date="${d}"] select`);
    if (sel) {
      sel.value = chosen.id;
      updateDayCard(sel);
    }

    typeIdx++;
  });
}

function detectLastType(startDate) {
  // Look at the last 7 days before startDate in planEntries
  // or from DB — for simplicity, just start fresh if no hint
  return null;
}

// ── SAVE PLAN ─────────────────────────────────────────────────────────────────

async function savePlan() {
  const btn = document.getElementById('save-btn');
  btn.textContent = 'Saving…';

  const start = document.getElementById('start-date').value;
  const end = document.getElementById('end-date').value;
  const dates = dateRange(start, end);

  // Upsert all dates in range
  const upserts = dates.map(d => ({
    date: d,
    workout_id: planEntries[d] || null,
    mode,
  }));

  const { error } = await sb.schema('workout').from('plan').upsert(upserts, { onConflict: 'date' });
  if (error) { alert('Save failed: ' + error.message); btn.textContent = 'Save Plan'; return; }
  btn.textContent = 'Saved ✓';
  setTimeout(() => { btn.textContent = 'Save Plan'; }, 2000);
}

async function clearAll() {
  if (!confirm('Clear all assignments in this range?')) return;
  const start = document.getElementById('start-date').value;
  const end = document.getElementById('end-date').value;
  const dates = dateRange(start, end);
  dates.forEach(d => { delete planEntries[d]; });
  renderCalendar(start, end);
}

// ── BIND UI ───────────────────────────────────────────────────────────────────

function bindUI() {
  document.getElementById('load-btn').addEventListener('click', loadPlan);
  document.getElementById('fill-btn').addEventListener('click', smartFill);
  document.getElementById('clear-btn').addEventListener('click', clearAll);
  document.getElementById('save-btn').addEventListener('click', savePlan);
}

// ── UTIL ──────────────────────────────────────────────────────────────────────

function fmt(d) {
  return d.toISOString().slice(0, 10);
}

function dateRange(start, end) {
  const dates = [];
  let cur = new Date(start + 'T12:00:00');
  const last = new Date(end + 'T12:00:00');
  while (cur <= last) {
    dates.push(fmt(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return dates;
}

function typeChip(type) {
  return `<span class="workout-chip chip-${type}">${type}</span>`;
}

init();
