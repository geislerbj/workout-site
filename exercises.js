const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON);

let mode = localStorage.getItem('workout-mode') || 'gym';
let allExercises = [];

function setMode(m) {
  mode = m;
  localStorage.setItem('workout-mode', m);
  document.getElementById('gym-btn').classList.toggle('active', m === 'gym');
  document.getElementById('home-btn').classList.toggle('active', m === 'home');
  loadExercises();
}

async function init() {
  mode = localStorage.getItem('workout-mode') || 'gym';
  document.getElementById('gym-btn').classList.toggle('active', mode === 'gym');
  document.getElementById('home-btn').classList.toggle('active', mode === 'home');
  await loadExercises();
  bindUI();
}

async function loadExercises() {
  const { data, error } = await sb
    .schema('workout')
    .from('exercises')
    .select('*')
    .order('name');
  if (error) { console.error(error); return; }
  allExercises = data || [];
  populateFilters();
  renderGrid(allExercises);
}

function renderGrid(exercises) {
  const grid = document.getElementById('exercise-grid');
  document.getElementById('count').textContent = `${exercises.length} exercise${exercises.length !== 1 ? 's' : ''}`;

  if (!exercises.length) {
    grid.innerHTML = '<div class="empty">No exercises found.</div>';
    return;
  }

  grid.innerHTML = exercises.map(e => `
    <div class="exercise-card" data-id="${e.id}">
      <h3>${esc(e.name)}</h3>
      <div class="category">${esc(e.category || '')}</div>
      <div style="margin-top:0.4rem;font-size:0.78rem;color:var(--text-muted);">
        ${e.muscle_group ? esc(e.muscle_group) : ''}${e.equipment ? ' · ' + esc(e.equipment) : ''}
      </div>
    </div>
  `).join('');

  grid.querySelectorAll('.exercise-card').forEach(card => {
    card.addEventListener('click', () => openEdit(card.dataset.id));
  });
}

function populateFilters() {
  const muscles = [...new Set(allExercises.map(e => e.muscle_group).filter(Boolean))].sort();
  const equips = [...new Set(allExercises.map(e => e.equipment).filter(Boolean))].sort();

  const mSel = document.getElementById('muscle-filter');
  const curM = mSel.value;
  mSel.innerHTML = '<option value="">All muscles</option>' +
    muscles.map(m => `<option value="${esc(m)}">${esc(m)}</option>`).join('');
  mSel.value = curM;

  const eSel = document.getElementById('equip-filter');
  const curE = eSel.value;
  eSel.innerHTML = '<option value="">All equipment</option>' +
    equips.map(e => `<option value="${esc(e)}">${esc(e)}</option>`).join('');
  eSel.value = curE;
}

function filterExercises() {
  const q = document.getElementById('search').value.toLowerCase();
  const muscle = document.getElementById('muscle-filter').value;
  const equip = document.getElementById('equip-filter').value;

  const filtered = allExercises.filter(e => {
    const matchQ = !q || e.name.toLowerCase().includes(q) || (e.muscle_group || '').toLowerCase().includes(q);
    const matchM = !muscle || e.muscle_group === muscle;
    const matchE = !equip || e.equipment === equip;
    return matchQ && matchM && matchE;
  });
  renderGrid(filtered);
}

// ── MODAL ─────────────────────────────────────────────────────────────────────

function openAdd() {
  document.getElementById('modal-title').textContent = 'Add Exercise';
  document.getElementById('exercise-form').reset();
  document.getElementById('exercise-id').value = '';
  document.getElementById('delete-btn').style.display = 'none';
  openModal();
}

function openEdit(id) {
  const e = allExercises.find(x => x.id === id);
  if (!e) return;
  document.getElementById('modal-title').textContent = 'Edit Exercise';
  document.getElementById('exercise-id').value = e.id;
  document.getElementById('ex-name').value = e.name;
  document.getElementById('ex-muscle').value = e.muscle_group || '';
  document.getElementById('ex-equipment').value = e.equipment || '';
  document.getElementById('ex-category').value = e.category || 'push';
  document.getElementById('ex-instructions').value = e.instructions || '';
  document.getElementById('delete-btn').style.display = '';
  openModal();
}

function openModal() { document.getElementById('modal').classList.add('open'); }
function closeModal() { document.getElementById('modal').classList.remove('open'); }

async function saveExercise(evt) {
  evt.preventDefault();
  const id = document.getElementById('exercise-id').value;
  const payload = {
    name: document.getElementById('ex-name').value.trim(),
    muscle_group: document.getElementById('ex-muscle').value.trim() || null,
    equipment: document.getElementById('ex-equipment').value.trim() || null,
    category: document.getElementById('ex-category').value,
    instructions: document.getElementById('ex-instructions').value.trim() || null,
  };

  let error;
  if (id) {
    ({ error } = await sb.schema('workout').from('exercises').update(payload).eq('id', id));
  } else {
    ({ error } = await sb.schema('workout').from('exercises').insert(payload));
  }

  if (error) { alert('Error saving: ' + error.message); return; }
  closeModal();
  await loadExercises();
}

async function deleteExercise() {
  const id = document.getElementById('exercise-id').value;
  if (!id || !confirm('Delete this exercise?')) return;
  const { error } = await sb.schema('workout').from('exercises').delete().eq('id', id);
  if (error) { alert('Error deleting: ' + error.message); return; }
  closeModal();
  await loadExercises();
}

function bindUI() {
  document.getElementById('add-btn').addEventListener('click', openAdd);
  document.getElementById('modal-close').addEventListener('click', closeModal);
  document.getElementById('cancel-btn').addEventListener('click', closeModal);
  document.getElementById('delete-btn').addEventListener('click', deleteExercise);
  document.getElementById('modal').addEventListener('click', e => { if (e.target === e.currentTarget) closeModal(); });
  document.getElementById('exercise-form').addEventListener('submit', saveExercise);
  document.getElementById('search').addEventListener('input', filterExercises);
  document.getElementById('muscle-filter').addEventListener('change', filterExercises);
  document.getElementById('equip-filter').addEventListener('change', filterExercises);
}

function esc(str) {
  return String(str ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

init();
