// Data layer. Phase 5 adds cloud sync here without rewriting the screens.
const Store = (() => {
  const KEY = 'teachflow.tasks.v1';
  const PRIORITIES = ['High', 'Medium', 'Low'];
  const CATEGORIES = ['Lesson planning', 'Grading', 'Admin', 'Meetings', 'Personal'];

  function clean(t) {
    if (!t || typeof t.id !== 'string' || typeof t.title !== 'string') return null;
    return {
      id: t.id.slice(0, 60),
      title: t.title.slice(0, 120),
      notes: String(t.notes || '').slice(0, 1000),
      due: /^\d{4}-\d{2}-\d{2}$/.test(t.due) ? t.due : '',
      priority: PRIORITIES.includes(t.priority) ? t.priority : 'Medium',
      category: CATEGORIES.includes(t.category) ? t.category : 'Admin',
      done: t.done === true,
      deleted: t.deleted === true,
      updatedAt: Number(t.updatedAt) || Date.now()
    };
  }
  // Throws on damaged data so it is never silently overwritten.
  const read = () => JSON.parse(localStorage.getItem(KEY) || '[]').map(clean).filter(Boolean);
  const write = list => localStorage.setItem(KEY, JSON.stringify(list));
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  function save(task) {
    const item = clean({ ...task, id: task.id || newId(), updatedAt: Date.now() });
    write([...read().filter(t => t.id !== item.id), item]);
  }
  return {
    all: () => read().filter(t => !t.deleted),
    save,
    // Keeps an empty marker so a later sync knows the task was deleted.
    remove: id => save({ id, title: '', deleted: true }),
    exportJSON: () => JSON.stringify({ app: 'TeachFlow', version: 1, tasks: read() }, null, 2),
    importJSON(text) {
      const data = JSON.parse(text);
      if (data.app !== 'TeachFlow' || !Array.isArray(data.tasks) || data.tasks.length > 5000)
        throw new Error('Not a valid TeachFlow backup.');
      const map = new Map(read().map(t => [t.id, t]));
      data.tasks.map(clean).filter(Boolean).forEach(t => {
        if (!map.has(t.id) || t.updatedAt > map.get(t.id).updatedAt) map.set(t.id, t);
      });
      write([...map.values()]);
    },
    clear: () => localStorage.removeItem(KEY)
  };
})();
