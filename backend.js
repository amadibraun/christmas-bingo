// Backend: Firebase Realtime Database in production, or a same-browser mock (?mock) for testing.
// Interface: init(), onGame(cb), onClaims(cb), onPlayers(cb), updateGame(patch), setGame(obj),
//            addClaim(obj), join(name, code), adminLogin(pin), editCalls(fn), addWinner(id, obj), uid()
const FB = "https://www.gstatic.com/firebasejs/10.12.2/";

function mockBackend() {
  const KEY = "xmas-bingo-mock";
  const ch = "BroadcastChannel" in window ? new BroadcastChannel(KEY) : null;
  const subs = { game: [], claims: [], players: [], presence: [], kicked: [] };
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const write = db => { localStorage.setItem(KEY, JSON.stringify(db)); fire(); ch && ch.postMessage(1); };
  const fire = () => { const db = read(); subs.game.forEach(f => f(db.game || null)); for (const k of ["claims", "players", "presence", "kicked"]) subs[k].forEach(f => f(db[k] || {})); };
  ch && (ch.onmessage = fire);
  window.addEventListener("storage", e => e.key === KEY && fire());
  let uid = sessionStorage.getItem("mock-uid") || ("u" + Math.random().toString(36).slice(2, 10));
  sessionStorage.setItem("mock-uid", uid);
  const on = (k, cb) => { subs[k].push(cb); setTimeout(() => cb((read()[k]) || (k === "game" ? null : {})), 0); };
  return {
    mock: true,
    async init() { return uid; },
    onGame: cb => on("game", cb), onClaims: cb => on("claims", cb), onPlayers: cb => on("players", cb),
    async updateGame(patch) { const db = read(); db.game = { ...(db.game || {}), ...patch }; write(db); },
    async setGame(obj) { const db = read(); db.game = obj; write(db); },
    async addClaim(obj) { const db = read(); db.claims = db.claims || {}; db.claims["c" + Date.now() + uid] = { ...obj, uid, t: Date.now() }; write(db); },
    async join(name, code) { const db = read(); db.players = db.players || {}; const old = db.players[uid]; db.players[uid] = { name, code: old?.code || code, t: Date.now() }; write(db); return old?.code || code; },
    async adminLogin(pin) { const db = read(); if (!db.secret) db.secret = pin; write(db); return db.secret === pin; },
    async editCalls(fn) { const db = read(); db.game = db.game || {}; db.game.calls = fn(Object.values(db.game.calls || {}).filter(Boolean)); write(db); },
    async addWinner(id, obj) { const db = read(); db.game = db.game || {}; db.game.winners = { ...(db.game.winners || {}), [id]: obj }; write(db); },
    uid: () => uid,
    async present(view) { const db = read(); db.presence = { ...(db.presence || {}), [uid]: { view, t: Date.now() } }; write(db); window.addEventListener("pagehide", () => { const d = read(); if (d.presence) delete d.presence[uid]; localStorage.setItem(KEY, JSON.stringify(d)); ch && ch.postMessage(1); }); },
    onPresence: cb => on("presence", cb),
    onKickedAll: cb => on("kicked", cb),
    onKicked: (id, cb) => on("kicked", all => cb(all?.[id] || null)),
    async kick(id, name) { const db = read(); if (db.players) delete db.players[id]; db.kicked = { ...(db.kicked || {}), [id]: { name, t: Date.now() } }; write(db); },
    async unkick(id) { const db = read(); if (db.kicked) delete db.kicked[id]; write(db); },
  };
}

async function firebaseBackend(config) {
  const [{ initializeApp }, D, A] = await Promise.all([
    import(FB + "firebase-app.js"), import(FB + "firebase-database.js"), import(FB + "firebase-auth.js")]);
  const app = initializeApp(config);
  const db = D.getDatabase(app), auth = A.getAuth(app);
  const r = p => D.ref(db, p);
  let uid = null;
  return {
    mock: false,
    async init() { const cred = await A.signInAnonymously(auth); uid = cred.user.uid; return uid; },
    onGame: cb => D.onValue(r("game"), s => cb(s.val())),
    onClaims: cb => D.onValue(r("claims"), s => cb(s.val() || {})),
    onPlayers: cb => D.onValue(r("players"), s => cb(s.val() || {})),
    updateGame: patch => D.update(r("game"), patch),
    setGame: obj => D.set(r("game"), obj),
    addClaim: obj => D.set(D.push(r("claims")), { ...obj, uid, t: D.serverTimestamp() }),
    // A player's card code is locked once registered (the rules enforce it), so reuse it if this device joined before
    async join(name, code) {
      const old = (await D.get(r("players/" + uid))).val();
      const keep = old?.code || code;
      await D.set(r("players/" + uid), { name, code: keep, t: D.serverTimestamp() });
      return keep;
    },
    uid: () => uid,
    // One presence entry per open page; Firebase removes it when the connection drops
    async present(view) { const p = r("presence/" + uid); await D.onDisconnect(p).remove(); await D.set(p, { view, t: D.serverTimestamp() }); },
    onPresence: cb => D.onValue(r("presence"), s => cb(s.val() || {}), () => cb({})),
    onKickedAll: cb => D.onValue(r("kicked"), s => cb(s.val() || {}), () => cb({})),
    onKicked: (id, cb) => D.onValue(r("kicked/" + id), s => cb(s.val()), () => cb(null)),
    kick: (id, name) => D.update(D.ref(db), { ["players/" + id]: null, ["kicked/" + id]: { name: String(name || "").slice(0, 30), t: D.serverTimestamp() } }),
    unkick: id => D.remove(r("kicked/" + id)),
    // Atomic so two admin tabs can never drop or duplicate a call
    editCalls: fn => D.runTransaction(r("game/calls"), cur => fn(Array.isArray(cur) ? cur.filter(Boolean) : Object.values(cur || {}))),
    addWinner: (id, obj) => D.set(r("game/winners/" + id), obj),
    async adminLogin(pin) {
      try { await D.set(r("secret"), pin); } catch (e) { /* already set: fine */ }
      try { await D.set(r("admins/" + uid), pin); return true; } catch (e) { return false; }
    },
  };
}

export async function getBackend() {
  const cfg = window.FIREBASE_CONFIG;
  const wantMock = new URLSearchParams(location.search).has("mock");
  if (wantMock || !cfg || !cfg.apiKey || cfg.apiKey.startsWith("PASTE")) return mockBackend();
  return firebaseBackend(cfg);
}
