const icons = {
  layers: '<path d="M4 4h15v10l-5 5H4zM14 19v-5h5M7 22h8"/>',
  grid: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
  cloud: '<path d="M7 17H6a4 4 0 0 1-.2-8A6 6 0 0 1 17 8a4.5 4.5 0 0 1 1 9h-1m-8-2 2 2 4-4"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4 2.8c-.8.4-1 1-1 1.7M12 17h.01"/>',
  link: '<path d="m10 13 4-4m-6 6-1 1a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0m2 2 1-1a3.5 3.5 0 0 1 5 5l-4 4a3.5 3.5 0 0 1-5 0" transform="translate(1 0)"/>',
  section: '<rect x="3" y="4" width="18" height="16" rx="3" stroke-dasharray="3 2"/><path d="M8 9h8"/>',
  grow: '<path d="M14 4h6v6m0-6-7 7M10 20H4v-6m0 6 7-7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  grip: '<path d="M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01" stroke-width="3"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  square: '<rect x="5" y="5" width="14" height="14" rx="3"/>',
  search: '<circle cx="10.7" cy="10.7" r="5.6"/><path d="m15 15 4.5 4.5"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  delete: '<path d="M5 7h14M9 7V4h6v3m2 0-1 13H8L7 7m3 4v5m4-5v5"/>',
};
const icon = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[name] + '</svg>';
document.querySelectorAll('[data-icon]').forEach(element => {
  element.innerHTML = icon(element.dataset.icon);
});

const $ = id => document.getElementById(id);
const canvas = $('canvas');
const notesLayer = $('notes');
const wires = $('wires');
const storageKey = 'papertrail-board-1';
const colors = ['butter', 'sage', 'rose', 'sky', 'lilac'];
const labels = ['Yellow', 'Green', 'Pink', 'Blue', 'Purple'];
const sample = {
  notes: [
    {id:'a', x:53, y:63, color:'butter', title:'Start with the problem'},
    {id:'b', x:395, y:36, color:'sage', title:'Gather inspiration'},
    {id:'c', x:746, y:80, color:'rose', title:'Explore wild ideas'},
    {id:'d', x:112, y:322, color:'sky', title:'Talk to people'},
    {id:'e', x:451, y:294, color:'lilac', title:'Pick a starting point'},
    {id:'f', x:742, y:394, color:'sage', title:'Set up the idea board', done:true},
  ],
  links: [['a','b'],['a','d'],['b','c'],['b','e'],['d','e'],['e','f']],
};
let board;
try {
  board = JSON.parse(localStorage.getItem(storageKey)) ?? sample;
} catch {
  board = sample;
}

const tokenPattern = /^[A-Za-z0-9_-]{32,100}$/;
const fragmentToken = new URLSearchParams(location.hash.slice(1)).get('board');
function readLocal(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
const suppliedInvite = tokenPattern.test(fragmentToken ?? '');
let boardToken = suppliedInvite ? fragmentToken : readLocal('papertrail-home-board');
if (!tokenPattern.test(boardToken ?? '')) boardToken = null;
const cacheKey = token => 'papertrail-shared:' + token;
let checkpoint = null;
if (boardToken) {
  try {
    const cached = JSON.parse(readLocal(cacheKey(boardToken)));
    checkpoint = cached?.checkpoint ?? null;
    board = cached?.board ?? {notes: [], links: []};
  } catch {
    board = {notes: [], links: []};
  }
}
let revision = 0;
let syncing = false;
let syncTimer;
let syncNotice = 'Connecting…';
let sectionGestures = 0;
let noteResize = null;

board.sections ??= [];
board.width ??= 1600;
board.height ??= 1050;
const oldExamples = new Set([
  'What feels harder than it should? Write down the things worth fixing.',
  'Save references, examples, and anything that sparks an idea.',
  'Give the unlikely ideas some room. See what happens when you combine two of them.',
  'Ask how they handle the problem today and what they wish worked better.',
  'Choose one idea small enough to try this week.',
  'Make space for ideas and give each one a note.',
]);
for (const note of board.notes) {
  if (note.body && !(note.id.length === 1 && oldExamples.has(note.body))) {
    note.title = [note.title, note.body].filter(Boolean).join('\n\n');
  }
  note.width ??= 236;
  note.height ??= 169;
  delete note.body;
}
board.sections.forEach(section => { section.id ??= crypto.randomUUID(); });

let zoom = 1;
let manualZoom = false;
let defaultColor = colors[0];
let active = null;
let source = null;
let connecting = false;
let front = 1;
let drag = null;
let noteView = 'all';
let undoRemoval = null;
let spotlight = null;

function save() {
  sizeCanvas();
  storeBoard();
  scheduleSync();
  updateProgress();
  refreshView();
}

function updateProgress() {
  const done = board.notes.filter(note => note.done).length;
  $('progress-label').textContent = done + ' of ' + board.notes.length + ' notes completed';
  $('progress').style.width = (board.notes.length ? done / board.notes.length * 100 : 0) + '%';
  for (const section of board.sections) {
    const element = $('sections').querySelector('[data-id="' + CSS.escape(section.id) + '"]');
    if (!element) continue;
    const members = sectionNotes(section);
    const completed = members.filter(note => note.done).length;
    const checked = members.length ? completed === members.length : !!section.done;
    const mixed = completed > 0 && !checked;
    const button = element.querySelector('.section-check');
    const label = checked ? 'Reopen section' : 'Complete section';
    const status = mixed ? 'mixed' : String(checked);
    if (button.getAttribute('aria-checked') !== status) {
      button.innerHTML = icon(checked ? 'check' : mixed ? 'minus' : 'square');
      button.setAttribute('aria-checked', status);
    }
    button.setAttribute('aria-label', label + ': ' + (section.name || 'Untitled section'));
    button.title = label + (members.length ? ' (' + completed + '/' + members.length + ' notes done)' : '');
    element.classList.toggle('section-done', checked);
    element.querySelector('.section-count').textContent = members.length ? completed + '/' + members.length : '';
  }
}

function drawLinks() {
  wires.replaceChildren();
  for (const [from, to] of board.links) {
    const a = board.notes.find(note => note.id === from);
    const b = board.notes.find(note => note.id === to);
    if (!a || !b || !noteVisible(a) || !noteVisible(b)) continue;
    const x1 = a.x + a.width / 2;
    const y1 = a.y + a.height / 2;
    const x2 = b.x + b.width / 2;
    const y2 = b.y + b.height / 2;
    const horizontal = Math.abs(x2 - x1) >= Math.abs(y2 - y1);
    const midX = (x1 + x2) / 2;
    const midY = (y1 + y2) / 2;
    const bend = horizontal
      ? [midX, y1, midX, y2]
      : [x1, midY, x2, midY];
    const path = 'M ' + x1 + ' ' + y1 + ' C ' + bend.join(' ') + ' ' + x2 + ' ' + y2;
    const hit = document.createElementNS(wires.namespaceURI, 'path');
    hit.setAttribute('d', path);
    hit.setAttribute('class', 'wire-hit');
    hit.setAttribute('tabindex', '0');
    hit.setAttribute('role', 'button');
    hit.setAttribute('aria-label', 'Remove connection between ' + (a.title || 'untitled note') + ' and ' + (b.title || 'untitled note'));
    const remove = () => {
      if (connecting) return;
      board.links = board.links.filter(link => link[0] !== from || link[1] !== to);
      drawLinks();
      save();
    };
    hit.addEventListener('click', remove);
    hit.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        remove();
      }
    });
    const line = document.createElementNS(wires.namespaceURI, 'path');
    line.setAttribute('class', 'wire');
    line.setAttribute('d', path);
    wires.append(hit, line);
  }
}

function sizeCanvas() {
  const items = [
    ...board.notes,
    ...board.sections,
  ];
  const width = Math.max(board.width, ...items.map(item => item.x + item.width + 80));
  const height = Math.max(board.height, ...items.map(item => item.y + item.height + 80));
  $('extent').style.width = Math.ceil(width * zoom) + 'px';
  $('extent').style.height = Math.ceil(height * zoom) + 'px';
}

function updateZoom(value) {
  zoom = Math.max(.18, Math.min(1.6, value));
  $('world').style.transform = 'scale(' + zoom + ')';
  $('reset').textContent = Math.round(zoom * 100) + '%';
  sizeCanvas();
}

function fit() {
  manualZoom = false;
  updateZoom(Math.min(1, (canvas.clientWidth - 22) / 1000));
}

function setConnectionMode(enabled, from = null) {
  connecting = enabled;
  source = from;
  $('connect').setAttribute('aria-pressed', enabled);
  canvas.classList.toggle('connecting', enabled);
  const message = $('message');
  message.hidden = !enabled;
  message.textContent = from ? 'Choose another note to link it. Esc cancels.' : 'Choose the first note to connect. Esc cancels.';
  notesLayer.querySelectorAll('.note').forEach(element => {
    element.classList.toggle('selected', element.dataset.id === source);
  });
}

function selectForConnection(id) {
  if (source === id) return setConnectionMode(true);
  if (!source) return setConnectionMode(true, id);
  const existing = board.links.find(link => link.includes(source) && link.includes(id));
  if (!existing) board.links.push([source, id]);
  setConnectionMode(false);
  drawLinks();
  save();
}

function updatePalette() {
  const note = board.notes.find(item => item.id === active);
  $('palette').querySelectorAll('button').forEach(button => {
    button.setAttribute('aria-pressed', button.dataset.color === (note?.color ?? defaultColor));
    button.title = (note ? 'Change selected note to ' : 'New note color: ') + button.getAttribute('aria-label');
  });
}

function position(element, note) {
  element.style.left = note.x + 'px';
  element.style.top = note.y + 'px';
  element.style.width = note.width + 'px';
  element.style.height = note.height + 'px';
}

function setNoteCheck(element, done) {
  const check = element.querySelector('.check');
  element.classList.toggle('done', done);
  if (check.getAttribute('aria-pressed') === String(done)) return;
  check.innerHTML = icon(done ? 'check' : 'square');
  check.setAttribute('aria-label', done ? 'Mark incomplete' : 'Mark complete');
  check.setAttribute('aria-pressed', done);
}

function sectionNotes(section) {
  return board.notes.filter(note => {
    const x = note.x + note.width / 2;
    const y = note.y + note.height / 2;
    return x >= section.x && x < section.x + section.width &&
      y >= section.y && y < section.y + section.height;
  });
}

function noteVisible(note) {
  return noteView === 'all' || (noteView === 'done') === !!note.done;
}

function refreshView() {
  const notes = new Map(board.notes.map(note => [note.id, note]));
  for (const element of notesLayer.children) {
    const note = notes.get(element.dataset.id);
    if (note) element.hidden = !noteVisible(note);
  }
  if (noteView !== 'all') {
    if (active && !noteVisible(notes.get(active) ?? {})) {
      active = null;
      updatePalette();
    }
    if (source && !noteVisible(notes.get(source) ?? {})) setConnectionMode(false);
  }
  drawLinks();
  if ($('find-dialog').open) renderFind();
}

function setView(value) {
  noteView = value;
  $('note-view').value = value;
  refreshView();
}

function offerUndo(message, restore) {
  undoRemoval = restore;
  $('undo-toast').hidden = false;
  $('undo-message').textContent = message;
}

function dismissUndo() {
  undoRemoval = null;
  $('undo-toast').hidden = true;
}

function centerItem(item, selector) {
  sizeCanvas();
  const element = canvas.querySelector(selector + '[data-id="' + CSS.escape(item.id) + '"]');
  canvas.scrollTo({
    left: Math.max(0, (item.x + item.width / 2) * zoom - canvas.clientWidth / 2),
    top: Math.max(0, (item.y + item.height / 2) * zoom - canvas.clientHeight / 2),
  });
  spotlight?.classList.remove('spotlight');
  spotlight = element;
  element.classList.add('spotlight');
  element.querySelector('.note-title, .section-name').focus({preventScroll:true});
}

function renderFind() {
  const query = $('find-query').value.trim().toLowerCase();
  const matches = [
    ...board.notes.map(item => ({item, label:item.title || 'Untitled note', kind:item.done ? 'Completed note' : 'Note', selector:'.note'})),
    ...board.sections.map(item => ({item, label:item.name || 'Untitled section', kind:'Section', selector:'.board-section'})),
  ].filter(match => match.label.toLowerCase().includes(query));
  const list = $('find-results');
  list.replaceChildren();
  $('find-status').textContent = !matches.length ? 'No matches' : matches.length > 30
    ? 'Showing 30 of ' + matches.length + ' results' : matches.length + (matches.length === 1 ? ' result' : ' results');
  for (const {item, label, kind, selector} of matches.slice(0, 30)) {
    const entry = document.createElement('li');
    const button = document.createElement('button');
    const name = document.createElement('span');
    const type = document.createElement('small');
    name.textContent = label;
    type.textContent = kind;
    button.append(name, type);
    button.addEventListener('click', () => {
      $('find-dialog').close();
      if (selector === '.note' && !noteVisible(item)) setView('all');
      centerItem(item, selector);
    });
    entry.append(button);
    list.append(entry);
  }
}

function openFind() {
  if ($('find-dialog').open) return;
  $('find-dialog').showModal();
  renderFind();
  $('find-query').select();
}

function mountNote(note) {
  const element = document.createElement('article');
  element.className = 'note';
  element.dataset.id = note.id;
  element.dataset.color = note.color;
  element.innerHTML = '<div class="note-top"><button class="check"></button><span class="handle" title="Drag to move">' + icon('grip') + '</span><div class="note-actions"><button class="duplicate" aria-label="Duplicate note" title="Duplicate note">' + icon('copy') + '</button><button class="delete" aria-label="Delete note">' + icon('delete') + '</button></div></div>' +
    '<div class="note-title" contenteditable="plaintext-only" role="textbox" aria-multiline="true" aria-label="Note text" data-placeholder="Write an idea…"></div>' +
    '<button class="note-resize" aria-label="Resize note" title="Drag or use arrow keys to resize">' + icon('grow') + '</button>';
  position(element, note);
  const check = element.querySelector('.check');
  setNoteCheck(element, !!note.done);
  check.addEventListener('click', () => {
    note.done = !note.done;
    setNoteCheck(element, note.done);
    save();
  });
  element.querySelector('.duplicate').addEventListener('click', () => {
    const copy = {...note, id:crypto.randomUUID(), done:false, x:note.x+27, y:note.y+27};
    while (board.notes.some(item => Math.abs(item.x - copy.x) < 18 && Math.abs(item.y - copy.y) < 18)) {
      copy.x += 27;
      copy.y += 27;
    }
    board.notes.push(copy);
    mountNote(copy);
    if (!noteVisible(copy)) setView('all');
    save();
    centerItem(copy, '.note');
  });
  element.querySelector('.delete').addEventListener('click', () => {
    const links = board.links.filter(link => link.includes(note.id));
    offerUndo('Note deleted', () => {
      if (board.notes.some(item => item.id === note.id)) return;
      board.notes.push(note);
      const noteIds = new Set(board.notes.map(item => item.id));
      board.links.push(...links.filter(link => link.every(id => noteIds.has(id))));
      mountNote(note);
    });
    board.notes = board.notes.filter(item => item.id !== note.id);
    board.links = board.links.filter(link => !link.includes(note.id));
    if (active === note.id) active = null;
    element.remove();
    updatePalette();
    save();
  });
  const editor = element.querySelector('.note-title');
  editor.textContent = note.title;
  editor.addEventListener('input', () => {
    const text = editor.innerText;
    note.title = text.slice(0, 32000);
    if (text !== note.title) editor.textContent = note.title;
    save();
  });
  editor.addEventListener('blur', drawLinks);
  const resize = element.querySelector('.note-resize');
  function resizeTo(width, height) {
    note.width = Math.max(145, Math.min(1600, width));
    note.height = Math.max(95, Math.min(1200, height));
    position(element, note);
    drawLinks();
    sizeCanvas();
  }
  resize.addEventListener('pointerdown', event => {
    if (connecting || event.button !== 0) return;
    noteResize = {pointer: event.pointerId, x: event.clientX, y: event.clientY, width: note.width, height: note.height};
    resize.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  resize.addEventListener('pointermove', event => {
    if (noteResize?.pointer !== event.pointerId || !resize.hasPointerCapture(event.pointerId)) return;
    resizeTo(noteResize.width + (event.clientX - noteResize.x) / zoom,
      noteResize.height + (event.clientY - noteResize.y) / zoom);
  });
  resize.addEventListener('lostpointercapture', () => { noteResize = null; save(); });
  resize.addEventListener('keydown', event => {
    if (connecting) return;
    const delta = arrowOffsets[event.key];
    if (!delta) return;
    event.preventDefault();
    resizeTo(note.width + delta[0], note.height + delta[1]);
    save();
  });
  const select = () => {
    if (connecting) return;
    if (active !== note.id) element.style.zIndex = ++front;
    active = note.id;
    updatePalette();
  };
  element.addEventListener('focusin', select);
  element.addEventListener('pointerdown', select);
  element.addEventListener('click', event => {
    if (!connecting) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    selectForConnection(note.id);
  }, true);
  const handle = element.querySelector('.note-top');
  handle.addEventListener('pointerdown', event => {
    if (connecting || event.button !== 0 || event.target.closest('button')) return;
    handle.setPointerCapture(event.pointerId);
    drag = {note, element, x: event.clientX, y: event.clientY, startX: note.x, startY: note.y};
    event.preventDefault();
  });
  handle.addEventListener('pointermove', event => {
    if (drag?.element !== element) return;
    note.x = Math.max(0, drag.startX + (event.clientX - drag.x) / zoom);
    note.y = Math.max(0, drag.startY + (event.clientY - drag.y) / zoom);
    position(element, note);
    sizeCanvas();
    drawLinks();
  });
  handle.addEventListener('lostpointercapture', () => {
    if (drag?.element !== element) return;
    drag = null;
    save();
  });
  notesLayer.append(element);
  return element;
}

const arrowOffsets = {ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20]};

function mountSection(section) {
  const element = document.createElement('section');
  element.className = 'board-section';
  element.dataset.id = section.id;
  element.innerHTML = '<div class="section-header"><span aria-hidden="true">' + icon('grip') + '</span>' +
    '<button class="section-check" role="checkbox"></button>' +
    '<input class="section-name" aria-label="Section name" placeholder="Section name" maxlength="100">' +
    '<span class="section-count" aria-hidden="true"></span><button class="section-delete" aria-label="Remove section" title="Remove section">' + icon('delete') + '</button></div>' +
    '<button class="section-resize" aria-label="Resize section" title="Drag or use arrow keys to resize">' + icon('grow') + '</button>';
  const input = element.querySelector('input');
  const handle = element.querySelector('.section-header');
  const resize = element.querySelector('.section-resize');
  const refresh = () => position(element, section);
  element.querySelector('.section-check').addEventListener('click', event => {
    if (connecting) return;
    const done = event.currentTarget.getAttribute('aria-checked') !== 'true';
    const members = sectionNotes(section);
    section.done = done;
    for (const note of members) {
      note.done = done;
      setNoteCheck(notesLayer.querySelector('[data-id="' + CSS.escape(note.id) + '"]'), done);
    }
    save();
  });
  input.value = section.name;
  input.addEventListener('input', () => {
    section.name = input.value;
    save();
  });
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter') input.blur();
  });
  element.querySelector('.section-delete').addEventListener('click', () => {
    offerUndo('Section removed', () => {
      if (board.sections.some(item => item.id === section.id)) return;
      board.sections.push(section);
      mountSection(section);
    });
    board.sections = board.sections.filter(item => item !== section);
    element.remove();
    save();
  });

  function resizeTo(width, height) {
    section.width = Math.max(285, width);
    section.height = Math.max(235, height);
    refresh();
    sizeCanvas();
  }

  resize.addEventListener('keydown', event => {
    const delta = arrowOffsets[event.key];
    if (!delta) return;
    event.preventDefault();
    resizeTo(section.width + delta[0], section.height + delta[1]);
    save();
  });

  for (const control of [handle, resize]) {
    let gesture;
    control.addEventListener('pointerdown', event => {
      if (connecting || event.button !== 0 || (control === handle && event.target.closest('input,button'))) return;
      const members = control === handle ? sectionNotes(section).map(note => ({
        note, x: note.x, y: note.y,
        element: notesLayer.querySelector('[data-id="' + note.id + '"]'),
      })) : [];
      gesture = {
        pointer: event.pointerId, clientX: event.clientX, clientY: event.clientY,
        x: section.x, y: section.y, width: section.width, height: section.height, members,
      };
      sectionGestures++;
      control.setPointerCapture(event.pointerId);
      event.preventDefault();
    });
    control.addEventListener('pointermove', event => {
      if (gesture?.pointer !== event.pointerId) return;
      const dx = (event.clientX - gesture.clientX) / zoom;
      const dy = (event.clientY - gesture.clientY) / zoom;
      if (control === resize) {
        resizeTo(gesture.width + dx, gesture.height + dy);
        return;
      }
      const moveX = Math.max(dx, -Math.min(gesture.x, ...gesture.members.map(member => member.x)));
      const moveY = Math.max(dy, -Math.min(gesture.y, ...gesture.members.map(member => member.y)));
      section.x = gesture.x + moveX;
      section.y = gesture.y + moveY;
      for (const member of gesture.members) {
        member.note.x = member.x + moveX;
        member.note.y = member.y + moveY;
        position(member.element, member.note);
      }
      refresh();
      sizeCanvas();
      drawLinks();
    });
    control.addEventListener('lostpointercapture', () => {
      if (gesture) sectionGestures--;
      gesture = null;
      save();
    });
  }

  refresh();
  $('sections').append(element);
  return input;
}

board.sections.forEach(mountSection);
board.notes.forEach(mountNote);
for (const [index, color] of colors.entries()) {
  const button = document.createElement('button');
  button.className = 'swatch';
  button.dataset.color = color;
  button.setAttribute('aria-label', labels[index]);
  button.addEventListener('click', () => {
    const note = board.notes.find(item => item.id === active);
    defaultColor = color;
    if (note) {
      note.color = color;
      notesLayer.querySelector('[data-id="' + note.id + '"]').dataset.color = color;
      save();
    }
    updatePalette();
  });
  $('palette').append(button);
}
$('add').addEventListener('click', () => {
  setConnectionMode(false);
  if (noteView === 'done') setView('all');
  const x = (canvas.scrollLeft + 22) / zoom;
  const y = (canvas.scrollTop + 37) / zoom;
  const note = {id: crypto.randomUUID(), x, y, color: defaultColor, title: '', width: 236, height: 169};
  while (board.notes.some(item => Math.abs(item.x - note.x) < 30 && Math.abs(item.y - note.y) < 30)) {
    note.x += 32;
    note.y += 32;
  }
  board.notes.push(note);
  mountNote(note).querySelector('.note-title').focus();
  save();
});
$('add-section').addEventListener('click', () => {
  setConnectionMode(false);
  const section = {
    id: crypto.randomUUID(),
    name: '',
    x: Math.round((canvas.scrollLeft + 20) / zoom),
    y: Math.round((canvas.scrollTop + 24) / zoom),
    width: 330,
    height: 260,
  };
  const occupied = [...board.sections, ...board.notes];
  const originX = section.x;
  const availableRight = (canvas.scrollLeft + canvas.clientWidth - 16) / zoom;
  const padding = 20;
  const collides = item => section.x < item.x + item.width + padding &&
    section.x + section.width + padding > item.x &&
    section.y < item.y + item.height + padding &&
    section.y + section.height + padding > item.y;
  let blockers = occupied.filter(collides);
  while (blockers.length) {
    const nextX = Math.ceil(Math.max(...blockers.map(item => item.x + item.width + padding)));
    if (nextX + section.width <= availableRight) {
      section.x = nextX;
    } else if (section.x !== originX) {
      section.x = originX;
      section.y += 60;
    } else {
      section.y = Math.ceil(Math.min(...blockers.map(item => item.y + item.height + padding)));
    }
    blockers = occupied.filter(collides);
  }
  board.sections.push(section);
  const input = mountSection(section);
  save();
  input.scrollIntoView({block: 'nearest', inline: 'nearest'});
  input.focus({preventScroll: true});
});
$('fit-board').addEventListener('click', () => {
  const items = [...board.notes, ...board.sections];
  if (!items.length) return fit();
  const left = Math.min(...items.map(item => item.x));
  const top = Math.min(...items.map(item => item.y));
  const right = Math.max(...items.map(item => item.x + item.width));
  const bottom = Math.max(...items.map(item => item.y + item.height));
  manualZoom = true;
  updateZoom(Math.min(1, (canvas.clientWidth - 38) / (right - left), (canvas.clientHeight - 76) / (bottom - top)));
  canvas.scrollTo({left: Math.max(0, left * zoom - 15), top: Math.max(0, top * zoom - 15)});
});
$('export').addEventListener('click', () => {
  const file = new Blob([JSON.stringify(board, null, 2)], {type: 'application/json'});
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'papertrail-board.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
$('grow').addEventListener('click', () => {
  board.width = Math.max(board.width, canvas.scrollWidth / zoom) + 500;
  board.height = Math.max(board.height, canvas.scrollHeight / zoom) + 350;
  save();
  const message = $('message');
  if (connecting) return;
  message.hidden = false;
  message.textContent = 'Board expanded. Scroll right or down for more room.';
  window.clearTimeout(expansionNotice);
  expansionNotice = window.setTimeout(() => {
    if (!connecting) message.hidden = true;
  }, 3600);
});
let expansionNotice;
$('connect').addEventListener('click', () => setConnectionMode(!connecting));
canvas.addEventListener('pointerdown', event => {
  if (spotlight && !spotlight.contains(event.target)) {
    spotlight.classList.remove('spotlight');
    spotlight = null;
  }
  if (event.target !== canvas && event.target !== $('extent')) return;
  active = null;
  updatePalette();
});
$('search-board').addEventListener('click', openFind);
$('find-query').addEventListener('input', renderFind);
$('find-query').addEventListener('keydown', event => {
  if (event.key !== 'Enter') return;
  event.preventDefault();
  $('find-results').querySelector('button')?.click();
});
$('note-view').addEventListener('change', event => setView(event.target.value));
$('dismiss-undo').addEventListener('click', dismissUndo);
$('undo-delete').addEventListener('click', () => {
  undoRemoval?.();
  dismissUndo();
  save();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && connecting) setConnectionMode(false);
  if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey &&
      !event.target.closest('input,textarea,select,[contenteditable],dialog')) {
    event.preventDefault();
    openFind();
  }
});
$('reset').addEventListener('click', fit);
$('minus').addEventListener('click', () => { manualZoom = true; updateZoom(zoom - .1); });
$('plus').addEventListener('click', () => { manualZoom = true; updateZoom(zoom + .1); });
new ResizeObserver(() => { if (!manualZoom) fit(); }).observe(canvas);
drawLinks();
updatePalette();
updateProgress();
fit();

function storeBoard() {
  try {
    if (boardToken) {
      localStorage.setItem(cacheKey(boardToken), JSON.stringify({board, checkpoint}));
    } else {
      localStorage.setItem(storageKey, JSON.stringify(board));
    }
  } catch {
    if (!boardToken) setSyncNotice('Browser storage unavailable');
  }
}

function setSyncNotice(text) {
  const unavailable = text === 'Board unavailable';
  $('restore-board').hidden = !unavailable || !checkpoint;
  $('invite-failure').hidden = !unavailable;
  $('invite-failure').textContent = checkpoint
    ? 'This link no longer exists on the server. You can recover the copy saved in this browser.'
    : 'This board link is unavailable. Ask the person who shared it to copy a fresh link.';
  for (const id of ['add', 'add-section', 'connect']) $(id).disabled = unavailable && !checkpoint;
  if ($('share-dialog').open) showInvite(text);
  if (syncNotice === text) return;
  syncNotice = text;
  document.querySelector('.saved span').textContent = text;
}

function itemsDelta(before, after) {
  const previous = new Map(before.map(item => [item.id, item]));
  const added = [];
  const updated = [];
  for (const item of after) {
    const original = previous.get(item.id);
    if (original) {
      const fields = Object.keys(item).filter(key => item[key] !== original[key]);
      if (fields.length) updated.push(Object.assign({id: item.id}, Object.fromEntries(fields.map(key => [key, item[key]]))));
    } else {
      added.push(item);
    }
    previous.delete(item.id);
  }
  return {add: added, update: updated, remove: [...previous.keys()]};
}

function boardDelta(before, after) {
  const changes = {};
  for (const key of ['notes', 'sections']) {
    const delta = itemsDelta(before[key], after[key]);
    if (delta.add.length || delta.update.length || delta.remove.length) changes[key] = delta;
  }
  const keyFor = link => JSON.stringify([...link].sort());
  const previousLinks = new Set(before.links.map(keyFor));
  const nextLinks = new Set(after.links.map(keyFor));
  const added = after.links.filter(link => !previousLinks.has(keyFor(link)));
  const removed = before.links.filter(link => !nextLinks.has(keyFor(link)));
  if (added.length) changes.addLinks = added;
  if (removed.length) changes.removeLinks = removed;
  for (const key of ['width', 'height']) {
    if (before[key] !== after[key]) changes[key] = after[key];
  }
  return changes;
}

function reapply(boardState, changes) {
  for (const key of ['notes', 'sections']) {
    const delta = changes[key];
    if (!delta) continue;
    const items = new Map(boardState[key].map(item => [item.id, item]));
    delta.remove.forEach(id => items.delete(id));
    delta.add.forEach(item => { if (!items.has(item.id)) items.set(item.id, item); });
    delta.update.forEach(item => { if (items.has(item.id)) Object.assign(items.get(item.id), item); });
    boardState[key] = [...items.values()];
  }
  const keyFor = link => JSON.stringify([...link].sort());
  const links = new Map([...boardState.links, ...(changes.addLinks ?? [])].map(link => [keyFor(link), link]));
  for (const link of changes.removeLinks ?? []) links.delete(keyFor(link));
  const noteIds = new Set(boardState.notes.map(note => note.id));
  boardState.links = [...links.values()].filter(link => link.every(id => noteIds.has(id)));
  for (const key of ['width', 'height']) boardState[key] = Math.max(boardState[key], changes[key] ?? 0);
  return boardState;
}

function applyBoard(next) {
  for (const [key, layer, mount] of [
    ['notes', notesLayer, mountNote],
    ['sections', $('sections'), mountSection],
  ]) {
    const current = new Map(board[key].map(item => [item.id, item]));
    board[key] = next[key].map(item => {
      const existing = current.get(item.id);
      current.delete(item.id);
      if (!existing) {
        mount(item);
        return item;
      }
      const element = layer.querySelector('[data-id="' + CSS.escape(item.id) + '"]');
      Object.assign(existing, item);
      position(element, existing);
      if (key === 'sections') {
        const input = element.querySelector('.section-name');
        if (input.value !== existing.name) input.value = existing.name;
      } else {
        element.dataset.color = existing.color;
        const editor = element.querySelector('.note-title');
        if (editor.innerText !== existing.title) editor.textContent = existing.title;
        setNoteCheck(element, !!existing.done);
      }
      return existing;
    });
    for (const id of current.keys()) {
      layer.querySelector('[data-id="' + CSS.escape(id) + '"]').remove();
      if (active === id) active = null;
      if (source === id) setConnectionMode(false);
    }
  }
  board.links = next.links;
  board.width = next.width;
  board.height = next.height;
  sizeCanvas();
  updatePalette();
  updateProgress();
  refreshView();
}

async function requestJSON(url, payload) {
  const response = await fetch(url, payload === undefined ? {} : {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(payload),
  });
  if (response.status === 204) return null;
  if (!response.ok) throw Object.assign(new Error('Request failed'), {status: response.status});
  return response.json();
}

function scheduleSync(delay = 220) {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(sync, delay);
}

async function sync() {
  if (syncing || drag || noteResize || sectionGestures) return;
  syncing = true;
  try {
    const sent = structuredClone(board);
    if (!boardToken) {
      setSyncNotice('Saving…');
      const result = await requestJSON('/api/boards', sent);
      boardToken = result.token;
      try { localStorage.setItem('papertrail-home-board', boardToken); } catch {}
      checkpoint = result.board;
      revision = result.revision;
    } else {
      const changes = checkpoint ? boardDelta(checkpoint, sent) : {};
      const dirty = Object.keys(changes).length > 0;
      if (dirty) setSyncNotice('Saving…');
      const url = '/api/boards/' + boardToken;
      const result = dirty ? await requestJSON(url, changes) : await requestJSON(url + '?since=' + revision);
      if (drag || noteResize || sectionGestures) return;
      if (result) {
        checkpoint = result.board;
        revision = result.revision;
        const pending = boardDelta(sent, board);
        applyBoard(reapply(structuredClone(checkpoint), pending));
      }
    }
    storeBoard();
    setSyncNotice('Saved to board');
    if ($('share-dialog').open) showInvite();
    if (checkpoint && Object.keys(boardDelta(checkpoint, board)).length) scheduleSync();
  } catch (error) {
    setSyncNotice(error.status === 404 ? 'Board unavailable' : error.status === 400 ? 'Change saved locally only' : 'Offline · saved here');
    if ($('share-dialog').open && !boardToken) $('share-status').textContent = 'The link will be ready when the board connects.';
  } finally {
    syncing = false;
  }
}

function showInvite(status = syncNotice) {
  const unavailable = status === 'Board unavailable';
  $('copy-link').disabled = unavailable || !boardToken;
  if (unavailable || !boardToken) {
    $('invite-url').value = '';
    return;
  }
  const teamUrl = readLocal('papertrail-team-copy:' + boardToken);
  const url = new URL('/', teamUrl || location.origin);
  url.hash = 'board=' + boardToken;
  $('team-copy').hidden = !account.teamOrigin || !!teamUrl;
  $('open-team').hidden = !teamUrl;
  if (teamUrl) {
    $('open-team').href = url.href;
    $('share-access').textContent = 'This is your team link. Open the team board to edit the shared version.';
  }
  $('invite-url').value = url.href;
  if ($('share-status').textContent.startsWith('Creating') || $('share-status').textContent.startsWith('The link')) {
    $('share-status').textContent = '';
  }
}

let account = {};
async function initializeSync() {
  document.querySelector('.saved span').textContent = syncNotice;
  try {
    account = await requestJSON('/api/session');
    if (!suppliedInvite && tokenPattern.test(account.board ?? '') && boardToken !== account.board) {
      location.replace('/#board=' + account.board);
      location.reload();
      return;
    }
    if (account.name) $('account').textContent = 'Account';
    if (new URLSearchParams(location.search).get('auth') === 'failed') {
      history.replaceState(null, '', '/' + location.hash);
      $('account-status').textContent = 'Google sign-in did not finish. You can try again from the account menu.';
      $('account-dialog').showModal();
    }
  } catch {}
  await sync();
  setInterval(sync, 1050);
}

$('restore-board').addEventListener('click', async () => {
  if (!checkpoint || syncing) return;
  const button = $('restore-board');
  button.disabled = true;
  syncing = true;
  try {
    const result = await requestJSON('/api/boards', board);
    boardToken = result.token;
    checkpoint = result.board;
    revision = result.revision;
    try { localStorage.setItem('papertrail-home-board', boardToken); } catch {}
    history.replaceState(null, '', '/#board=' + boardToken);
    storeBoard();
    setSyncNotice('Saved to board');
    $('share-status').textContent = 'Recovered. Copy the new link to invite people.';
  } catch {
    $('share-status').textContent = 'Recovery failed. Try again when the server is reachable.';
  } finally {
    button.disabled = false;
    syncing = false;
  }
});

$('share').addEventListener('click', () => {
  $('share-access').textContent = location.hostname.endsWith('--preview.chatgpt.site')
    ? account.teamOrigin
      ? 'Move this board to the team site to create an invite link teammates can open.'
      : 'This preview only opens for its owner. Teammates need a shared deployment link.'
    : 'Anyone who can open this link can edit this board.';
  $('share-dialog').showModal();
  $('share-status').textContent = boardToken ? '' : 'Creating your board link…';
  $('copy-link').disabled = !boardToken;
  showInvite();
  if (!boardToken) sync();
});
$('team-copy').addEventListener('click', async () => {
  const button = $('team-copy');
  button.disabled = true;
  try {
    await sync();
    if (!boardToken || !checkpoint || Object.keys(boardDelta(checkpoint, board)).length) {
      $('share-status').textContent = 'Wait for “Saved to board” and try again.';
      return;
    }
    const result = await requestJSON('/api/team-copy', {token: boardToken});
    localStorage.setItem('papertrail-team-copy:' + boardToken, result.url);
    showInvite();
    $('share-status').textContent = 'Team board ready. Open it to continue editing, or copy its invite link.';
  } catch {
    $('share-status').textContent = 'The team site could not copy this board. Your original is still saved here.';
  } finally {
    button.disabled = false;
  }
});
$('copy-link').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('invite-url').value);
    $('share-status').textContent = 'Link copied.';
  } catch {
    $('invite-url').select();
    $('share-status').textContent = 'Copy the selected link to share it.';
  }
});
$('account').addEventListener('click', async () => {
  try { account = await requestJSON('/api/session'); } catch {}
  $('signout').hidden = !account.name;
  if (account.google && !account.name && !boardToken) await sync();
  $('google-link').hidden = !!account.name || !account.google || !boardToken;
  $('google-link').href = '/auth/google' + (boardToken ? '?board=' + boardToken + (suppliedInvite ? '&prefer=1' : '') : '');
  $('account-status').textContent = account.name ? 'Signed in as ' + account.name
    : !account.google ? 'Google sign-in is unavailable until this workspace has a Google OAuth client.'
    : boardToken ? 'Sign in to open your saved board on another device.'
    : 'Connect to the board before signing in.';
  $('account-dialog').showModal();
});
window.addEventListener('hashchange', () => location.reload());
initializeSync();
