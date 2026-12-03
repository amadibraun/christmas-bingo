// Pure game logic: no DOM, no Firebase. Shared by every screen and by the tests.
export const LETTERS = ["B", "I", "N", "G", "O"];

export const DEFAULT_SQUARES = {
  B: ["Sorrel", "Christmas cake", "Ham", "Gungo peas & rice", "Rum punch", "Eggnog", "Gingerbread", "Turkey", "Candy cane"],
  I: ["Grand Market", "Jonkonnu", "Pantomime", "Pepper lights", "Christmas breeze", "Boxing Day", "Fireworks", "Snow in Jamaica?!", "Carol service"],
  N: ["The bonus", "Year-end targets", "Last sale of the year", "Dropped call", "\"You're on mute\"", "Out of office", "Leave request", "Office party", "Secret Santa"],
  G: ["Christmas tree", "Santa hat", "Jingle bells", "Reindeer", "Mistletoe", "Stocking", "Snowman", "Elf", "North Pole"],
  O: ["Christmas carols", "Christmas playlist", "Wrapping paper", "Christmas shopping", "Ugly sweater", "New Year's resolution", "Gift card", "Christmas movie", "Family photo"],
};
export const MIN_PER_COLUMN = { B: 5, I: 5, N: 4, G: 5, O: 5 };

const idx = (r, c) => r * 5 + c;
const row = r => [0, 1, 2, 3, 4].map(c => idx(r, c));
const col = c => [0, 1, 2, 3, 4].map(r => idx(r, c));
const D1 = [0, 6, 12, 18, 24], D2 = [4, 8, 12, 16, 20];
const uniq = a => [...new Set(a)];
export const LINES = [0, 1, 2, 3, 4].flatMap(i => [row(i), col(i)]).concat([D1, D2]);

export const PATTERNS = {
  line:    { name: "Any line",   cells: null, hint: "Any row, column or diagonal" },
  corners: { name: "4 corners",  cells: [0, 4, 20, 24] },
  x:       { name: "Big X",      cells: uniq([...D1, ...D2]) },
  plus:    { name: "Plus sign",  cells: uniq([...row(2), ...col(2)]) },
  frame:   { name: "Picture frame", cells: uniq([...row(0), ...row(4), ...col(0), ...col(4)]) },
  t:       { name: "Letter T",   cells: uniq([...row(0), ...col(2)]) },
  l:       { name: "Letter L",   cells: uniq([...col(0), ...row(4)]) },
  full:    { name: "Full card",  cells: [...Array(25).keys()] },
};

// Which cells to light up on a little preview grid for a pattern
export function previewCells(p) {
  return p === "line" ? row(2) : (PATTERNS[p]?.cells || []);
}

export function isWin(pattern, marked) {
  if (pattern === "line") return LINES.some(l => l.every(i => marked[i]));
  const cells = PATTERNS[pattern]?.cells;
  return !!cells && cells.every(i => marked[i]);
}

export function hash(str) {
  let h = 2166136261;
  for (const ch of String(str)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function rng(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function shuffle(arr, r) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export const normCode = c => String(c || "").trim().toUpperCase();

// A card is 25 cells, row by row. Column c draws only from that letter's squares.
export function cardFor(deck, gameId, code) {
  const cols = LETTERS.map((L, c) => {
    const pick = shuffle(deck[L] || [], rng(hash(`${gameId}:${normCode(code)}:${L}`))).slice(0, c === 2 ? 4 : 5);
    if (c === 2) pick.splice(2, 0, null); // null = FREE
    return pick;
  });
  const card = [];
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) card.push(cols[c][r] ?? null);
  return card;
}

export const callKey = (L, item) => `${L}|${item}`;
export const cellLetter = i => LETTERS[i % 5];

// Marks a card exactly as the real calls allow (FREE always counts)
export function trueMarks(card, calls) {
  const called = new Set((calls || []).map(c => callKey(c.L, c.item)));
  return card.map((t, i) => t === null || called.has(callKey(cellLetter(i), t)));
}

export function verify(deck, gameId, code, calls, pattern) {
  const card = cardFor(deck, gameId, code);
  const marks = trueMarks(card, calls);
  return { ok: isWin(pattern, marks), card, marks };
}

export function remaining(deck, calls) {
  const called = new Set((calls || []).map(c => callKey(c.L, c.item)));
  return LETTERS.flatMap(L => (deck[L] || []).filter(item => !called.has(callKey(L, item))).map(item => ({ L, item })));
}

export function nextCall(deck, calls, rand = Math.random) {
  const left = remaining(deck, calls);
  return left.length ? left[Math.floor(rand() * left.length)] : null;
}

// Cleans the admin's squares text: one per line, trimmed, no blanks or repeats, max 40 chars
export function parseSquares(text) {
  return uniq(String(text || "").split("\n").map(s => s.trim().slice(0, 40)).filter(Boolean));
}

export function validateDeck(deck) {
  const problems = [];
  for (const L of LETTERS) {
    const n = (deck[L] || []).length;
    if (n < MIN_PER_COLUMN[L]) problems.push(`${L} needs at least ${MIN_PER_COLUMN[L]} squares (has ${n})`);
  }
  return problems;
}

const WORDS = ["ELF", "STAR", "BELL", "SNOW", "HOLLY", "GIFT", "TREE", "SANTA", "CAKE", "JOY", "PEACE", "SORREL"];
export function newPlayerCode(rand = Math.random) {
  return WORDS[Math.floor(rand() * WORDS.length)] + "-" + String(1000 + Math.floor(rand() * 9000));
}
export const newGameId = (rand = Math.random) => String(Math.floor(rand() * 1e9));
