'use strict';

const STORAGE_KEY = 'margin-study-notes-v1';
const SUBJECT_COLORS = ['color-1', 'color-2', 'color-3', 'color-4', 'color-5'];
const seedNotes = [
  { id: 'seed-bio', title: 'Cell structure & function', subject: 'Biology', chapter: 'Cell biology', body: '<p>Every living organism is made of cells. The cell is the smallest unit of life, carrying out all the processes an organism needs to survive.</p><h2>Key organelles</h2><ul><li><b>Nucleus</b> — stores genetic information and directs cell activity.</li><li><b>Mitochondria</b> — releases energy through cellular respiration.</li><li><b>Ribosomes</b> — builds proteins from amino acids.</li></ul>', pinned: true, color: '#fffdf8', updated: Date.now() - 2100000, created: Date.now() - 2100000 },
  { id: 'seed-calc', title: 'Derivatives: the essentials', subject: 'Mathematics', chapter: 'Differential calculus', body: '<p>A derivative measures the instantaneous rate of change of a function. It is also the slope of a curve at a specific point.</p><div class="task-line"><input type="checkbox"><span>Review the power rule: d(xⁿ)/dx = nxⁿ⁻¹</span></div><div class="task-line"><input type="checkbox"><span>Practice the product and chain rules</span></div>', pinned: false, color: '#eaf1ff', updated: Date.now() - 5400000, created: Date.now() - 5400000 },
  { id: 'seed-lit', title: 'Themes in The Great Gatsby', subject: 'Literature', chapter: 'American novels', body: '<p>Fitzgerald uses the green light as a symbol of Gatsby’s longing for an ideal future. It sits just out of reach, much like the American Dream in the novel.</p><p><b>Remember:</b> the dream itself is not necessarily corrupt; it is the pursuit of wealth and status that distorts it.</p>', pinned: false, color: '#e8f4ec', updated: Date.now() - 86400000, created: Date.now() - 86400000 },
  { id: 'seed-chem', title: 'Balancing chemical equations', subject: 'Chemistry', chapter: 'Chemical reactions', body: '<p>Atoms are conserved in a chemical reaction, so each element must have the same number of atoms on both sides.</p><div class="task-line"><input type="checkbox" checked><span>Count atoms on each side</span></div><div class="task-line"><input type="checkbox" checked><span>Adjust coefficients, never subscripts</span></div>', pinned: true, color: '#fef3c7', updated: Date.now() - 172800000, created: Date.now() - 172800000 }
];

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const ui = {
  list: $('#notesList'), empty: $('#emptyState'), emptyTitle: $('#emptyTitle'), emptyMessage: $('#emptyMessage'),
  title: $('#noteTitle'), subject: $('#noteSubject'), chapter: $('#noteChapter'), body: $('#noteBody'), paper: $('#notePaper'),
  editorBlank: $('#editorBlank'), editorView: $('#editorView'), search: $('#searchInput'), toast: $('#toast'),
  subjectList: $('#subjectList'), chapterList: $('#chapterList'),
};
let state = loadState();
let selectedId = null;
let activeView = 'all';
let activeFilter = 'all';
let activeCollection = null;
let sortOldest = false;
let toastTimer;
let saveTimer;
let drawing = false;
let drawContext;
let lastDrawPoint = null;

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && Array.isArray(saved.notes)) return { notes: saved.notes, lists: saved.lists || [], subjects: saved.subjects || [] };
  } catch (error) {
    console.warn('Could not read saved notes:', error);
  }
  return { notes: seedNotes.map(note => ({ ...note })), lists: [], subjects: [] };
}
function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    $('#saveStatus').textContent = 'All changes saved';
    $('.save-dot').classList.remove('saving', 'error');
  } catch (error) {
    $('#saveStatus').textContent = 'Storage is full';
    $('.save-dot').classList.add('error');
    toast('Could not save — this browser’s storage may be full. Try removing a large image.');
  }
}
function queueSave() {
  $('#saveStatus').textContent = 'Saving…';
  $('.save-dot').classList.add('saving');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { persist(); renderNotes(); renderCounts(); }, 260);
}
function escapeHTML(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function plainText(html = '') {
  const box = document.createElement('div'); box.innerHTML = html; return (box.innerText || box.textContent || '').replace(/\s+/g, ' ').trim();
}
function relativeDate(time) {
  const minutes = Math.max(0, Math.floor((Date.now() - time) / 60000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60); if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24); return days === 1 ? 'Yesterday' : `${days}d ago`;
}
function taskStats(note) {
  const doc = document.createElement('div'); doc.innerHTML = note.body || '';
  const boxes = $$('input[type="checkbox"]', doc);
  return { total: boxes.length, checked: boxes.filter(box => box.checked).length, complete: boxes.length > 0 && boxes.every(box => box.checked) };
}
function allSubjects() {
  return [...new Set([...state.subjects, ...state.notes.map(note => note.subject).filter(Boolean)])].sort((a, b) => a.localeCompare(b));
}
function allChapters() {
  return [...new Set([...state.lists, ...state.notes.map(note => note.chapter).filter(Boolean)])].sort((a, b) => a.localeCompare(b));
}
function renderCounts() {
  $('#allCount').textContent = state.notes.length;
  $('#pinnedCount').textContent = state.notes.filter(note => note.pinned).length;
  $('#noteCountLabel').textContent = `${state.notes.length} ${state.notes.length === 1 ? 'NOTE' : 'NOTES'}`;
  $('#subjectOptions').innerHTML = allSubjects().map(item => `<option value="${escapeHTML(item)}"></option>`).join('');
  $('#chapterOptions').innerHTML = allChapters().map(item => `<option value="${escapeHTML(item)}"></option>`).join('');
  renderCollections();
}
function renderCollections() {
  const subjects = allSubjects();
  ui.subjectList.innerHTML = subjects.length ? subjects.map((name, index) => {
    const count = state.notes.filter(note => note.subject === name).length;
    const active = activeCollection?.type === 'subject' && activeCollection.name === name;
    return `<button class="collection-item ${active ? 'active' : ''}" data-collection="subject" data-name="${escapeHTML(name)}"><span class="subject-swatch ${SUBJECT_COLORS[index % SUBJECT_COLORS.length]}"></span>${escapeHTML(name)}<span class="collection-count">${count}</span></button>`;
  }).join('') : '<div class="collection-item" style="color:#b4b5c0;cursor:default">Add your first subject</div>';
  const chapters = allChapters();
  ui.chapterList.innerHTML = chapters.length ? chapters.map(name => {
    const count = state.notes.filter(note => note.chapter === name).length;
    const active = activeCollection?.type === 'chapter' && activeCollection.name === name;
    return `<button class="collection-item ${active ? 'active' : ''}" data-collection="chapter" data-name="${escapeHTML(name)}"><span class="collection-symbol">▦</span>${escapeHTML(name)}<span class="collection-count">${count}</span></button>`;
  }).join('') : '<div class="collection-item" style="color:#b4b5c0;cursor:default">Make a chapter list</div>';
}
function getVisibleNotes() {
  let notes = [...state.notes];
  if (activeView === 'pinned') notes = notes.filter(note => note.pinned);
  if (activeView === 'completed') notes = notes.filter(note => taskStats(note).complete);
  if (activeCollection?.type === 'subject') notes = notes.filter(note => note.subject === activeCollection.name);
  if (activeCollection?.type === 'chapter') notes = notes.filter(note => note.chapter === activeCollection.name);
  if (activeFilter === 'pinned') notes = notes.filter(note => note.pinned);
  if (activeFilter === 'recent') notes = notes.filter(note => Date.now() - note.updated < 7 * 86400000);
  const query = ui.search.value.trim().toLocaleLowerCase();
  if (query) notes = notes.filter(note => [note.title, note.subject, note.chapter, plainText(note.body)].join(' ').toLocaleLowerCase().includes(query));
  notes.sort((a, b) => sortOldest ? a.updated - b.updated : b.updated - a.updated);
  return notes;
}
function renderNotes() {
  const notes = getVisibleNotes();
  ui.list.innerHTML = notes.map(note => {
    const text = plainText(note.body) || 'No description yet — open this note to add your thoughts.';
    const tasks = taskStats(note);
    const tag = tasks.complete ? '<span class="card-tag complete-tag">✓ Completed</span>' : tasks.total ? `<span class="card-tag">☑ ${tasks.checked}/${tasks.total} topics</span>` : '';
    return `<article class="note-card ${selectedId === note.id ? 'selected' : ''}" data-note-id="${escapeHTML(note.id)}" style="${note.color && note.color !== '#fffdf8' ? `background:${escapeHTML(note.color)}` : ''}" tabindex="0" role="button" aria-label="Open ${escapeHTML(note.title || 'Untitled note')}">
      <div class="card-top"><span class="card-subject">${escapeHTML(note.subject || 'Unsorted')}</span>${note.chapter ? `<span class="card-separator">/</span><span class="card-chapter">${escapeHTML(note.chapter)}</span>` : ''}${note.pinned ? '<span class="card-pin" title="Important">✦</span>' : ''}</div>
      <h3 class="card-title">${escapeHTML(note.title || 'Untitled note')}</h3><p class="card-preview">${escapeHTML(text)}</p>
      <div class="card-bottom">${tag}<span class="card-date">${relativeDate(note.updated)}</span></div></article>`;
  }).join('');
  ui.empty.classList.toggle('hidden', notes.length > 0);
  if (!notes.length) {
    const query = ui.search.value.trim();
    ui.emptyTitle.textContent = query ? 'No notes found' : activeView === 'completed' ? 'Nothing completed just yet' : activeView === 'pinned' || activeFilter === 'pinned' ? 'No important notes yet' : 'A fresh page awaits';
    ui.emptyMessage.textContent = query ? 'Try another search, or clear the search box.' : activeView === 'completed' ? 'Finish every checklist topic in a note and it’ll show up here.' : 'Start a note, collect your thoughts, and make this space yours.';
  }
  renderCountsOnly();
}
function renderCountsOnly() {
  $('#allCount').textContent = state.notes.length;
  $('#pinnedCount').textContent = state.notes.filter(note => note.pinned).length;
  $('#noteCountLabel').textContent = `${getVisibleNotes().length} ${getVisibleNotes().length === 1 ? 'NOTE' : 'NOTES'}`;
}
function setView(view) {
  activeView = view; activeCollection = null;
  $('#sidebar').classList.remove('mobile-open'); $('#sidebarScrim').classList.remove('visible');
  $$('.nav-item').forEach(button => button.classList.toggle('active', button.dataset.view === view));
  const labels = { all: 'All notes', pinned: 'Important', completed: 'Completed' };
  const titles = { all: 'All notes', pinned: 'Important notes', completed: 'Completed topics' };
  $('#currentViewLabel').textContent = labels[view]; $('#pageTitle').innerHTML = `${titles[view]}<span class="heading-period">.</span>`;
  $('#pageSubtitle').textContent = view === 'pinned' ? 'The thoughts worth coming back to.' : view === 'completed' ? 'Look at you, making progress.' : 'A little structure goes a long way.';
  $('#notesEyebrow').innerHTML = `YOUR LIBRARY <span class="eyebrow-dot"></span> <span id="noteCountLabel">0 NOTES</span>`;
  renderNotes(); renderCollections();
}
function setCollection(type, name) {
  activeView = 'all'; activeCollection = { type, name };
  $('#sidebar').classList.remove('mobile-open'); $('#sidebarScrim').classList.remove('visible');
  $$('.nav-item').forEach(button => button.classList.toggle('active', button.dataset.view === 'all'));
  const label = name;
  $('#currentViewLabel').textContent = label;
  $('#pageTitle').innerHTML = `${escapeHTML(label)}<span class="heading-period">.</span>`;
  $('#pageSubtitle').textContent = type === 'subject' ? 'Notes gathered under this subject.' : 'Everything in this chapter list.';
  renderNotes(); renderCollections();
}
function showEditor(note) {
  selectedId = note.id;
  ui.editorBlank.classList.add('hidden'); ui.editorView.classList.remove('hidden');
  ui.title.value = note.title || ''; ui.subject.value = note.subject || ''; ui.chapter.value = note.chapter || '';
  ui.body.innerHTML = note.body || ''; ui.paper.style.backgroundColor = note.color || '#fffdf8';
  $$('.task-line', ui.body).forEach(line => line.classList.toggle('done', $('input[type="checkbox"]', line)?.checked || false));
  $('.color-dot').style.backgroundColor = note.color || '#f5e1a3';
  $('#pinBtn').classList.toggle('pinned', !!note.pinned);
  $('#pinBtn').querySelector('span').textContent = note.pinned ? '✦' : '☆';
  const updated = new Date(note.updated);
  $('#noteDate').textContent = `${updated.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }).toUpperCase()} · ${updated.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }).toUpperCase()}`;
  updateWordCount(); renderNotes();
  if (window.matchMedia('(max-width: 650px)').matches) $('#editorPanel').classList.add('mobile-open');
}
function openNote(id) { const note = state.notes.find(item => item.id === id); if (note) showEditor(note); }
function createNote() {
  const note = { id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, title: '', subject: activeCollection?.type === 'subject' ? activeCollection.name : '', chapter: activeCollection?.type === 'chapter' ? activeCollection.name : '', body: '', pinned: false, color: '#fffdf8', updated: Date.now(), created: Date.now() };
  state.notes.unshift(note); persist(); showEditor(note); ui.title.focus(); ui.title.setSelectionRange(0, 0); renderNotes();
  if (window.matchMedia('(max-width: 650px)').matches) $('#editorPanel').classList.add('mobile-open');
}
function currentNote() { return state.notes.find(note => note.id === selectedId); }
function saveCurrent() {
  const note = currentNote(); if (!note) return;
  note.title = ui.title.value.trimStart(); note.subject = ui.subject.value.trim(); note.chapter = ui.chapter.value.trim();
  $$('.task-line input[type="checkbox"]', ui.body).forEach(box => box.checked ? box.setAttribute('checked', '') : box.removeAttribute('checked'));
  note.body = ui.body.innerHTML;
  note.updated = Date.now(); note.color = ui.paper.style.backgroundColor || note.color || '#fffdf8';
  queueSave();
}
function updateWordCount() {
  const text = ui.body.innerText.trim(); const words = text ? text.split(/\s+/).length : 0;
  $('#wordCount').textContent = `${words} ${words === 1 ? 'WORD' : 'WORDS'}`;
}
function toast(message) {
  ui.toast.textContent = message; ui.toast.classList.add('show'); clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ui.toast.classList.remove('show'), 2600);
}
function addTaskLine() {
  ui.body.focus(); document.execCommand('insertHTML', false, '<div class="task-line"><input type="checkbox"><span contenteditable="true">New topic</span></div><p><br></p>');
  const spans = $$('.task-line span', ui.body); spans.at(-1)?.focus(); saveCurrent();
}
function insertLink() {
  const urlInput = prompt('Paste a link URL:'); if (!urlInput) return;
  let url; try { url = new URL(urlInput); } catch { toast('Enter a complete link, including https://'); return; }
  if (!['http:', 'https:', 'mailto:'].includes(url.protocol)) { toast('Only web links and email links are supported.'); return; }
  const label = prompt('Link text (optional):') || url.href;
  ui.body.focus(); document.execCommand('insertHTML', false, `<a href="${escapeHTML(url.href)}" target="_blank" rel="noopener noreferrer">${escapeHTML(label)}</a>`); saveCurrent();
}
function fileToDataURL(file) { return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(file); }); }
async function insertImages(files) {
  const note = currentNote(); if (!note) return;
  for (const file of files) {
    if (!file.type.startsWith('image/')) continue;
    try {
      const data = await fileToDataURL(file);
      const safeName = file.name.replace(/[^\w.-]+/g, '_');
      const imagePath = `/image/${Date.now()}-${safeName}`;
      ui.body.focus();
      document.execCommand('insertHTML', false, `<div class="note-image-wrap"><img class="note-image" src="${data}" alt="${escapeHTML(file.name)}" data-image-path="${escapeHTML(imagePath)}"><div class="image-caption">${escapeHTML(imagePath)}</div></div><p><br></p>`);
    } catch { toast(`Could not add ${file.name}.`); }
  }
  saveCurrent(); updateWordCount(); toast('Image saved with this note. Use “Save images” to export it into an /image folder.');
}
function getImages(note = currentNote()) {
  if (!note) return [];
  const box = document.createElement('div'); box.innerHTML = note.body || '';
  return $$('img.note-image', box).map((img, index) => ({ src: img.src, name: (img.dataset.imagePath || `/image/note-image-${index + 1}.png`).split('/').pop() }));
}
async function downloadImages() {
  const images = getImages(); if (!images.length) { toast('This note has no images to save yet.'); return; }
  if ('showDirectoryPicker' in window) {
    try {
      const root = await window.showDirectoryPicker({ mode: 'readwrite' });
      const folder = await root.getDirectoryHandle('image', { create: true });
      for (const image of images) {
        const response = await fetch(image.src); const blob = await response.blob();
        const handle = await folder.getFileHandle(image.name, { create: true });
        const writable = await handle.createWritable(); await writable.write(blob); await writable.close();
      }
      toast(`${images.length} image${images.length === 1 ? '' : 's'} saved in the selected /image folder.`); return;
    } catch (error) {
      if (error.name === 'AbortError') return;
      console.warn('Folder export unavailable:', error);
    }
  }
  images.forEach(image => { const a = document.createElement('a'); a.href = image.src; a.download = image.name; a.click(); });
  toast('Image download started. Choose an image folder in your browser’s save dialog.');
}
function insertImageData(dataURL, filename) {
  ui.body.focus(); const path = `/image/${filename}`;
  document.execCommand('insertHTML', false, `<div class="note-image-wrap"><img class="note-image" src="${dataURL}" alt="Sketch" data-image-path="${path}"><div class="image-caption">${path} · sketch</div></div><p><br></p>`);
  saveCurrent(); updateWordCount();
}
async function copyNote() {
  const note = currentNote(); if (!note) return;
  const html = `<h1>${escapeHTML(note.title || 'Untitled note')}</h1><p><b>${escapeHTML(note.subject || 'Unsorted')}${note.chapter ? ` · ${escapeHTML(note.chapter)}` : ''}</b></p>${note.body}`;
  const text = `${note.title || 'Untitled note'}\n${note.subject || 'Unsorted'}${note.chapter ? ` · ${note.chapter}` : ''}\n\n${plainText(note.body)}`;
  try {
    if (navigator.clipboard?.write && window.ClipboardItem) {
      await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]);
    } else if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
    else {
      const temporary = document.createElement('textarea'); temporary.value = text;
      temporary.style.position = 'fixed'; temporary.style.opacity = '0'; document.body.append(temporary);
      temporary.select();
      const copied = document.execCommand('copy'); temporary.remove();
      if (!copied) throw new Error('Clipboard unavailable');
    }
    toast('Note copied. Paste it into your document.');
  } catch { toast('Clipboard access is unavailable in this browser context.'); }
}
function openGoogleDocs() {
  window.open('https://docs.google.com/document/u/0/create', '_blank', 'noopener,noreferrer');
  copyNote();
}
function exportAll() {
  const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), notes: state.notes, lists: state.lists, subjects: state.subjects }, null, 2)], { type: 'application/json' });
  const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = 'margin-notes-backup.json'; link.click(); URL.revokeObjectURL(link.href); toast('Notes backup downloaded.');
}
function startDrawing() {
  $('#drawingWrap').classList.remove('hidden');
  const canvas = $('#drawingCanvas'); drawContext = canvas.getContext('2d');
  drawContext.lineWidth = 3; drawContext.lineCap = 'round'; drawContext.lineJoin = 'round'; drawContext.strokeStyle = $('#penColor').value;
}
function canvasPoint(event, canvas) {
  const rect = canvas.getBoundingClientRect();
  return { x: (event.clientX - rect.left) * canvas.width / rect.width, y: (event.clientY - rect.top) * canvas.height / rect.height };
}

// Main interactions
$$('.nav-item').forEach(button => button.addEventListener('click', () => setView(button.dataset.view)));
$$('.filter-tab').forEach(button => button.addEventListener('click', () => {
  activeFilter = button.dataset.filter; $$('.filter-tab').forEach(tab => tab.classList.toggle('selected', tab === button)); renderNotes();
}));
ui.list.addEventListener('click', event => { const card = event.target.closest('[data-note-id]'); if (card) openNote(card.dataset.noteId); });
ui.list.addEventListener('keydown', event => { const card = event.target.closest('[data-note-id]'); if (card && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); openNote(card.dataset.noteId); } });
ui.subjectList.addEventListener('click', event => { const button = event.target.closest('[data-collection]'); if (button) setCollection('subject', button.dataset.name); });
ui.chapterList.addEventListener('click', event => { const button = event.target.closest('[data-collection]'); if (button) setCollection('chapter', button.dataset.name); });
ui.search.addEventListener('input', renderNotes);
$('#sortBtn').addEventListener('click', () => { sortOldest = !sortOldest; $('#sortBtn').innerHTML = `${sortOldest ? 'Oldest first' : 'Recently edited'} <span>⌄</span>`; renderNotes(); });
['newNoteBtn', 'mobileNewBtn', 'blankNewBtn', 'emptyNewBtn'].forEach(id => $(`#${id}`).addEventListener('click', createNote));
ui.title.addEventListener('input', saveCurrent); ui.subject.addEventListener('input', () => { saveCurrent(); renderCounts(); }); ui.chapter.addEventListener('input', () => { saveCurrent(); renderCounts(); });
ui.body.addEventListener('input', () => { updateWordCount(); saveCurrent(); });
ui.body.addEventListener('change', event => { if (event.target.matches('input[type="checkbox"]')) { event.target.closest('.task-line')?.classList.toggle('done', event.target.checked); saveCurrent(); } });
ui.body.addEventListener('click', event => { const img = event.target.closest('img.note-image'); if (img) { const link = document.createElement('a'); link.href = img.src; link.download = (img.dataset.imagePath || 'note-image.png').split('/').pop(); link.click(); } });
$('#pinBtn').addEventListener('click', () => { const note = currentNote(); if (!note) return; note.pinned = !note.pinned; $('#pinBtn').classList.toggle('pinned', note.pinned); $('#pinBtn').querySelector('span').textContent = note.pinned ? '✦' : '☆'; saveCurrent(); toast(note.pinned ? 'Marked important.' : 'Removed from important notes.'); });
$('#deleteBtn').addEventListener('click', () => { const note = currentNote(); if (!note) return; if (!confirm(`Delete “${note.title || 'Untitled note'}”? This can’t be undone.`)) return; state.notes = state.notes.filter(item => item.id !== note.id); selectedId = null; persist(); ui.editorView.classList.add('hidden'); ui.editorBlank.classList.remove('hidden'); renderNotes(); toast('Note deleted.'); });
$$('.editor-toolbar [data-command]').forEach(button => button.addEventListener('click', () => { ui.body.focus(); document.execCommand(button.dataset.command, false, button.dataset.value || null); saveCurrent(); }));
$('#checklistBtn').addEventListener('click', addTaskLine); $('#linkBtn').addEventListener('click', insertLink);
$('#imageBtn').addEventListener('click', () => $('#imageUpload').click());
$('#imageUpload').addEventListener('change', event => { insertImages([...event.target.files]); event.target.value = ''; });
$('#colorBtn').addEventListener('click', () => $('#colorMenu').classList.toggle('hidden'));
$('#colorMenu').addEventListener('click', event => { const button = event.target.closest('[data-color]'); if (!button) return; ui.paper.style.backgroundColor = button.dataset.color; $('.color-dot').style.backgroundColor = button.dataset.color; $('#colorMenu').classList.add('hidden'); saveCurrent(); });
document.addEventListener('click', event => { if (!event.target.closest('.color-wrap')) $('#colorMenu').classList.add('hidden'); });
$('#drawBtn').addEventListener('click', startDrawing); $('#closeDrawingBtn').addEventListener('click', () => $('#drawingWrap').classList.add('hidden'));
$('#clearDrawingBtn').addEventListener('click', () => { const canvas = $('#drawingCanvas'); drawContext.clearRect(0, 0, canvas.width, canvas.height); });
$('#penColor').addEventListener('input', event => { if (drawContext) drawContext.strokeStyle = event.target.value; });
$('#drawingCanvas').addEventListener('pointerdown', event => { const canvas = event.currentTarget; canvas.setPointerCapture(event.pointerId); drawing = true; lastDrawPoint = canvasPoint(event, canvas); drawContext.strokeStyle = $('#penColor').value; drawContext.beginPath(); drawContext.moveTo(lastDrawPoint.x, lastDrawPoint.y); });
$('#drawingCanvas').addEventListener('pointermove', event => { if (!drawing) return; const point = canvasPoint(event, event.currentTarget); drawContext.lineTo(point.x, point.y); drawContext.stroke(); lastDrawPoint = point; });
$('#drawingCanvas').addEventListener('pointerup', () => { drawing = false; }); $('#drawingCanvas').addEventListener('pointercancel', () => { drawing = false; });
$('#saveDrawingBtn').addEventListener('click', () => { const canvas = $('#drawingCanvas'); if (!canvas.toDataURL) return; insertImageData(canvas.toDataURL('image/png'), `sketch-${Date.now()}.png`); $('#drawingWrap').classList.add('hidden'); toast('Sketch added to this note.'); });
$('#copyNoteBtn').addEventListener('click', copyNote); $('#exportBtn').addEventListener('click', openGoogleDocs); $('#downloadImagesBtn').addEventListener('click', downloadImages); $('#exportAllBtn').addEventListener('click', exportAll);
$('#newListBtn').addEventListener('click', () => { $('#listNameInput').value = ''; $('#listDialog').showModal(); $('#listNameInput').focus(); });
$('#listForm').addEventListener('submit', event => { if (event.submitter?.value === 'cancel') return; event.preventDefault(); const name = $('#listNameInput').value.trim(); if (!name) return; if (!state.lists.includes(name)) state.lists.push(name); persist(); renderCounts(); $('#listDialog').close(); setCollection('chapter', name); toast(`“${name}” list created.`); });
$('#addSubjectBtn').addEventListener('click', () => { $('#subjectNameInput').value = ''; $('#subjectDialog').showModal(); $('#subjectNameInput').focus(); });
$('#subjectForm').addEventListener('submit', event => { if (event.submitter?.value === 'cancel') return; event.preventDefault(); const name = $('#subjectNameInput').value.trim(); if (!name) return; if (!state.subjects.includes(name)) state.subjects.push(name); persist(); renderCounts(); $('#subjectDialog').close(); setCollection('subject', name); toast(`“${name}” subject added.`); });
$('#helpBtn').addEventListener('click', () => $('#helpDialog').showModal());
$('#mobileBackBtn').addEventListener('click', () => $('#editorPanel').classList.remove('mobile-open'));
$('#mobileMenuBtn').addEventListener('click', () => { $('#sidebar').classList.add('mobile-open'); $('#sidebarScrim').classList.add('visible'); });
$('#sidebarScrim').addEventListener('click', () => { $('#sidebar').classList.remove('mobile-open'); $('#sidebarScrim').classList.remove('visible'); });
$('#searchInput').addEventListener('keydown', event => { if (event.key === 'Escape') { ui.search.value = ''; renderNotes(); ui.search.blur(); } });
document.addEventListener('keydown', event => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); ui.search.focus(); }
  if (!event.metaKey && !event.ctrlKey && !event.altKey && event.key.toLowerCase() === 'n' && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName) && !document.activeElement.isContentEditable && !$('#listDialog').open && !$('#subjectDialog').open) { event.preventDefault(); createNote(); }
});

renderCounts(); renderNotes();
