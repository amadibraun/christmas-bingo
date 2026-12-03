import { LETTERS, DEFAULT_SQUARES, PATTERNS, previewCells, isWin, cardFor, verify, trueMarks, nextCall, remaining,
  parseSquares, validateDeck, newPlayerCode, newGameId, normCode, callKey, cellLetter } from "./logic.js?v=6";
import { getBackend } from "./backend.js?v=6";

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const arr = x => Array.isArray(x) ? x.filter(Boolean) : Object.values(x || {});
const deckOf = sq => Object.fromEntries(LETTERS.map(L => [L, arr(sq?.[L])]));
const PLAY_URL = location.origin + location.pathname;

const DEFAULT_GAME = () => ({ title: "Christmas Bingo", status: "setup", squares: DEFAULT_SQUARES, pattern: "line", prize: "",
  round: 1, gameId: "", deck: null, calls: [], auto: 0 });

let B, G = null, CLAIMS = {}, PLAYERS = {}, PRESENCE = {}, KICKED = {}, gotGame = false, ME = null, iAmKicked = false;
const mode = () => location.hash === "#screen" ? "screen" : location.hash === "#admin" ? "admin" : "player";

function show(id) {
  for (const v of document.querySelectorAll(".view")) v.hidden = v.id !== id;
}
function miniGrid(el, pattern) {
  const on = new Set(previewCells(pattern));
  el.innerHTML = Array.from({ length: 25 }, (_, i) => `<i class="${on.has(i) ? "on" : ""}"></i>`).join("");
}
function boardHTML(deck, calls) {
  const hit = new Set(calls.map(c => callKey(c.L, c.item)));
  const lc = calls[calls.length - 1], last = lc ? callKey(lc.L, lc.item) : "";
  return LETTERS.map(L => `<div class="bc"><div class="bh">${L}</div>${(deck[L] || []).map(item => {
    const k = callKey(L, item); return `<div class="bi${hit.has(k) ? " hit" : ""}${k === last ? " last" : ""}">${esc(item)}</div>`;
  }).join("")}</div>`).join("");
}
function setLatest(Lel, itemEl, calls, empty) {
  const c = calls[calls.length - 1];
  const changed = itemEl.dataset.n !== String(calls.length);
  Lel.textContent = c ? c.L : "";
  itemEl.textContent = c ? c.item : empty;
  if (changed && c) { const box = itemEl.parentElement; box.classList.remove("pop"); void box.offsetWidth; box.classList.add("pop"); }
  itemEl.dataset.n = calls.length;
}
const g = () => G || DEFAULT_GAME();
const calls = () => arr(g().calls);
const deck = () => deckOf(g().deck || g().squares);
const playerCount = () => Object.keys(PLAYERS).length;
const plural = n => `${n} player${n === 1 ? "" : "s"} joined`;

/* ======================= PLAYER ======================= */
let P = load("xb-live-player", null);
if (!P || !P.code) { P = { name: "", code: newPlayerCode(), gameId: "", round: 0, marks: [], claimed: {} }; save("xb-live-player", P); }
const savP = () => save("xb-live-player", P);

$("pname").value = P.name || "";
$("start").onclick = async () => {
  const name = $("pname").value.trim().slice(0, 30);
  if (!name) { $("pname").focus(); $("pname").placeholder = "Type your name first"; return; }
  P.name = name; savP();
  try { const code = await B.join(name, P.code); if (code && code !== P.code) { P.code = code; savP(); } } catch (e) { console.warn(e); }
  render();
};

function freshMarks() { const m = Array(25).fill(false); m[12] = true; return m; }

function renderPlayer() {
  if (iAmKicked) return show("v-kicked");
  if (!P.name) return show("v-intro");
  const G2 = g();
  if (G2.status !== "live" || !G2.gameId) {
    const ended = G2.status === "ended";
    document.querySelector("#v-wait h1").innerHTML = ended ? `That's a wrap, <span>${esc(P.name)}</span>!` : `You're in, <span>${esc(P.name)}</span>!`;
    document.querySelector("#v-wait .sub").textContent = ended ? "Thanks for playing. Keep this open in case the host starts another game."
      : "Waiting for the host to start the game. Your card will appear here by itself.";
    $("wcount").textContent = playerCount() ? plural(playerCount()) : "";
    return show("v-wait");
  }
  if (P.gameId !== G2.gameId || P.round !== G2.round) {
    P.gameId = G2.gameId; P.round = G2.round; P.marks = freshMarks(); savP(); $("pmsg").hidden = true;
  }
  show("v-play");
  const d = deck(), cs = calls(), card = cardFor(d, G2.gameId, P.code);
  miniGrid($("ppat"), G2.pattern);
  $("pround").textContent = `Round ${G2.round}`;
  $("ppatname").textContent = PATTERNS[G2.pattern]?.name || "";
  $("pprize").textContent = G2.prize ? `Prize: ${G2.prize}` : (PATTERNS[G2.pattern]?.hint || "");
  $("pcount").textContent = cs.length ? `Call ${cs.length}` : "Waiting for the first call…";
  setLatest($("pL"), $("pitem"), cs, "Get ready!");
  $("pboard").innerHTML = boardHTML(d, cs);
  $("mycode").textContent = P.code;
  const need = new Set(previewCells(G2.pattern));
  $("grid").innerHTML = card.map((t, i) => t === null
    ? `<div class="cell free on" aria-label="Free square">FREE</div>`
    : `<button class="cell${P.marks[i] ? " on" : ""}${G2.pattern !== "line" && need.has(i) ? " need" : ""}" data-i="${i}" aria-pressed="${!!P.marks[i]}">${esc(t)}</button>`).join("");
  updateBingo();
}
function updateBingo() {
  const G2 = g();
  const claimedKey = `${G2.gameId}:${G2.round}`;
  $("bingo").hidden = !(isWin(G2.pattern, P.marks) && !P.claimed?.[claimedKey]);
}
$("grid").addEventListener("click", e => {
  const b = e.target.closest("button.cell"); if (!b) return;
  const i = +b.dataset.i; P.marks[i] = !P.marks[i]; savP();
  b.classList.toggle("on", P.marks[i]); b.classList.remove("wrong"); b.setAttribute("aria-pressed", P.marks[i]);
  if (navigator.vibrate) try { navigator.vibrate(8); } catch {}
  updateBingo();
});
$("ptoggle").onclick = () => {
  const open = $("pboard").hidden; $("pboard").hidden = !open;
  $("ptoggle").textContent = open ? "Hide calls" : "See all calls"; $("ptoggle").setAttribute("aria-expanded", open);
};
$("bingo").onclick = async () => {
  const G2 = g(), cs = calls();
  const v = verify(deck(), G2.gameId, P.code, cs, G2.pattern);
  const msg = $("pmsg"); msg.hidden = false;
  if (v.ok) {
    P.claimed = { ...(P.claimed || {}), [`${G2.gameId}:${G2.round}`]: true }; savP();
    $("bingo").hidden = true;
    msg.className = "note good"; msg.textContent = "BINGO! Your win is confirmed and the host can see it. Shout it out!";
    try { await B.addClaim({ name: P.name, code: P.code, gameId: G2.gameId, round: G2.round, pattern: G2.pattern }); }
    catch (e) { msg.textContent = "BINGO! Shout it out and read your card code to the host: " + P.code; }
  } else {
    const truth = trueMarks(v.card, cs);
    document.querySelectorAll("#grid button.cell").forEach(b => { const i = +b.dataset.i; b.classList.toggle("wrong", P.marks[i] && !truth[i]); });
    msg.className = "note bad"; msg.textContent = "Not yet! The dashed squares haven't been called. Tap them to clear.";
  }
};

/* ======================= BIG SCREEN ======================= */
let qrDone = false;
function renderScreen() {
  show("v-screen");
  const G2 = g(), cs = calls(), live = G2.status === "live" && G2.gameId;
  $("stitle").innerHTML = esc(G2.title || "Christmas Bingo").replace(/(\S+)$/, "<span>$1</span>");
  $("scount").textContent = plural(playerCount());
  $("sround").textContent = live ? (cs.length ? `Round ${G2.round} · Call ${cs.length}` : `Round ${G2.round} · Get ready`) : (G2.status === "ended" ? "Thanks for playing" : "Scan the code to join");
  setLatest($("sL"), $("sitem"), live ? cs : [], live ? "First call coming up" : "Starting soon");
  miniGrid($("spat"), G2.pattern);
  $("spatname").textContent = PATTERNS[G2.pattern]?.name || "";
  $("sprize").textContent = G2.prize ? `Prize: ${G2.prize}` : (PATTERNS[G2.pattern]?.hint || "");
  $("sboard").innerHTML = boardHTML(deck(), live ? cs : []);
  const wins = confirmed(G2);
  $("swinners").innerHTML = `<h2>Winners</h2>` + (wins.length ? wins.map(w => `<div class="winner"><strong>${esc(w.name)}</strong><span>Round ${esc(w.round)} · ${esc(PATTERNS[w.pattern]?.name || "")}</span></div>`).join("") : `<p class="hint">No winners yet. Could be you!</p>`);
  if (!qrDone) {
    $("slink").textContent = PLAY_URL.replace(/^https?:\/\//, "");
    if (window.qrcode) { const q = qrcode(0, "M"); q.addData(PLAY_URL); q.make(); $("qr").innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); qrDone = true; }
  }
}
// Confirmed winners live in game.winners, written only by the admin after checking the claim against the real calls
const confirmed = G2 => {
  const seen = new Set();
  return arr(G2.winners).filter(w => w.gameId === G2.gameId && !seen.has(w.code + ":" + w.round) && seen.add(w.code + ":" + w.round))
    .sort((a, b) => (a.round - b.round) || ((a.t || 0) - (b.t || 0)));
};
function winnersFor(G2) {
  const ok = new Set(confirmed(G2).map(w => w.id));
  return Object.entries(CLAIMS).filter(([, c]) => c && c.gameId === G2.gameId)
    .map(([id, c]) => ({ id, ...c, ok: ok.has(id) }))
    .sort((a, b) => (a.t || 0) - (b.t || 0));
}
// Only admin tabs confirm wins. A claim counts only if: it's for this game and round, its code is the
// claimant's own locked code, that code hasn't already won this round, and the card wins the round's real shape.
async function processClaims() {
  const G2 = g(); if (!isAdmin || G2.status !== "live") return;
  const won = new Set(confirmed(G2).map(w => w.code + ":" + w.round));
  for (const [id, c] of Object.entries(CLAIMS)) {
    if (!c || c.gameId !== G2.gameId || c.round !== G2.round || won.has(c.code + ":" + c.round)) continue;
    if (PLAYERS[c.uid]?.code !== c.code) continue;
    if (!verify(deck(), G2.gameId, c.code, calls(), G2.pattern).ok) continue;
    won.add(c.code + ":" + c.round);
    await B.addWinner(id, { id, name: String(PLAYERS[c.uid]?.name || c.name || "Player").slice(0, 30), code: c.code, round: c.round, pattern: G2.pattern, gameId: G2.gameId, t: Date.now() });
  }
}

/* ======================= ADMIN ======================= */
let isAdmin = sessionStorage.getItem("xb-admin") === "1";
$("loginf").onsubmit = async e => {
  e.preventDefault();
  const pin = $("pin").value.trim();
  if (pin.length < 8) { $("loginmsg").hidden = false; $("loginmsg").textContent = "Use at least 8 characters."; return; }
  const ok = await B.adminLogin(pin);
  if (ok) { isAdmin = true; sessionStorage.setItem("xb-admin", "1"); B.onKickedAll(v => { KICKED = v || {}; if (mode() === "admin") render(); }); if (gotGame && !G) await B.setGame(DEFAULT_GAME()); render(); }
  else { $("loginmsg").hidden = false; $("loginmsg").textContent = "Wrong passphrase."; }
};
const armed = {};
function twoTap(btn, label, fn) {
  if (armed[btn.id]) { clearTimeout(armed[btn.id]); armed[btn.id] = null; btn.textContent = label; return fn(); }
  btn.textContent = "Tap again to confirm";
  armed[btn.id] = setTimeout(() => { armed[btn.id] = null; btn.textContent = label; }, 3000);
}
$("aStart").onclick = async () => {
  const problems = validateDeck(deckOf(g().squares));
  if (problems.length) { $("aGameHint").textContent = "Fix the squares first: " + problems.join("; "); return; }
  await B.updateGame({ status: "live", gameId: newGameId(), deck: deckOf(g().squares), round: 1, calls: [], winners: null });
};
$("aNext").onclick = () => twoTap($("aNext"), "Next round", () => B.updateGame({ round: (g().round || 1) + 1, calls: [] }));
$("aNew").onclick = () => twoTap($("aNew"), "New game", () => B.updateGame({ status: "setup", gameId: "", calls: [], round: 1, auto: 0, deck: null, winners: null }));
$("aLobby").onclick = () => twoTap($("aLobby"), "End game", () => B.updateGame({ status: "ended", auto: 0 }));

async function callNext() {
  const G2 = g(); if (G2.status !== "live") return;
  const d = deck();
  await B.editCalls(cur => { const c = nextCall(d, cur); return c ? [...cur, { L: c.L, item: c.item }] : cur; });
}
$("aCall").onclick = callNext;
$("aUndo").onclick = () => B.editCalls(cur => cur.slice(0, -1));
document.addEventListener("keydown", e => {
  if (mode() !== "admin" || !isAdmin || e.repeat || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
  if (e.key === " ") { e.preventDefault(); callNext(); }
});
const TAB = Math.random().toString(36).slice(2, 10);
$("aAuto").onclick = e => { const b = e.target.closest("button"); if (b) B.updateGame({ auto: +b.dataset.s, autoTab: TAB }); };
let autoTimer = null, autoEvery = 0;
function syncAuto() {
  const G2 = g(), every = isAdmin && mode() === "admin" && G2.status === "live" && G2.autoTab === TAB ? (G2.auto || 0) : 0;
  if (every === autoEvery) return;
  clearInterval(autoTimer); autoTimer = null; autoEvery = every;
  if (every) autoTimer = setInterval(() => { if (remaining(deck(), calls()).length) callNext(); else B.updateGame({ auto: 0 }); }, every * 1000);
}
$("aPats").innerHTML = Object.entries(PATTERNS).map(([k, p]) => `<button class="pat" data-p="${k}"><span class="mini"></span>${esc(p.name)}</button>`).join("");
$("aPats").querySelectorAll(".pat").forEach(b => miniGrid(b.querySelector(".mini"), b.dataset.p));
$("aPats").onclick = e => { const b = e.target.closest(".pat"); if (b) B.updateGame({ pattern: b.dataset.p }); };
let prizeT; $("aPrize").oninput = () => { clearTimeout(prizeT); prizeT = setTimeout(() => B.updateGame({ prize: $("aPrize").value.trim().slice(0, 60) }), 400); };
let titleT; $("aTitle").oninput = () => { clearTimeout(titleT); titleT = setTimeout(() => B.updateGame({ title: $("aTitle").value.trim().slice(0, 40) || "Christmas Bingo" }), 400); };
$("aSquares").innerHTML = LETTERS.map(L => `<div><label for="sq${L}">${L}</label><textarea id="sq${L}" spellcheck="true"></textarea></div>`).join("");
let squaresDirty = false;
$("aSquares").addEventListener("input", () => { squaresDirty = true; });
function fillSquares(sq) { for (const L of LETTERS) $("sq" + L).value = arr(sq?.[L]).join("\n"); }
$("aSave").onclick = async () => {
  const sq = Object.fromEntries(LETTERS.map(L => [L, parseSquares($("sq" + L).value)]));
  const problems = validateDeck(sq), m = $("aSqMsg"); m.hidden = false;
  if (problems.length) { m.className = "note bad"; m.textContent = problems.join(". ") + "."; return; }
  await B.updateGame({ squares: sq }); squaresDirty = false;
  m.className = "note good"; m.textContent = g().status === "live" ? "Saved. They'll be used when you next press Start game." : "Saved.";
};
$("aReset").onclick = () => { fillSquares(DEFAULT_SQUARES); squaresDirty = true; $("aSqMsg").hidden = false; $("aSqMsg").className = "note"; $("aSqMsg").textContent = "Defaults loaded. Press Save squares to keep them."; };
function check() {
  const code = normCode($("vcode").value), G2 = g();
  if (!/^[A-Z]+-\d{4}$/.test(code) || !G2.gameId) { $("vout").innerHTML = `<p class="no">Enter a code like ELF-4821 while a game is live.</p>`; return; }
  const v = verify(deck(), G2.gameId, code, calls(), G2.pattern), need = new Set(previewCells(G2.pattern));
  $("vout").innerHTML = `<div class="vmini">${v.card.map((t, i) => `<div class="${t === null ? "free" : v.marks[i] ? "hit" : ""}${G2.pattern !== "line" && need.has(i) ? " pc" : ""}">${t === null ? "FREE" : esc(t)}</div>`).join("")}</div>
    <p class="${v.ok ? "ok" : "no"}">${v.ok ? "Winner! Valid " + esc(PATTERNS[G2.pattern].name) : "Not a win yet for " + esc(PATTERNS[G2.pattern].name)}</p>`;
}
$("vbtn").onclick = check; $("vcode").onkeydown = e => { if (e.key === "Enter") check(); };

function renderAdmin() {
  if (!isAdmin) return show("v-login");
  show("v-admin");
  const G2 = g(), cs = calls(), live = G2.status === "live";
  $("amock").hidden = !B.mock;
  $("astatus").textContent = (live ? `Live · Round ${G2.round} · ${cs.length} calls` : G2.status === "ended" ? "Ended" : "Not started") + ` · ${plural(playerCount())}`;
  $("aStart").disabled = live; $("aNext").disabled = !live; $("aCall").disabled = !live || !remaining(deck(), cs).length; $("aUndo").disabled = !cs.length;
  $("aGameHint").textContent = live ? "Cards are out. Next round keeps everyone's card and clears the calls." : "Players wait on a holding screen until you press Start game.";
  setLatest($("aL"), $("aitem"), cs, live ? "No calls yet" : "Start the game to call");
  $("aAuto").querySelectorAll("button").forEach(b => b.classList.toggle("on", +b.dataset.s === (G2.auto || 0)));
  $("aAutoHint").textContent = !G2.auto ? "" : G2.autoTab === TAB ? `Calling every ${G2.auto}s from this window. Keep it open and the screen awake.` : `Auto-calling every ${G2.auto}s from another admin window.`;
  $("aPats").querySelectorAll(".pat").forEach(b => b.classList.toggle("on", b.dataset.p === G2.pattern));
  if (document.activeElement !== $("aPrize")) $("aPrize").value = G2.prize || "";
  if (document.activeElement !== $("aTitle")) $("aTitle").value = G2.title || "";
  if (!squaresDirty) fillSquares(G2.squares || DEFAULT_SQUARES);
  $("lnkPlay").href = PLAY_URL; $("lnkPlay").textContent = PLAY_URL.replace(/^https?:\/\//, "");
  $("lnkScreen").href = PLAY_URL + "#screen"; $("lnkScreen").textContent = "open big screen";
  renderPlayers(G2);
  const ws = winnersFor(G2);
  $("aWinCount").textContent = ws.length ? `(${ws.filter(w => w.ok).length})` : "";  $("aClaims").innerHTML = ws.length ? ws.map(w => `<div class="winner"><span><strong>${esc(w.name)}</strong> <span class="hint">${esc(w.code)}</span></span><span>R${esc(w.round)} · ${esc(PATTERNS[w.pattern]?.name || "")} <span class="${w.ok ? "ok" : "no"}">${w.ok ? "✓ Confirmed" : "✗ Not valid"}</span></span></div>`).join("") : `<p class="hint">Wins show here the moment a player hits BINGO. Each one is checked against the calls.</p>`;
}

const CAP = 100;
let pfilter = "";
$("pfilter").oninput = () => { pfilter = $("pfilter").value.trim().toLowerCase(); renderAdmin(); };
function renderPlayers(G2) {
  const live = Object.keys(PRESENCE).length, pct = Math.min(100, live / CAP * 100);
  const f = $("capfill"); f.style.width = pct + "%"; f.className = live >= 90 ? "full" : live >= 70 ? "warn" : "";
  const joined = Object.keys(PLAYERS).length, online = Object.keys(PLAYERS).filter(id => PRESENCE[id]).length;
  $("captext").textContent = `${live} / ${CAP} connected`;
  const wonBy = new Map(); confirmed(G2).forEach(w => wonBy.set(w.code, [...(wonBy.get(w.code) || []), w.round]));
  const rows = Object.entries(PLAYERS).map(([id, p]) => ({ id, ...p, on: !!PRESENCE[id] }))
    .filter(p => !pfilter || String(p.name).toLowerCase().includes(pfilter) || String(p.code).toLowerCase().includes(pfilter))
    .sort((a, b) => (b.on - a.on) || String(a.name).localeCompare(String(b.name)));
  $("plist").innerHTML = `<p class="hint" style="margin:0 0 6px">${joined} joined · ${online} online now</p>` + (rows.length ? rows.map(p => `<div class="prow"><span class="dot${p.on ? " on" : ""}" title="${p.on ? "Online" : "Offline"}"></span><div class="who"><strong>${esc(p.name)}${(wonBy.get(p.code) || []).map(r => `<span class="badge">Won R${esc(r)}</span>`).join("")}</strong><span>${esc(p.code)}</span></div><button class="btn ghost sm" data-kick="${esc(p.id)}" id="k-${esc(p.id)}">Remove</button></div>`).join("") : `<p class="hint">${joined ? "No match." : "Players appear here as they join."}</p>`);
  const ks = Object.entries(KICKED);
  $("klist").innerHTML = ks.length ? `<h2 style="margin-top:16px;font-size:17px">Removed</h2>` + ks.map(([id, k]) => `<div class="prow"><div class="who"><strong>${esc(k?.name || "Player")}</strong></div><button class="btn ghost sm" data-unkick="${esc(id)}">Allow back</button></div>`).join("") : "";
}
$("plist").addEventListener("click", e => {
  const b = e.target.closest("[data-kick]"); if (!b) return;
  const id = b.dataset.kick, name = PLAYERS[id]?.name || "Player";
  twoTap(b, "Remove", async () => {
    try { await B.kick(id, name); }
    catch (err) { console.error(err); $("klist").insertAdjacentHTML("afterbegin", `<p class="note bad">Couldn't remove ${esc(name)}: ${esc(err?.message || err)}</p>`); }
  });
});
$("klist").addEventListener("click", e => { const b = e.target.closest("[data-unkick]"); if (b) Promise.resolve().then(() => B.unkick(b.dataset.unkick)).catch(err => alertBox(err)); });
const alertBox = err => { console.error(err); $("klist").insertAdjacentHTML("afterbegin", `<p class="note bad">Something went wrong: ${esc(err?.message || err)}</p>`); };

// A player who was allowed back (or whose entry vanished) re-registers with their same locked code
let joining = false;
function ensureJoined() {
  if (mode() !== "player" || !P.name || iAmKicked || joining || !ME || PLAYERS[ME]) return;
  joining = true; B.join(P.name, P.code).then(code => { if (code && code !== P.code) { P.code = code; savP(); } }).catch(() => {}).finally(() => { joining = false; });
}

/* ======================= BOOT ======================= */
function render() {
  const m = mode();
  if (m === "screen") renderScreen(); else if (m === "admin") { renderAdmin(); processClaims(); } else renderPlayer();
  syncAuto();
}
window.addEventListener("hashchange", render);

(async () => {
  B = await getBackend();
  try { ME = await B.init(); } catch (e) { $("loading").textContent = "Couldn't connect. Check your internet and refresh."; console.error(e); return; }
  B.onGame(v => { G = v; if (!gotGame) { gotGame = true; if (!G && isAdmin && mode() === "admin") B.setGame(DEFAULT_GAME()); } render(); });
  B.onClaims(v => { CLAIMS = v || {}; if (mode() !== "player") render(); });
  B.onPlayers(v => { PLAYERS = v || {}; ensureJoined(); if (mode() !== "player" || !$("v-wait").hidden) render(); });
  B.onPresence(v => { PRESENCE = v || {}; if (mode() === "admin") render(); });
  B.onKicked(ME, v => { iAmKicked = !!v; ensureJoined(); if (mode() === "player") render(); });
  if (isAdmin) B.onKickedAll(v => { KICKED = v || {}; if (mode() === "admin") render(); });
  B.present(mode()).catch(e => console.warn("presence", e));
  $("loading").hidden = true;
  render();
  window.addEventListener("load", () => mode() === "screen" && render());
})();
