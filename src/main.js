// ChessMed Puzzles - offline chess puzzles with a rating. No account, no ads.
import { Chessground } from 'chessground';
import { Chess } from 'chess.js';
import { App } from '@capacitor/app';
import 'chessground/assets/chessground.base.css';
import 'chessground/assets/chessground.cburnett.css';
import './style.css';

// ------------------------------------------------------------------ texts
const DESCRIPTIONS = {
  'mixed': 'Puzzles from every category',
  'mate-in-1': 'Deliver checkmate in one move',
  'mate-in-2': 'Force checkmate in two moves',
  'mate-in-3': 'Force checkmate in three moves',
  'mate-in-4': 'Force checkmate in four moves',
  'mate-in-5': 'Long mating combinations, five moves or more',
  'fork': 'One piece attacks two targets at once',
  'pin': 'A piece can’t move without exposing a bigger one behind it',
  'skewer': 'Attack a valuable piece to win the one behind it',
  'discovered-attack': 'Move one piece to unleash another’s attack',
  'double-check': 'Check the king with two pieces at once',
  'hanging-piece': 'Win a piece that isn’t properly defended',
  'trapped-piece': 'Win a piece that has no safe square',
  'sacrifice': 'Give up material to gain more later',
  'capture-the-defender': 'Remove the piece that guards another',
  'exposed-king': 'Attack a king with few defenders',
  'kingside-attack': 'Attack a king that castled short',
  'queenside-attack': 'Attack a king that castled long',
  'attacking-f2-f7': 'Strike at the weak f2 or f7 pawn',
  'advanced-pawn': 'Use a pawn that is close to promoting',
  'attraction': 'Lure an enemy piece onto a bad square',
  'deflection': 'Pull a defender away from its job',
  'clearance': 'Clear a square, file or diagonal for another piece',
  'interference': 'Block the line between two enemy pieces',
  'intermezzo': 'Play a surprise in-between move first',
  'discovered-check': 'Move a piece to reveal a check',
  'x-ray-attack': 'Attack or defend through an enemy piece',
  'quiet-move': 'A calm move that sets up an unstoppable threat',
  'defensive-move': 'Find the precise move that saves you',
  'zugzwang': 'Every move your opponent makes hurts them',
  'collinear-move': 'Slide a piece along a line past an enemy piece',
  'back-rank-mate': 'Mate a king trapped on its back rank',
  'smothered-mate': 'A knight mates a king boxed in by its own pieces',
  'anastasia-mate': 'Knight and rook trap the king on the edge',
  'arabian-mate': 'Knight and rook mate in the corner',
  'boden-mate': 'Two bishops mate on crossing diagonals',
  'hook-mate': 'Rook, knight and pawn work together to mate',
  'corner-mate': 'Mate a king stuck in the corner',
  'double-bishop-mate': 'Two bishops side by side deliver mate',
  'dovetail-mate': 'The queen mates a king blocked by its own pieces',
  'epaulette-mate': 'A king blocked on both sides by its own pieces',
  'opera-mate': 'A rook mates on the back rank, helped by a bishop',
  'morphy-mate': 'A bishop mates in the corner with a rook’s help',
  'pillsbury-mate': 'Rook and bishop team up for mate',
  'swallows-tail-mate': 'The queen mates a king blocked from behind',
  'triangle-mate': 'Queen and rook form a triangle around the king',
  'kill-box-mate': 'Rook and queen box in the king',
  'balestra-mate': 'A bishop mates while the queen covers the escape',
  'blind-swine-mate': 'Two rooks on the seventh rank deliver mate',
  'vukovic-mate': 'Rook and knight mate on the edge of the board',
  'opening': 'Tactics from the first phase of the game',
  'middlegame': 'Tactics from the middle of the game',
  'endgame': 'Tactics from the last phase of the game',
  'pawn-endgame': 'Only kings and pawns are left',
  'rook-endgame': 'Only rooks and pawns are left',
  'knight-endgame': 'Only knights and pawns are left',
  'bishop-endgame': 'Only bishops and pawns are left',
  'queen-endgame': 'Only queens and pawns are left',
  'queen-and-rook': 'Only queens, rooks and pawns are left',
  'promotion': 'Promote a pawn to win',
  'underpromotion': 'Promote to a knight, bishop or rook',
  'castling': 'Castling is the key move',
  'en-passant': 'Capture en passant to win',
};
const LEVEL_NAMES = ['Beginner', 'Easy', 'Medium', 'Hard', 'Expert'];
const DEFAULT_LEVELS = [
  { name: 'Level 1', min: 0, max: 999 },
  { name: 'Level 2', min: 1000, max: 1399 },
  { name: 'Level 3', min: 1400, max: 1799 },
  { name: 'Level 4', min: 1800, max: 2199 },
  { name: 'Level 5', min: 2200, max: 99999 },
];

// ---------------------------------------------------------------- storage
const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); }
    catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
  },
};

const START_RATING = 1200;
let rating = store.get('rating', START_RATING);
let played = store.get('played', 0);
let history = store.get('history', {});           // date -> rating at start of that day
let soundOn = store.get('sound', true);
let playerName = store.get('name', null);   // null = never asked, '' = skipped
let darkTheme = store.get('dark', false);
let daily = store.get('daily', {});              // date -> { s: finished, c: first-try correct }
let ratingDays = store.get('ratingDays', {});    // date -> rating at end of that day
let shownRating = store.get('shownRating', 0);   // last rating shown on Home (for the count-up)
const seenList = store.get('seen', []);
const seen = new Set(seenList);
const MAX_SEEN = 30000;

function today(offsetDays = 0) {
  const d = new Date(Date.now() - offsetDays * 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function markSeen(id) {
  if (seen.has(id)) return;
  seen.add(id);
  seenList.push(id);
  if (seenList.length > MAX_SEEN) seen.delete(seenList.shift());
  store.set('seen', seenList);
}

function applyResult(puzzleRating, win) {
  const t = today();
  if (history[t] === undefined) history[t] = rating;
  const cutoff = today(14);
  for (const k of Object.keys(history)) if (k < cutoff) delete history[k];

  const k = played < 20 ? 40 : 24;
  const expected = 1 / (1 + Math.pow(10, (puzzleRating - rating) / 400));
  let delta = Math.round(k * ((win ? 1 : 0) - expected));
  if (win && delta < 1) delta = 1;
  if (!win && delta > -1) delta = -1;
  rating = Math.max(100, rating + delta);
  played += 1;
  ratingDays[t] = rating;
  const old = today(30);
  for (const d of Object.keys(ratingDays)) if (d < old) delete ratingDays[d];
  store.set('ratingDays', ratingDays);
  store.set('rating', rating);
  store.set('played', played);
  store.set('history', history);
  return delta;
}

function recordDay(win) {
  const t = today();
  const d = daily[t] || { s: 0, c: 0 };
  d.s += 1;
  if (win) d.c += 1;
  daily[t] = d;
  const old = today(60);
  for (const k of Object.keys(daily)) if (k < old) delete daily[k];
  store.set('daily', daily);
}

function streak() {
  let i = daily[today()] ? 0 : 1;   // today not played yet: streak can still continue from yesterday
  let n = 0;
  while (daily[today(i)] && daily[today(i)].s > 0) { n += 1; i += 1; }
  return n;
}

function weekChange() {
  const weekAgo = today(7);
  const days = Object.keys(history).filter((d) => d > weekAgo).sort();
  return days.length ? rating - history[days[0]] : 0;
}

// ------------------------------------------------------------------ sound
let audio;
function tone(freq, dur, type = 'sine', vol = 0.12, delay = 0) {
  if (!soundOn) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const t0 = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(audio.destination);
    osc.start(t0);
    osc.stop(t0 + dur);
  } catch { /* no audio */ }
}
const sounds = {
  move: () => tone(520, 0.07, 'triangle'),
  capture: () => tone(320, 0.1, 'triangle', 0.16),
  wrong: () => tone(170, 0.25, 'sawtooth', 0.06),
  solved: () => { tone(660, 0.12, 'sine', 0.12); tone(880, 0.18, 'sine', 0.12, 0.11); },
};

// ------------------------------------------------------------------ theme
function applyTheme() {
  document.documentElement.dataset.theme = darkTheme ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', darkTheme ? '#121412' : '#F7F7F5');
}
applyTheme();

function greeting() {
  const h = new Date().getHours();
  const part = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  return playerName ? `${part}, ${playerName}` : part;
}

// ------------------------------------------------------------- navigation
const $ = (id) => document.getElementById(id);
const stack = ['home'];

function show(name) {
  for (const s of document.querySelectorAll('.screen')) s.classList.add('hidden');
  $(name).classList.remove('hidden');
  if (name === 'home') renderHome();
  if (name === 'puzzle') requestAnimationFrame(() => cg && cg.redrawAll());
}
function go(name) { stack.push(name); show(name); }
function back() {
  if (stack.length > 1) { stack.pop(); show(stack[stack.length - 1]); return true; }
  return false;
}
for (const b of document.querySelectorAll('.back')) b.addEventListener('click', back);
App.addListener('backButton', () => { if (!back()) App.exitApp(); }).catch(() => {});

// ------------------------------------------------------------ puzzle data
let index = null;
const cache = {};

async function loadJSON(file) {
  if (cache[file]) return cache[file];
  const res = await fetch(`puzzles/${file}`);
  if (!res.ok) throw new Error(`Missing puzzles/${file}`);
  cache[file] = await res.json();
  return cache[file];
}
function levels() { return (index && index.levels) || DEFAULT_LEVELS; }
function slugOf(file) { return file.replace(/\.json$/, ''); }
function rangeText(l) {
  if (l.min <= 0) return `Under ${l.max + 1}`;
  if (l.max >= 9000) return `${l.min}+`;
  return `${l.min}–${l.max}`;
}

// ------------------------------------------------------------------- home
let countAnim = 0;
function countUp(el, from, to) {
  cancelAnimationFrame(countAnim);
  if (from === to || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = to; return; }
  const t0 = performance.now();
  const dur = 700;
  const stepFn = (now) => {
    const p = Math.min(1, (now - t0) / dur);
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = Math.round(from + (to - from) * eased);
    if (p < 1) countAnim = requestAnimationFrame(stepFn);
    else { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
  };
  countAnim = requestAnimationFrame(stepFn);
}

function renderSpark() {
  const pts = [];
  let last = null;
  for (let i = 13; i >= 0; i--) {
    const d = today(i);
    if (ratingDays[d] !== undefined) last = ratingDays[d];
    else if (last === null && history[d] !== undefined) last = history[d];
    if (last !== null) pts.push(last);
  }
  if (!pts.length || pts[pts.length - 1] !== rating) pts.push(rating);
  if (pts.length === 1) pts.unshift(pts[0]);
  const W = 300, H = 56, pad = 6;
  const min = Math.min(...pts), max = Math.max(...pts);
  const span = max - min;
  const range = Math.max(span, 20);
  const lo = span < 20 ? min - (20 - span) / 2 : min;   // small changes: keep the line near the middle
  const xy = pts.map((v, i) => [(i / (pts.length - 1)) * W, H - pad - ((v - lo) / range) * (H - pad * 2)]);
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  $('spark-line').setAttribute('d', line);
  $('spark-fill').setAttribute('d', `${line} L${W} ${H} L0 ${H} Z`);
}

const QUICK = ['mate-in-1.json', 'mate-in-2.json', 'fork.json', 'pin.json', 'skewer.json', 'hanging-piece.json', 'back-rank-mate.json', 'endgame.json'];
function renderQuick() {
  const box = $('quick-list');
  box.innerHTML = '';
  if (!index) { box.parentElement.classList.add('hidden'); return; }
  const all = index.groups.flatMap((g) => g.categories);
  for (const file of QUICK) {
    const cat = all.find((c) => c.file === file);
    if (!cat) continue;
    const b = document.createElement('button');
    b.className = 'chip';
    b.textContent = cat.name;
    b.addEventListener('click', () => startMode({ file: cat.file, name: cat.name, level: 'my' }));
    box.appendChild(b);
  }
  box.parentElement.classList.toggle('hidden', !box.children.length);
}

function renderHome() {
  $('home-greeting').textContent = greeting();
  countUp($('home-rating'), shownRating, rating);
  shownRating = rating;
  store.set('shownRating', shownRating);
  renderSpark();
  const st = streak();
  $('st-streak').textContent = st;
  $('st-streak').closest('.stat').classList.toggle('dim', st === 0);
  const td = daily[today()] || { s: 0, c: 0 };
  $('st-today').textContent = td.s;
  $('st-acc').textContent = td.s ? `${Math.round((td.c / td.s) * 100)}%` : '\u2013';
  for (const el of document.querySelectorAll('#home .rise')) { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; }
  const w = weekChange();
  const el = $('home-week');
  el.className = 'week' + (w > 0 ? ' up' : w < 0 ? ' down' : '');
  el.textContent = w ? `${w > 0 ? '+' : ''}${w} this week` : '';
}

// ------------------------------------------------------------- categories
function renderCategories() {
  const list = $('cat-list');
  list.innerHTML = '';
  if (!index) {
    list.textContent = 'Puzzles not found. Copy the puzzles folder into public/puzzles and rebuild.';
    return;
  }
  for (const group of index.groups) {
    const wrap = document.createElement('div');
    wrap.className = 'cat-group';
    const label = document.createElement('div');
    label.className = 'section-label';
    label.textContent = group.name;
    const chips = document.createElement('div');
    chips.className = 'chips';
    for (const cat of group.categories) {
      const b = document.createElement('button');
      b.className = 'chip';
      b.textContent = cat.name;
      b.addEventListener('click', () => openLevels(cat));
      chips.appendChild(b);
    }
    wrap.append(label, chips);
    list.appendChild(wrap);
  }
}

// ----------------------------------------------------------------- levels
let currentCat = null;
function openLevels(cat) {
  currentCat = cat;
  $('lv-title').textContent = cat.name;
  $('lv-desc').textContent = DESCRIPTIONS[slugOf(cat.file)] || '';
  $('lv-my-sub').textContent = `Puzzles near your rating, ${rating}`;
  const list = $('lv-list');
  list.innerHTML = '';
  levels().forEach((l, i) => {
    const b = document.createElement('button');
    b.className = 'level';
    b.innerHTML = `<span class="level-num">${i + 1}</span><span class="level-name"></span><span class="level-range"></span>`;
    b.querySelector('.level-name').textContent = LEVEL_NAMES[i] || l.name;
    b.querySelector('.level-range').textContent = rangeText(l);
    b.addEventListener('click', () => startMode({ file: cat.file, name: cat.name, level: i }));
    list.appendChild(b);
  });
  go('levels');
}
$('lv-my').addEventListener('click', () => startMode({ file: currentCat.file, name: currentCat.name, level: 'my' }));

// ----------------------------------------------------------------- puzzle
let cg = null;
let mode = null;      // { file, name, level }
let pool = null;      // loaded puzzle list
let pz = null;        // current puzzle
let chess = null;
let step = 0;         // index into pz.moves of the next expected move
let playerColor = 'white';
let lastMove;
let failed = false;   // made a mistake or used a hint
let resolved = false; // rating already updated for this puzzle
let done = false;     // puzzle finished
let busy = false;     // waiting for the opponent's reply
let hintLevel = 0;
let lastDelta = null;

function pickPuzzle() {
  const list = pool.puzzles;
  let cand = [];
  if (mode.level === 'my') {
    for (const w of [100, 200, 400, 800, 99999]) {
      cand = list.filter((p) => Math.abs(p[3] - rating) <= w && !seen.has(p[0]));
      if (cand.length) break;
    }
  } else {
    const l = levels()[mode.level];
    const inLevel = list.filter((p) => p[3] >= l.min && p[3] <= l.max);
    cand = inLevel.filter((p) => !seen.has(p[0]));
    if (!cand.length) cand = inLevel; // all seen: allow repeats
  }
  if (!cand.length) cand = list;
  return cand[Math.floor(Math.random() * cand.length)];
}

async function startMode(m) {
  mode = m;
  try {
    pool = await loadJSON(m.file);
  } catch (e) {
    alert('Could not load puzzles. Copy the puzzles folder into public/puzzles and rebuild.');
    return;
  }
  if (!pool.puzzles || !pool.puzzles.length) return;
  const levelText = m.level === 'my' ? 'My level' : `Level ${m.level + 1}`;
  $('pz-title').textContent = m.file === 'mixed.json' ? 'Mixed' : `${m.name} · ${levelText}`;
  if (stack[stack.length - 1] !== 'puzzle') go('puzzle');
  ensureBoard();
  loadPuzzle(pickPuzzle(), false);
}

function ensureBoard() {
  if (cg) return;
  cg = Chessground($('board'), {
    coordinates: false,
    animation: { enabled: true, duration: 220 },
    highlight: { lastMove: true, check: true },
    premovable: { enabled: false },
    draggable: { enabled: true, showGhost: true },
    drawable: { enabled: false, visible: true },
    movable: { free: false, showDests: true, events: { after: onUserMove } },
  });
}

function destsMap() {
  const dests = new Map();
  for (const m of chess.moves({ verbose: true })) {
    if (!dests.has(m.from)) dests.set(m.from, []);
    dests.get(m.from).push(m.to);
  }
  return dests;
}

function turnColor() { return chess.turn() === 'w' ? 'white' : 'black'; }

function sync() {
  const turn = turnColor();
  const canMove = !done && !busy && turn === playerColor;
  cg.set({
    fen: chess.fen(),
    orientation: playerColor,
    turnColor: turn,
    lastMove,
    check: chess.inCheck() ? turn : false,
    movable: { color: canMove ? playerColor : undefined, dests: canMove ? destsMap() : new Map() },
  });
}

function playUci(uci) {
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const promotion = uci[4];
  const mv = chess.move({ from, to, promotion });
  lastMove = [from, to];
  (mv && mv.captured ? sounds.capture : sounds.move)();
}

function setStatus(kind, title, sub) {
  const s = $('pz-status');
  s.className = 'status ' + kind;
  $('pz-status-title').textContent = title;
  $('pz-status-sub').textContent = sub || '';
}

function showRating() {
  $('pz-rating').textContent = rating;
  const d = $('pz-delta');
  if (lastDelta === null) { d.textContent = ''; d.className = 'delta'; return; }
  d.textContent = `${lastDelta > 0 ? '+' : ''}${lastDelta}`;
  d.className = 'delta ' + (lastDelta >= 0 ? 'up' : 'down');
}

function resolve(win) {
  if (resolved) return;
  resolved = true;
  lastDelta = applyResult(pz.rating, win);
  recordDay(win);
  markSeen(pz.id);
  showRating();
}

function loadPuzzle(p, isRetry) {
  pz = { id: p[0], fen: p[1], moves: p[2].split(' '), rating: p[3], raw: p };
  chess = new Chess(pz.fen);
  playerColor = chess.turn() === 'w' ? 'black' : 'white'; // the side that replies to the first move
  step = 0;
  done = false;
  busy = true;
  hintLevel = 0;
  lastMove = undefined;
  if (!isRetry) { failed = false; resolved = false; lastDelta = null; }
  cg.setAutoShapes([]);
  showRating();

  const side = playerColor === 'white' ? 'White' : 'Black';
  $('pz-turn').textContent = `${side} to move`;
  $('pz-dot').className = 'dot' + (playerColor === 'black' ? ' black' : '');
  $('pz-info').textContent = `Puzzle ${pz.rating}`;
  setStatus('neutral', 'Find the best move', isRetry ? 'Retrying (rating already counted)' : '');
  $('btn-hint').disabled = false;
  sync();

  setTimeout(() => {
    playUci(pz.moves[0]);
    step = 1;
    busy = false;
    sync();
  }, 600);
}

function onUserMove(orig, dest) {
  if (done || busy) return;
  const expected = pz.moves[step] || '';
  const piece = chess.get(orig);
  let promotion;
  if (piece && piece.type === 'p' && (dest[1] === '8' || dest[1] === '1')) {
    promotion = expected.slice(0, 4) === orig + dest && expected[4] ? expected[4] : 'q';
  }
  const prevLastMove = lastMove;
  let mv;
  try { mv = chess.move({ from: orig, to: dest, promotion }); } catch { mv = null; }
  if (!mv) { sync(); return; }
  lastMove = [orig, dest];
  cg.setAutoShapes([]);

  const uci = orig + dest + (promotion || '');
  const correct = uci === expected || chess.isCheckmate();

  if (!correct) {
    sounds.wrong();
    failed = true;
    resolve(false);
    setStatus('bad', 'Not the best move', 'Try again');
    busy = true;
    sync();
    setTimeout(() => {
      chess.undo();
      lastMove = prevLastMove;
      busy = false;
      sync();
    }, 650);
    return;
  }

  (mv.captured ? sounds.capture : sounds.move)();
  step += 1;
  if (step >= pz.moves.length || chess.isCheckmate()) { finish(); return; }

  setStatus('good', 'Good move', 'Keep going');
  busy = true;
  sync();
  setTimeout(() => {
    playUci(pz.moves[step]);
    step += 1;
    busy = false;
    sync();
  }, 380);
}

function finish() {
  done = true;
  resolve(!failed);
  sync();
  $('btn-hint').disabled = true;
  if (!failed) {
    sounds.solved();
    setStatus('good', playerName ? `Well done, ${playerName}!` : 'Correct!', 'Puzzle solved');
  } else {
    setStatus('neutral', 'Solved', 'Rating counted from your first try');
  }
}

$('btn-hint').addEventListener('click', () => {
  if (done || busy || !pz) return;
  const mv = pz.moves[step];
  if (!mv) return;
  failed = true;
  resolve(false);
  hintLevel += 1;
  const shape = hintLevel === 1
    ? { orig: mv.slice(0, 2), brush: 'green' }
    : { orig: mv.slice(0, 2), dest: mv.slice(2, 4), brush: 'green' };
  cg.setAutoShapes([shape]);
  setStatus('neutral', hintLevel === 1 ? 'Move this piece' : 'Play this move', 'Hints count as a miss');
});

$('btn-retry').addEventListener('click', () => { if (pz) loadPuzzle(pz.raw, true); });
$('btn-next').addEventListener('click', () => {
  if (!pool) return;
  if (pz && !resolved) markSeen(pz.id);
  loadPuzzle(pickPuzzle(), false);
});

// ------------------------------------------------------------------- home
$('btn-play').addEventListener('click', () => startMode({ file: 'mixed.json', name: 'Mixed', level: 'my' }));
$('btn-cats').addEventListener('click', () => go('categories'));
$('btn-settings').addEventListener('click', () => {
  $('set-sound').checked = soundOn;
  $('set-dark').checked = darkTheme;
  $('set-name').value = playerName || '';
  $('set-reset').textContent = `Reset rating to ${START_RATING}`;
  go('settings');
});

// --------------------------------------------------------------- settings
function cleanName(v) { return v.replace(/\s+/g, ' ').trim().slice(0, 24); }
$('set-dark').addEventListener('change', (e) => {
  darkTheme = e.target.checked;
  store.set('dark', darkTheme);
  applyTheme();
});
$('set-name-save').addEventListener('click', () => {
  playerName = cleanName($('set-name').value);
  store.set('name', playerName);
  $('set-name').blur();
  $('set-name-save').textContent = 'Saved';
  setTimeout(() => { $('set-name-save').textContent = 'Save'; }, 1500);
});
$('set-sound').addEventListener('change', (e) => {
  soundOn = e.target.checked;
  store.set('sound', soundOn);
});
let resetArmed = false;
$('set-reset').addEventListener('click', () => {
  if (!resetArmed) {
    resetArmed = true;
    $('set-reset').textContent = 'Tap again to reset';
    setTimeout(() => { resetArmed = false; $('set-reset').textContent = `Reset rating to ${START_RATING}`; }, 3000);
    return;
  }
  resetArmed = false;
  rating = START_RATING;
  played = 0;
  history = {};
  ratingDays = {};
  daily = {};
  store.set('ratingDays', ratingDays);
  store.set('daily', daily);
  store.set('rating', rating);
  store.set('played', played);
  store.set('history', history);
  $('set-reset').textContent = 'Rating reset';
});

// ---------------------------------------------------------------- welcome
function finishWelcome(name) {
  playerName = name;
  store.set('name', playerName);
  $('welcome-name').blur();
  stack.length = 0;
  stack.push('home');
  show('home');
}
$('welcome-go').addEventListener('click', () => finishWelcome(cleanName($('welcome-name').value)));
$('welcome-name').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') finishWelcome(cleanName($('welcome-name').value));
});
$('welcome-skip').addEventListener('click', () => finishWelcome(''));

// ------------------------------------------------------------------ start
// Splash: logo and app name for a moment on every launch, then Home (or Welcome the first time).
$('splash-hello').textContent = playerName ? `Welcome back, ${playerName}` : '';
stack.length = 0;
stack.push('splash');
setTimeout(() => {
  $('splash').classList.add('fade');
  setTimeout(() => {
    const first = playerName === null ? 'welcome' : 'home';
    stack.length = 0;
    stack.push(first);
    show(first);
  }, 350);
}, 1400);
loadJSON('index.json')
  .then((data) => { index = data; renderCategories(); renderQuick(); })
  .catch(() => { renderCategories(); renderQuick(); });
