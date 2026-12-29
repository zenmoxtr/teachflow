const view = document.getElementById('view');
const dialog = document.getElementById('editor');
const form = document.getElementById('form');
const filters = { q: '', status: 'Pending', priority: 'All', category: 'All' };
let editing = null;

// Builds elements safely: user text is never treated as HTML.
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  el.append(...kids.flat());
  return el;
}
const day = (offset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
};
const byDue = (a, b) => (a.due || '9999').localeCompare(b.due || '9999');
function attempt(fn) {
  try { fn(); render(); }
  catch (e) { alert('Could not complete that: ' + e.message); }
}

function openEditor(task) {
  editing = task || null;
  form.reset();
  if (task) for (const k of ['title', 'notes', 'due', 'priority', 'category']) form.elements[k].value = task[k];
  document.getElementById('formTitle').textContent = task ? 'Edit task' : 'New task';
  dialog.showModal();
}
form.addEventListener('submit', e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  data.title = data.title.trim();
  if (!data.title) return alert('Please enter a title.');
  attempt(() => { Store.save({ ...editing, ...data }); dialog.close(); });
});
document.getElementById('cancel').onclick = () => dialog.close();

function card(t) {
  const late = !t.done && t.due && t.due < day();
  return h('article', { class: 'card' + (t.done ? ' done' : '') },
    h('h3', {}, t.title),
    h('p', { class: 'muted' }, `${t.priority} priority · ${t.category} · ${t.due ? 'Due ' + t.due : 'No deadline'}${late ? ' · ⚠️ Overdue' : ''}`),
    t.notes ? h('p', {}, t.notes) : [],
    h('div', { class: 'row' },
      h('button', { onclick: () => attempt(() => Store.save({ ...t, done: !t.done })) }, t.done ? 'Reopen' : 'Complete'),
      h('button', { onclick: () => openEditor(t) }, 'Edit'),
      h('button', { onclick: () => { if (confirm(`Delete "${t.title}"?`)) attempt(() => Store.remove(t.id)); } }, 'Delete')));
}
const newButton = () => h('button', { class: 'primary', onclick: () => openEditor() }, '+ New task');

function welcome() {
  return [
    h('section', { class: 'hero' },
      h('img', { src: 'icon.svg', alt: 'TeachFlow logo', width: 64, height: 64 }),
      h('h1', {}, 'TeachFlow'),
      h('p', {}, 'Less paperwork, more teaching. Organise your school tasks and deadlines in one place.'),
      h('a', { class: 'button', href: '#home' }, 'Open the app'),
      h('p', {}, 'No account needed. Data stays on this device.')),
    h('div', { class: 'grid' }, ['📋 Prioritise tasks', '⏰ Track deadlines', '📶 Works offline after first load']
      .map(x => h('div', { class: 'card' }, x)))
  ];
}

function home() {
  const all = Store.all(), pending = all.filter(t => !t.done), done = all.length - pending.length;
  const overdue = pending.filter(t => t.due && t.due < day()).sort(byDue);
  const soon = pending.filter(t => t.due >= day() && t.due <= day(7)).sort(byDue);
  const name = localStorage.getItem('teachflow.name') || 'Teacher';
  return [
    h('h1', {}, `Welcome, ${name}`),
    h('div', { class: 'grid' }, [['Pending', pending.length], ['Completed', done], ['Overdue', overdue.length], ['Due in 7 days', soon.length]]
      .map(([label, n]) => h('div', { class: 'card' }, h('div', { class: 'big' }, String(n)), label))),
    h('div', { class: 'card' },
      h('p', {}, all.length ? `${Math.round(done / all.length * 100)}% of your tasks are complete` : 'Add your first task to see progress.'),
      h('progress', { max: all.length || 1, value: done })),
    h('div', { class: 'row' }, newButton(), h('a', { class: 'button', href: '#tasks' }, 'View all tasks')),
    h('h2', {}, 'Overdue and upcoming'),
    overdue.length + soon.length ? [...overdue, ...soon].map(card) : h('p', { class: 'muted' }, 'Nothing due this week.')
  ];
}

function tasks() {
  const list = h('div');
  const draw = () => {
    const q = filters.q.toLowerCase();
    const found = Store.all().filter(t =>
      (t.title + ' ' + t.notes).toLowerCase().includes(q) &&
      (filters.status === 'All' || t.done === (filters.status === 'Completed')) &&
      (filters.priority === 'All' || t.priority === filters.priority) &&
      (filters.category === 'All' || t.category === filters.category)).sort(byDue);
    list.replaceChildren(...(found.length ? found.map(card) : [h('p', { class: 'muted' }, 'No matching tasks.')]));
  };
  const select = (key, label, options) => {
    const el = h('select', { 'aria-label': label, onchange: e => { filters[key] = e.target.value; draw(); } },
      options.map(o => h('option', { value: o }, o === 'All' ? `All (${label})` : o)));
    el.value = filters[key];
    return el;
  };
  draw();
  return [
    h('h1', {}, 'Tasks'),
    h('div', { class: 'row' }, newButton(),
      h('input', { class: 'grow', type: 'search', placeholder: 'Search tasks', 'aria-label': 'Search tasks', value: filters.q, oninput: e => { filters.q = e.target.value; draw(); } }),
      select('status', 'status', ['All', 'Pending', 'Completed']),
      select('priority', 'priority', ['All', 'High', 'Medium', 'Low']),
      select('category', 'category', ['All', 'Lesson planning', 'Grading', 'Admin', 'Meetings', 'Personal'])),
    list
  ];
}

function setTheme(theme) {
  localStorage.setItem('teachflow.theme', theme);
  document.documentElement.dataset.theme = theme;
}
function download() {
  const url = URL.createObjectURL(new Blob([Store.exportJSON()], { type: 'application/json' }));
  h('a', { href: url, download: `teachflow-backup-${day()}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function upload(e) {
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > 1000000) return alert('File is too large (1 MB limit).');
  try { Store.importJSON(await file.text()); alert('Backup imported.'); render(); }
  catch (err) { alert('Import failed: ' + err.message); }
}
function samples() {
  attempt(() => [['Prepare fraction worksheet', 'Lesson planning', 'High', 1], ['Mark sample quiz', 'Grading', 'Medium', 3], ['Staff meeting notes', 'Meetings', 'Low', 6]]
    .forEach(([title, category, priority, n]) => Store.save({ title, category, priority, due: day(n), notes: 'Fictional sample' })));
}

function settings() {
  return [
    h('h1', {}, 'Settings'),
    h('div', { class: 'card' },
      h('label', {}, 'Display name', h('input', { maxlength: 40, value: localStorage.getItem('teachflow.name') || '', onchange: e => localStorage.setItem('teachflow.name', e.target.value.trim()) })),
      h('button', { onclick: () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark') }, 'Switch light / dark theme')),
    h('div', { class: 'card' },
      h('h3', {}, 'Your data'),
      h('p', { class: 'muted' }, 'Stored unencrypted in this browser only. Do not enter real student information. Clearing browser data erases it, so export backups.'),
      h('div', { class: 'row' },
        h('button', { onclick: download }, 'Export backup'),
        h('button', { onclick: samples }, 'Add sample tasks'),
        h('button', { onclick: () => { if (confirm('Permanently delete all tasks on this device?')) attempt(Store.clear); } }, 'Delete all tasks')),
      h('label', {}, 'Import backup (.json, max 1 MB)', h('input', { type: 'file', accept: '.json,application/json', onchange: upload })))
  ];
}

const pages = { welcome, home, tasks, settings };
function render() {
  const route = location.hash.slice(1);
  const page = pages.hasOwnProperty(route) ? route : 'welcome';
  document.body.classList.toggle('welcome', page === 'welcome');
  document.getElementById('nav').hidden = page === 'welcome';
  document.querySelectorAll('#nav a').forEach(a =>
    a.hash === '#' + page ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  try { view.replaceChildren(...pages[page]().flat()); }
  catch (e) { view.replaceChildren(h('p', {}, 'Saved data could not be read. It has not been changed. ' + e.message)); }
}

document.documentElement.dataset.theme = localStorage.getItem('teachflow.theme') ||
  (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
addEventListener('hashchange', render);
addEventListener('storage', render);
render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
