/* =========================================================
   The Bottomless Cup · study diner
   Centered Pomodoro timer + Tiimo-style to-do list
   ========================================================= */

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const lerp = (a, b, t) => a + (b - a) * t;

function tween(duration, onUpdate, ease = easeInOut) {
  return new Promise((resolve) => {
    const start = performance.now();
    function frame(now) {
      const t = clamp((now - start) / duration, 0, 1);
      onUpdate(ease(t), t);
      if (t < 1) requestAnimationFrame(frame);
      else resolve();
    }
    requestAnimationFrame(frame);
  });
}

const store = {
  get(key, fallback) { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ } },
};

/* ---------------- sound ---------------- */
let audioCtx;
function chime(notes = [880, 1320], gap = 0.18, vol = 0.22) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    notes.forEach((f, i) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = "sine"; o.frequency.value = f;
      const t0 = audioCtx.currentTime + i * gap;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.9);
      o.connect(g).connect(audioCtx.destination);
      o.start(t0); o.stop(t0 + 1);
    });
  } catch { /* no audio */ }
}

/* =========================================================
   FALLING LEAVES
   ========================================================= */
const LEAF_COLORS = ["#d7742f", "#b8452f", "#e6a03a", "#a8532f", "#c98a2e"];
function leafSVG(color) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><path d='M12 2 C18 6 21 12 12 22 C3 12 6 6 12 2Z' fill='${color}' stroke='%233b2a20' stroke-width='1.3'/><path d='M12 4 V21' stroke='%233b2a20' stroke-width='1'/></svg>`;
  return `url("data:image/svg+xml;utf8,${svg.replace(/#/g, "%23").replace("%25233b2a20", "%233b2a20")}")`;
}
function makeLeaf(burst = false) {
  const el = document.createElement("div");
  el.className = "leaf" + (burst ? " burst" : "");
  el.style.left = `${rand(-2, 100)}vw`;
  const size = rand(14, 28);
  el.style.width = el.style.height = `${size}px`;
  el.style.backgroundImage = leafSVG(pick(LEAF_COLORS));
  el.style.setProperty("--dur", `${burst ? rand(4, 7) : rand(12, 22)}s`);
  el.style.setProperty("--delay", `${burst ? rand(0, 0.8) : -rand(0, 20)}s`);
  el.style.setProperty("--sway", `${rand(20, 80)}px`);
  $("leaves").appendChild(el);
  if (burst) setTimeout(() => el.remove(), 8000);
}
for (let i = 0; i < 9; i++) makeLeaf();
function leafBurst(n = 28) { for (let i = 0; i < n; i++) makeLeaf(true); }

/* =========================================================
   DIAL TICKS
   ========================================================= */
(function buildTicks() {
  const g = $("ticks");
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    const long = i % 5 === 0;
    const r1 = 92, r2 = long ? 85 : 88.5;
    const l = document.createElementNS("http://www.w3.org/2000/svg", "line");
    l.setAttribute("x1", 100 + r1 * Math.sin(a)); l.setAttribute("y1", 100 - r1 * Math.cos(a));
    l.setAttribute("x2", 100 + r2 * Math.sin(a)); l.setAttribute("y2", 100 - r2 * Math.cos(a));
    l.setAttribute("stroke-width", long ? 2.4 : 1.2);
    g.appendChild(l);
  }
})();

/* =========================================================
   FRIENDS
   ========================================================= */
const friends = {
  A: {
    el: $("friendA"), mugEl: $("mugA"), arm: $("armA"), hand: $("handA"),
    restArm: $("armA_rest"), restHand: $("handA_rest"),
    shoulder: [588, 470], out: 1, handOffset: [-22, -14],
    restMug: [618, 558], drinkMug: [578, 420], drinkRot: -35,
    otherShoulder: [492, 470], otherBase: [515, 552], otherHand: [515, 552],
    neck: [540, 436], tilt: 0,
    mug: { x: 618, y: 558, r: 0 }, level: 0, busy: false, bubble: $("bubbleA"),
  },
  B: {
    el: $("friendB"), mugEl: $("mugB"), arm: $("armB"), hand: $("handB"),
    restArm: $("armB_rest"), restHand: $("handB_rest"),
    shoulder: [692, 470], out: -1, handOffset: [22, -14],
    restMug: [662, 558], drinkMug: [702, 420], drinkRot: 35,
    otherShoulder: [788, 470], otherBase: [765, 548], otherHand: [765, 548],
    neck: [740, 436], tilt: 0,
    mug: { x: 662, y: 558, r: 0 }, level: 0, busy: false, bubble: $("bubbleB"),
  },
};
Object.values(friends).forEach((f) => (f.heads = f.el.querySelectorAll(".head-tilt")));

function armPath([sx, sy], [hx, hy], out) {
  return `M${sx} ${sy} Q${sx + 18 * out} ${(sy + hy) / 2 + 40} ${hx} ${hy}`;
}
function renderFriend(f) {
  const { x, y, r } = f.mug;
  f.mugEl.setAttribute("transform", `translate(${x} ${y}) rotate(${r})`);
  const rad = (r * Math.PI) / 180, [ox, oy] = f.handOffset;
  const hx = x + ox * Math.cos(rad) - oy * Math.sin(rad);
  const hy = y + ox * Math.sin(rad) + oy * Math.cos(rad);
  f.arm.setAttribute("d", armPath(f.shoulder, [hx, hy], f.out));
  f.hand.setAttribute("cx", hx); f.hand.setAttribute("cy", hy);
  f.restArm.setAttribute("d", armPath(f.otherShoulder, f.otherHand, -f.out));
  f.restHand.setAttribute("cx", f.otherHand[0]); f.restHand.setAttribute("cy", f.otherHand[1]);
  const t = `rotate(${f.tilt.toFixed(2)} ${f.neck[0]} ${f.neck[1]})`;
  f.heads.forEach((h) => h.setAttribute("transform", t));
}

async function moveMug(f, [tx, ty], tr, dur) {
  const { x, y, r } = f.mug;
  await tween(dur, (t) => { f.mug.x = lerp(x, tx, t); f.mug.y = lerp(y, ty, t); f.mug.r = lerp(r, tr, t); });
}

async function sip(f) {
  if (f.busy || f.level <= 0.01) return;
  f.busy = true;
  await moveMug(f, f.drinkMug, f.drinkRot, 950);
  f.el.classList.add("sipping");
  await sleep(1300);
  f.el.classList.remove("sipping");
  f.level = Math.max(0, f.level - rand(0.15, 0.25));
  await moveMug(f, f.restMug, 0, 850);
  if (f.level <= 0.01) f.mugEl.classList.remove("hot");
  f.busy = false;
}

/* page flip for friend A's book */
const bookPage = $("bookPage");
async function flipPage() {
  await tween(700, (t) => {
    const sx = Math.cos(t * Math.PI);
    bookPage.setAttribute("transform", `matrix(${sx} 0 0 1 ${512 * (1 - sx)} 0)`);
  });
  bookPage.removeAttribute("transform");
}

/* pencil + scribbles for friend B */
const pencil = $("pencil"), scribbles = $("scribbles");
let scribblePts = [];
function drawPencil() {
  const [hx, hy] = friends.B.otherHand;
  pencil.setAttribute("transform", `translate(${hx - 6} ${hy + 6}) rotate(-25)`);
}

/* ---------------- speech ---------------- */
const lines = {
  A: [
    "Okay, one more chapter and then pie.",
    "I highlighted everything. Is that a strategy?",
    "Coffee counts as a study supply, right?",
    "Flashcards are my love language.",
    "Wait... this formula finally makes sense!",
    "Quiz me on the next three terms?",
    "Future me is going to be so grateful.",
    "Five more problems. I can do five.",
  ],
  B: [
    "Focus mode: activated.",
    "Read that part again? Slower this time.",
    "We are so getting this done.",
    "This booth is officially our office.",
    "Note to self: start earlier next time.",
    "My notes look like a work of art.",
    "Shh... I'm in the zone.",
    "Color-coding is a study method. Fight me.",
  ],
  serve: ["Two coffees. Bottomless, as always.", "Here you go. Study hard."],
  refill: ["Refill. Don't slow down on me now.", "Fresh pot. Keep going.", "More coffee, more chapters.", "Running low? Not on my watch."],
  empty: ["Hmm... my cup is empty.", "Refill, please?"],
};

const bubbleTimers = new Map();
function say(bubble, text, ms = 3600, friendEl = null) {
  bubble.textContent = text;
  bubble.classList.add("show");
  if (friendEl) friendEl.classList.add("talking");
  clearTimeout(bubbleTimers.get(bubble));
  bubbleTimers.set(bubble, setTimeout(() => bubble.classList.remove("show"), ms));
  if (friendEl) setTimeout(() => friendEl.classList.remove("talking"), Math.min(ms, 1700));
}
function toast(text, ms = 3500) {
  const t = $("toast");
  t.textContent = text; t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), ms);
}

/* =========================================================
   OWNER
   ========================================================= */
const owner = { el: $("owner"), body: document.querySelector(".owner-body"), swing: document.querySelector(".owner-swing"), x: 1080, busy: false };
const door = $("doorPanel"), tray = $("ownerTray"), pot = $("ownerPot"), potTilt = $("potTilt"), stream = $("pourStream"), bubbleO = $("bubbleO");
let served = false;

function renderOwner() { owner.el.setAttribute("transform", `translate(${owner.x} 700)`); }

async function walkTo(x, ms) {
  owner.el.classList.add("walking");
  const from = owner.x;
  await tween(ms, (t, raw) => {
    owner.x = lerp(from, x, t); renderOwner();
    const ph = raw * ms / 450 * Math.PI;
    owner.body.setAttribute("transform", `translate(0 ${-Math.abs(Math.sin(ph)) * 5})`);
    owner.swing.setAttribute("transform", `rotate(${Math.sin(ph) * 10} 44 -236)`);
  });
  owner.body.removeAttribute("transform"); owner.swing.removeAttribute("transform");
  owner.el.classList.remove("walking");
}
async function enter() {
  door.classList.add("open");
  await sleep(300);
  owner.x = 1080; renderOwner();
  await tween(300, (t) => owner.el.setAttribute("opacity", t));
}
async function leave() {
  await walkTo(1080, 1500);
  await tween(300, (t) => owner.el.setAttribute("opacity", 1 - t));
  door.classList.remove("open");
}

async function pourInto(f, ctrl) {
  const [mx, my] = f.restMug;
  const d = `M${owner.x - 153} 524 Q${ctrl[0]} ${ctrl[1]} ${mx} ${my - 26}`;
  stream.setAttribute("d", d);
  const len = stream.getTotalLength();
  stream.style.strokeDasharray = len; stream.style.strokeDashoffset = len;
  stream.setAttribute("opacity", 1);
  await tween(500, (t) => (stream.style.strokeDashoffset = len * (1 - t)));
  chime([620, 700, 660], 0.09, 0.05);
  await sleep(700);
  await tween(300, (t) => (stream.style.strokeDashoffset = -len * t));
  stream.setAttribute("opacity", 0);
  f.level = 1; f.mugEl.classList.add("hot");
}

async function serveCoffee() {
  if (owner.busy) return;
  owner.busy = true;
  tray.style.display = ""; pot.style.display = "none";
  await enter();
  await walkTo(930, 1600);
  say(bubbleO, pick(lines.serve), 3000);
  await sleep(700);
  tray.style.display = "none";
  for (const f of Object.values(friends)) {
    f.mug.x = f.restMug[0]; f.mug.y = f.restMug[1] - 30; f.mug.r = 0;
    f.mugEl.setAttribute("opacity", 1);
    const sy = f.mug.y;
    await tween(380, (t) => (f.mug.y = lerp(sy, f.restMug[1], t)), (t) => 1 - Math.pow(1 - t, 3));
    f.level = 1; f.mugEl.classList.add("hot");
    chime([1500], 0, 0.08);
  }
  served = true;
  await sleep(600);
  say(friends.A.bubble, "You're the best!", 2200, friends.A.el);
  await sleep(400);
  await leave();
  tray.style.display = "";
  owner.busy = false;
}

async function refillCoffee() {
  if (owner.busy) return;
  owner.busy = true;
  tray.style.display = "none"; pot.style.display = "";
  await enter();
  await walkTo(930, 1600);
  say(bubbleO, pick(lines.refill), 3000);
  potTilt.setAttribute("transform", "rotate(-40 -94 -174)");
  await sleep(350);
  await pourInto(friends.B, [720, 470]);
  await pourInto(friends.A, [700, 455]);
  potTilt.removeAttribute("transform");
  await sleep(500);
  await leave();
  pot.style.display = "none"; tray.style.display = "";
  owner.busy = false;
}

async function orderUp() {
  while (owner.busy) await sleep(300);
  owner.busy = true;
  tray.style.display = "none"; pot.style.display = "none";
  await enter();
  await walkTo(1010, 700);
  say(bubbleO, "Order up! Great session. Take a break.", 4500);
  await sleep(1200);
  say(friends.A.bubble, "We did it!", 3000, friends.A.el);
  await sleep(600);
  say(friends.B.bubble, "Pie break. Now.", 3000, friends.B.el);
  await sleep(2600);
  await leave();
  tray.style.display = "";
  owner.busy = false;
}

/* =========================================================
   TIMER
   ========================================================= */
const MIN = 5, MAX = 480, STEP = 5, RING = 502.65;
let durationMin = clamp(store.get("bottomlessCup.duration", 25), MIN, MAX);
let remainingMs = durationMin * 60000;
let endAt = 0;
let state = "idle"; // idle | running | paused | done

function fmt(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const p = (n) => String(n).padStart(2, "0");
  return h ? `${h}:${p(m)}:${p(sec)}` : `${p(m)}:${p(sec)}`;
}
function minsLabel(m) {
  const h = Math.floor(m / 60), r = m % 60;
  return h ? `${h} h${r ? ` ${r} min` : ""}` : `${m} min`;
}

function updateDisplay() {
  const txt = fmt(remainingMs);
  const big = $("bigTime");
  big.textContent = txt;
  big.style.fontSize = txt.length > 5 ? "3.4cqw" : "";
  document.title = state === "running" ? `${txt} · Studying` : "The Bottomless Cup · Study Diner";
  $("stateLabel").textContent = { idle: "ready?", running: "focusing...", paused: "paused", done: "done! ✓" }[state];
  const canEdit = state === "idle" || state === "done";
  $("minusBtn").disabled = !canEdit || durationMin <= MIN;
  $("plusBtn").disabled = !canEdit || durationMin >= MAX;
  const sb = $("startBtn");
  sb.textContent = state === "running" ? "❚❚" : "▶";
  sb.setAttribute("aria-label", state === "running" ? "Pause" : "Start");
  sb.classList.toggle("running", state === "running");
  $("rangeNote").textContent = canEdit ? `${minsLabel(durationMin)} · tap − / +` : state === "paused" ? "paused · ▶ to resume" : `${minsLabel(durationMin)} session`;
}
function updateRing() {
  const frac = clamp(remainingMs / (durationMin * 60000), 0, 1);
  $("dialRing").setAttribute("stroke-dashoffset", (RING * (1 - frac)).toFixed(2));
}

function setDuration(min) {
  durationMin = clamp(min, MIN, MAX);
  store.set("bottomlessCup.duration", durationMin);
  remainingMs = durationMin * 60000;
  if (state === "done") state = "idle";
  const t = $("timer"); t.classList.remove("bump"); void t.offsetWidth; t.classList.add("bump");
  updateDisplay(); updateRing();
}

// hold + / − to change quickly
function holdRepeat(btn, delta) {
  let timer, interval;
  const stop = () => { clearTimeout(timer); clearInterval(interval); };
  btn.addEventListener("pointerdown", () => {
    if (btn.disabled) return;
    setDuration(durationMin + delta);
    timer = setTimeout(() => (interval = setInterval(() => setDuration(durationMin + delta), 90)), 450);
  });
  ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => btn.addEventListener(ev, stop));
}
holdRepeat($("minusBtn"), -STEP);
holdRepeat($("plusBtn"), STEP);

$("startBtn").onclick = () => {
  if (state === "running") {
    remainingMs = endAt - Date.now();
    state = "paused";
    say(friends.B.bubble, "Quick pause. Stretch!", 2500, friends.B.el);
  } else {
    if (state === "done") remainingMs = durationMin * 60000;
    endAt = Date.now() + remainingMs;
    state = "running";
    scheduleNext(true);
    if (!served) serveCoffee();
  }
  updateDisplay();
};
$("resetBtn").onclick = () => { state = "idle"; remainingMs = durationMin * 60000; updateDisplay(); updateRing(); };

function finish() {
  state = "done"; remainingMs = 0;
  updateDisplay(); updateRing();
  chime([784, 988, 1319], 0.2);
  toast("🔔 Order up! Study session complete");
  leafBurst();
  orderUp();
}

setInterval(() => {
  if (state !== "running") return;
  remainingMs = endAt - Date.now();
  if (remainingMs <= 0) finish(); else updateDisplay();
}, 250);

/* ---------------- study-life loop ---------------- */
let nextChat = 0, nextSip = 0, nextFlip = 0, chatTurn = "A";
function scheduleNext(initial = false) {
  const now = Date.now();
  nextChat = now + (initial ? rand(6000, 9000) : rand(9000, 16000));
  nextSip = now + (initial ? rand(8000, 11000) : rand(14000, 24000));
  nextFlip = now + rand(10000, 18000);
}

setInterval(() => {
  if (state !== "running" || owner.busy || !served) return;
  const now = Date.now(), A = friends.A, B = friends.B;
  if (A.level <= 0.01 && B.level <= 0.01 && !A.busy && !B.busy) {
    say(A.bubble, pick(lines.empty), 2500, A.el);
    setTimeout(refillCoffee, 1200);
    nextSip = now + 15000;
    return;
  }
  if (now > nextSip) {
    const c = [A, B].filter((f) => !f.busy && f.level > 0.01);
    if (c.length) sip(pick(c));
    nextSip = now + rand(9000, 18000);
  }
  if (now > nextChat) {
    const f = friends[chatTurn];
    if (!f.busy) { say(f.bubble, pick(lines[chatTurn]), 3600, f.el); chatTurn = chatTurn === "A" ? "B" : "A"; }
    nextChat = now + rand(9000, 16000);
  }
  if (now > nextFlip) { flipPage(); nextFlip = now + rand(14000, 26000); }
}, 500);

/* per-frame animation: ring, head tilts, writing */
let writeX = 0;
function frame(now) {
  const t = now / 1000;
  const A = friends.A, B = friends.B;
  const studying = state === "running";

  if (studying) remainingMs = Math.max(0, endAt - Date.now());
  updateRing();

  // gentle head tilts (more while studying)
  A.tilt = Math.sin(t * 0.8) * (studying ? 3 : 1.4) + (A.el.classList.contains("talking") ? Math.sin(t * 6) * 1.5 : 0);
  B.tilt = Math.sin(t * 0.65 + 1.3) * (studying ? 3.5 : 1.4) + (B.el.classList.contains("talking") ? Math.sin(t * 6) * 1.5 : 0);

  // friend B writes in her notebook while studying
  if (studying) {
    writeX = (writeX + 0.25) % 60;
    const px = B.otherBase[0] - 30 + writeX + Math.sin(t * 22) * 2;
    const py = B.otherBase[1] + Math.cos(t * 17) * 2.2;
    B.otherHand = [px, py];
    scribblePts.push(`${(px - 6).toFixed(1)},${(py + 6).toFixed(1)}`);
    if (scribblePts.length > 240 || writeX < 0.3) scribblePts = [];
    scribbles.setAttribute("d", scribblePts.length > 1 ? "M" + scribblePts.join(" L") : "");
  } else {
    B.otherHand = [lerp(B.otherHand[0], B.otherBase[0], 0.1), lerp(B.otherHand[1], B.otherBase[1], 0.1)];
  }
  // friend A taps her book
  A.otherHand = [A.otherBase[0], A.otherBase[1] - (studying ? Math.max(0, Math.sin(t * 2.2)) * 3 : 0)];

  renderFriend(A); renderFriend(B); drawPencil();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/* =========================================================
   TO-DO (order pad)
   ========================================================= */
const EMOJIS = ["📚", "✏️", "💻", "🧪", "📝", "🧹", "🧺", "🍳", "🛒", "📞", "🏃‍♀️", "🎧", "💊", "🌱", "☕"];
const COLORS = ["#e9a23b", "#c4553a", "#5f9c9a", "#8aa66f", "#a99cc9", "#e79bb0"];
let selEmoji = EMOJIS[0], selColor = COLORS[0];
let tasks = store.get("bottomlessCup.tasks", []);

const today = new Date().toDateString();
let doneInfo = store.get("bottomlessCup.done", { date: today, count: 0 });
if (doneInfo.date !== today) doneInfo = { date: today, count: 0 };

function buildPickers() {
  const er = $("emojiRow");
  EMOJIS.forEach((e) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = e; b.setAttribute("aria-label", `Icon ${e}`);
    if (e === selEmoji) b.classList.add("sel");
    b.onclick = () => { selEmoji = e; [...er.children].forEach((c) => c.classList.toggle("sel", c === b)); };
    er.appendChild(b);
  });
  const cr = $("colorRow");
  COLORS.forEach((c) => {
    const b = document.createElement("button");
    b.type = "button"; b.style.background = c; b.setAttribute("aria-label", `Color ${c}`);
    if (c === selColor) b.classList.add("sel");
    b.onclick = () => { selColor = c; [...cr.children].forEach((x) => x.classList.toggle("sel", x === b)); };
    cr.appendChild(b);
  });
}
const save = () => store.set("bottomlessCup.tasks", tasks);
const shortMins = (m) => { const h = Math.floor(m / 60), r = m % 60; return h ? `${h}h${r ? ` ${r}m` : ""}` : `${m}m`; };

function renderTasks() {
  const list = $("todoList");
  list.innerHTML = "";
  tasks.forEach((t) => {
    const li = document.createElement("li");
    li.className = "todo-item";
    li.style.setProperty("--c", t.color);
    li.innerHTML = `<button class="check" aria-label="Mark done"></button><span class="emo">${t.emoji}</span><span class="name"></span><span class="dur">${shortMins(t.mins)}</span><button class="focus" title="Set timer to this task">▶</button>`;
    li.querySelector(".name").textContent = t.name;
    li.querySelector(".check").onclick = () => completeTask(t.id, li);
    li.querySelector(".focus").onclick = () => focusTask(t);
    list.appendChild(li);
  });
  $("emptyMsg").hidden = tasks.length > 0;
  $("ticketCount").textContent = tasks.length > 9 ? "9+" : tasks.length;
  $("ticketBadge").style.display = tasks.length ? "" : "none";
  const total = tasks.reduce((s, t) => s + t.mins, 0);
  $("padSum").textContent = tasks.length ? `${tasks.length} order${tasks.length > 1 ? "s" : ""} · about ${shortMins(total)} of work` : "";
  $("pillText").textContent = tasks.length ? `To-do · ${tasks.length}` : "To-do";
  $("doneStamp").textContent = `☕ ${doneInfo.count} done today`;
}

function completeTask(id, li) {
  li.classList.add("done");
  chime([1046], 0, 0.15);
  setTimeout(() => li.classList.add("leaving"), 350);
  setTimeout(() => {
    tasks = tasks.filter((t) => t.id !== id);
    doneInfo.count += 1;
    store.set("bottomlessCup.done", doneInfo);
    if ($("taskChip").dataset.id == id) $("taskChip").textContent = "";
    save(); renderTasks();
  }, 900);
}

function focusTask(t) {
  if (state === "running" || state === "paused") { toast("Finish or reset the timer first ☕", 2500); return; }
  setDuration(t.mins);
  $("taskChip").textContent = `${t.emoji} ${t.name}`;
  $("taskChip").dataset.id = t.id;
  closeTodo();
}

$("todoForm").onsubmit = (e) => {
  e.preventDefault();
  const name = $("taskInput").value.trim();
  if (!name) return;
  const mins = clamp(parseInt($("taskMins").value, 10) || 25, MIN, MAX);
  tasks.push({ id: Date.now() + Math.random(), name, mins, emoji: selEmoji, color: selColor });
  save(); renderTasks();
  $("taskInput").value = ""; $("taskInput").focus();
};

function openTodo() { $("todoModal").hidden = false; setTimeout(() => $("taskInput").focus(), 50); }
function closeTodo() { $("todoModal").hidden = true; }
$("todoTicket").addEventListener("click", openTodo);
$("todoTicket").addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openTodo(); } });
$("openTodoBtn").onclick = openTodo;
$("closeTodoBtn").onclick = closeTodo;
$("todoModal").addEventListener("click", (e) => { if (e.target.id === "todoModal") closeTodo(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeTodo(); });

/* init */
buildPickers(); renderTasks(); renderOwner(); updateDisplay(); updateRing();
