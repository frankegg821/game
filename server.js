const express = require("express");
const http = require("http");
const path = require("path");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;

app.use(express.static(__dirname));
app.get("/", (_, res) => res.sendFile(path.join(__dirname, "index.html")));
app.get("/health", (_, res) => res.json({ ok: true }));

const MAX = 8, MAP = { w: 1000, h: 620 }, XP_BASE = 100;
const OBSTACLES = [
  { x: 110, y: 120, r: 52 },
  { x: 850, y: 115, r: 45 },
  { x: 170, y: 500, r: 48 },
  { x: 820, y: 500, r: 58 },
  { x: 500, y: 300, r: 34 }
];

const classes = {
  "戰士": { hp: 155, atk: 20, def: 14, speed: 190, skills: ["重擊", "防禦姿態"] },
  "法師": { hp: 105, atk: 27, def: 7, speed: 180, skills: ["奧術飛彈", "元素爆發"] },
  "刺客": { hp: 115, atk: 23, def: 8, speed: 225, skills: ["影襲", "疾步"] },
  "聖騎士": { hp: 150, atk: 18, def: 17, speed: 170, skills: ["聖光打擊", "守護祝福"] },
  "遊俠": { hp: 120, atk: 22, def: 9, speed: 205, skills: ["穿透箭", "陷阱"] },
  "召喚師": { hp: 112, atk: 19, def: 9, speed: 180, skills: ["召喚魔物", "暗蝕"] }
};

const elements = ["火", "水", "木", "雷", "冰", "暗"];
const elColorFor = e => ({ 火: "#ff704d", 水: "#53b8ff", 木: "#6dca7a", 雷: "#f2d15b", 冰: "#9ce8ff", 暗: "#c18bff" }[e] || "#e8d8ff");

const skillDefs = {
  "重擊": { cd: 5, range: 115, mul: 1.8, kind: "damage", desc: "近距離重擊" },
  "防禦姿態": { cd: 12, range: 0, mul: 0, kind: "shield", desc: "短暫減傷" },
  "奧術飛彈": { cd: 4, range: 230, mul: 1.45, kind: "damage", desc: "遠距離魔法" },
  "元素爆發": { cd: 11, range: 180, mul: 2.0, kind: "damage", desc: "範圍元素爆發" },
  "影襲": { cd: 6, range: 140, mul: 1.9, kind: "damage", desc: "快速突襲" },
  "疾步": { cd: 9, range: 0, mul: 0, kind: "dash", desc: "短距離衝刺" },
  "聖光打擊": { cd: 6, range: 135, mul: 1.5, kind: "damage", desc: "神聖攻擊" },
  "守護祝福": { cd: 14, range: 0, mul: 0, kind: "heal", desc: "恢復生命" },
  "穿透箭": { cd: 4, range: 260, mul: 1.5, kind: "damage", desc: "遠距離箭矢" },
  "陷阱": { cd: 12, range: 150, mul: 1.2, kind: "damage", desc: "設置元素陷阱" },
  "召喚魔物": { cd: 14, range: 0, mul: 0, kind: "summon", desc: "召喚短暫協助的幻獸" },
  "暗蝕": { cd: 8, range: 210, mul: 1.7, kind: "damage", desc: "暗影侵蝕" },
  "火焰斬": { cd: 6, range: 150, mul: 1.8, kind: "damage", element: "火" },
  "水刃": { cd: 5, range: 210, mul: 1.5, kind: "damage", element: "水" },
  "藤蔓束縛": { cd: 10, range: 190, mul: 1.3, kind: "damage", element: "木" },
  "雷電突襲": { cd: 7, range: 165, mul: 1.9, kind: "damage", element: "雷" },
  "冰霜牢籠": { cd: 10, range: 190, mul: 1.4, kind: "damage", element: "冰" },
  "暗影爆裂": { cd: 8, range: 210, mul: 1.8, kind: "damage", element: "暗" },
  "生命汲取": { cd: 12, range: 180, mul: 1.25, kind: "drain", element: "暗" },
  "護盾術": { cd: 13, range: 0, mul: 0, kind: "shield" },
  "疾風步": { cd: 9, range: 0, mul: 0, kind: "dash" },
  "隕石術": { cd: 15, range: 250, mul: 2.3, kind: "damage", element: "火" },
  "寒冰箭": { cd: 6, range: 230, mul: 1.6, kind: "damage", element: "冰" },
  "召喚幻獸": { cd: 16, range: 0, mul: 0, kind: "summon" },
  "破甲重擊": { cd: 9, range: 140, mul: 2.0, kind: "damage" },
  "治療之光": { cd: 12, range: 0, mul: 0, kind: "heal" },
  "毒藤箭": { cd: 8, range: 220, mul: 1.7, kind: "damage", element: "木" },
  "雷鳴護體": { cd: 14, range: 0, mul: 0, kind: "shield" }
};

const evolutionNames = {
  "戰士": ["狂戰士", "火焰鬥士", "冰霜騎士", "暗影戰士"],
  "法師": ["元素術士", "雷霆法師", "冰咒師", "暗影巫師"],
  "刺客": ["影刃", "毒刃刺客", "雷影遊俠"],
  "聖騎士": ["神聖守衛", "冰誓騎士", "烈陽騎士"],
  "遊俠": ["風行者", "荊棘獵手", "雷弦射手"],
  "召喚師": ["幻獸使", "亡靈召喚師", "元素召喚師"]
};

const rooms = new Map(), socketRoom = new Map();
const rand = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const xpNeed = l => XP_BASE + (l - 1) * 50;
function newId() { return Math.random().toString(36).slice(2, 9); }

function safePoint(r) {
  for (let i = 0; i < 60; i++) {
    const x = clamp(40 + Math.random() * (MAP.w - 80), r + 10, MAP.w - r - 10);
    const y = clamp(40 + Math.random() * (MAP.h - 80), r + 10, MAP.h - r - 10);
    if (!OBSTACLES.some(o => Math.hypot(x - o.x, y - o.y) < o.r + r + 16)) {
      return { x, y };
    }
  }
  return { x: MAP.w / 2, y: 60 };
}

function moveCircle(ent, dx, dy, r, others) {
  ent.x = clamp(ent.x + dx, r, MAP.w - r);
  ent.y = clamp(ent.y + dy, r, MAP.h - r);
  for (const o of OBSTACLES) {
    const d = Math.hypot(ent.x - o.x, ent.y - o.y);
    const minD = r + o.r;
    if (d < minD) {
      const ang = d > 0.001 ? Math.atan2(ent.y - o.y, ent.x - o.x) : Math.random() * Math.PI * 2;
      ent.x = clamp(o.x + Math.cos(ang) * minD, r, MAP.w - r);
      ent.y = clamp(o.y + Math.sin(ang) * minD, r, MAP.h - r);
    }
  }
  for (const other of others) {
    if (!other.alive || other.id === ent.id) continue;
    const d = Math.hypot(ent.x - other.x, ent.y - other.y);
    const minD = r + (other.radius || 16);
    if (d < minD && d > 0.001) {
      const push = (minD - d) * 0.5;
      const nx = (ent.x - other.x) / d;
      const ny = (ent.y - other.y) / d;
      ent.x = clamp(ent.x + nx * push, r, MAP.w - r);
      ent.y = clamp(ent.y + ny * push, r, MAP.h - r);
    }
  }
}

function segmentDistance(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1, vy = y2 - y1;
  const len2 = vx * vx + vy * vy;
  if (len2 === 0) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * vx + (py - y1) * vy) / len2, 0, 1);
  return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
}

function addFx(r, fx) {
  r.effects.push({ id: newId(), at: Date.now(), ...fx });
  if (r.effects.length > 60) r.effects = r.effects.slice(-40);
}

function makeActor(id, name, job, isAI, team, room) {
  const c = classes[job], spawn = safePoint(18);
  return {
    id, name, job, level: 1, xp: 0, hp: c.hp, maxHp: c.hp, atk: c.atk, def: c.def, speed: c.speed,
    element: null, skills: [...c.skills], cooldowns: {}, shieldUntil: 0, alive: true, isAI, team,
    x: spawn.x, y: spawn.y, moveTarget: null, radius: 16,
    lastBasic: 0, lastMove: Date.now(), room, respawnAt: 0
  };
}

function roomFor(socketId) { const id = socketRoom.get(socketId); return id ? rooms.get(id) : null; }

function publicActor(p) {
  return {
    id: p.id, name: p.name, job: p.job, level: p.level, xp: p.xp, nextXp: xpNeed(p.level),
    hp: p.hp, maxHp: p.maxHp, atk: p.atk, def: p.def, speed: p.speed, element: p.element, skills: p.skills,
    cooldowns: p.cooldowns, alive: p.alive, isAI: p.isAI, team: p.team, x: p.x, y: p.y, shielded: p.shieldUntil > Date.now()
  };
}

function snapshot(r) {
  return {
    id: r.id, mode: r.mode, status: r.status, players: [...r.actors.values()].map(publicActor),
    monsters: [...r.monsters.values()].map(m => ({ ...m })), projectiles: r.projectiles.map(q => ({ ...q })),
    events: r.events.slice(-18), effects: r.effects.filter(f => Date.now() - f.at < 1200), nextEvolutionAt: r.nextEvolutionAt,
    serverTime: Date.now(), winner: r.winner, remaining: r.status === "active" ? Math.max(0, Math.ceil((r.endsAt - Date.now()) / 1000)) : 0
  };
}

function emitRoom(r) { io.to(r.id).emit("state", snapshot(r)); }
function event(r, text, type = "info") { r.events.push({ text, type, at: Date.now() }); r.events = r.events.slice(-30); io.to(r.id).emit("feed", { text, type }); }

function awardXP(r, p, n) {
  if (!p.alive) return;
  p.xp += n;
  while (p.xp >= xpNeed(p.level)) {
    p.xp -= xpNeed(p.level); p.level++; p.maxHp += 22; p.hp = Math.min(p.maxHp, p.hp + 22); p.atk += 5;
    event(r, `${p.name} 升到 LV.${p.level}！生命上限 +22、生命恢復 22、攻擊 +5。`, "level");
  }
}

function elementMultiplier(attacker, target, skillElement) {
  const a = skillElement || attacker.element, b = target.element;
  if (!a || !b) return 1;
  const beats = { 火: ["木", "冰"], 水: ["火"], 木: ["水"], 雷: ["水"], 冰: ["雷"], 暗: ["光"] };
  if ((beats[a] || []).includes(b)) return 1.5;
  if ((beats[b] || []).includes(a)) return 0.75;
  return 1;
}

function damage(r, attacker, target, base, el) {
  let d = Math.max(1, Math.round(base * elementMultiplier(attacker, target, el) - target.def * 0.38));
  if (target.shieldUntil > Date.now()) d = Math.ceil(d * 0.45);
  target.hp -= d;
  if (target.hp <= 0) { target.hp = 0; target.alive = false; target.respawnAt = Date.now() + 9000; }
  return d;
}

function spawnMonster(r) {
  const types = [["森林史萊姆", 75, 10, 25], ["熔岩狼", 110, 16, 40], ["冰原巨獸", 190, 22, 70], ["暗影魔像", 260, 27, 100]];
  const t = rand(types), id = "mob-" + newId(), spawn = safePoint(20);
  r.monsters.set(id, { id, name: t[0], hp: t[1], maxHp: t[1], atk: t[2], xp: t[3], x: spawn.x, y: spawn.y, alive: true, respawnAt: 0, lastAttack: 0, element: rand(elements), radius: 18 });
}

function spawnMonsters(r) { while (r.monsters.size < 7) spawnMonster(r); }

function fillAI(r) {
  const count = [...r.actors.values()].length;
  for (let i = count; i < MAX; i++) {
    const id = "ai-" + newId(), job = rand(Object.keys(classes));
    const team = r.mode === "pvp" ? "B" : "A";
    const p = makeActor(id, `AI-${i + 1}`, job, true, team, r.id); r.actors.set(id, p);
  }
}

function createRoom(mode) {
  const id = "room-" + newId();
  const r = {
    id, mode, status: "active", actors: new Map(), monsters: new Map(), events: [], effects: [], projectiles: [], createdAt: Date.now(),
    endsAt: Date.now() + 300000, nextEvolutionAt: 0, evolutionTimer: null, loop: null, winner: null
  };
  rooms.set(id, r); spawnMonsters(r); return r;
}

function scheduleEvolution(r) {
  clearTimeout(r.evolutionTimer);
  const delay = 1000 + Math.floor(Math.random() * 59001);
  r.nextEvolutionAt = Date.now() + delay;
  r.evolutionTimer = setTimeout(() => {
    if (!rooms.has(r.id) || r.status !== "active") return;
    for (const p of r.actors.values()) if (p.alive) evolve(r, p);
    event(r, "混沌潮汐發生！所有存活角色完成一次隨機進化。", "evolution");
    emitRoom(r); scheduleEvolution(r);
  }, delay);
}

function evolve(r, p) {
  const old = p.job;
  if (Math.random() < 0.28) p.job = rand(evolutionNames[old] || ["混沌進化者"]);
  if (Math.random() < 0.68) p.element = rand(elements);
  else if (Math.random() < 0.22) p.element = null;
  const hpChange = Math.floor(Math.random() * 31) - 10;
  p.maxHp = Math.max(55, p.maxHp + hpChange); p.hp = clamp(p.hp + hpChange, 1, p.maxHp);
  p.atk = Math.max(5, p.atk + Math.floor(Math.random() * 11) - 4);
  const roll = Math.random(), skill = rand(Object.keys(skillDefs));
  if (roll < 0.52) {
    if (!p.skills.includes(skill)) {
      if (p.skills.length < 4) p.skills.push(skill);
      else p.skills[Math.floor(Math.random() * 4)] = skill;
    }
  } else if (roll < 0.76 && p.skills.length > 1) {
    p.skills.splice(Math.floor(Math.random() * p.skills.length), 1);
  } else if (p.skills.length) {
    const i = Math.floor(Math.random() * p.skills.length);
    p.skills[i] = p.skills[i].replace("・強化", "") + "・強化";
  }
  p.skills = p.skills.slice(0, 4);
  event(r, `${p.name} 進化：${old} → ${p.job}｜${p.element || "無屬性"}｜技能 ${p.skills.join("、")}`, "evolution");
}

function endRoom(r, winner) {
  if (r.status !== "active") return;
  r.status = "ended"; r.winner = winner; clearTimeout(r.evolutionTimer); clearInterval(r.loop);
  event(r, winner ? `戰局結束，勝利隊伍：${winner}！` : "時間到，戰局結束！", "winner");
  emitRoom(r);
  setTimeout(() => {
    for (const [sid, rid] of socketRoom) if (rid === r.id) { const s = io.sockets.sockets.get(sid); if (s) s.leave(r.id); socketRoom.delete(sid); }
    rooms.delete(r.id);
  }, 60000);
}

function checkWin(r) {
  if (r.status !== "active") return;
  if (r.mode === "pvp") {
    const aliveTeams = new Set([...r.actors.values()].filter(p => p.alive && !p.isAI).map(p => p.team));
    const allTeams = new Set([...r.actors.values()].filter(p => !p.isAI).map(p => p.team));
    if (allTeams.size >= 2 && aliveTeams.size <= 1) endRoom(r, aliveTeams.size ? [...aliveTeams][0] : "無人");
  } else {
    const humans = [...r.actors.values()].filter(p => !p.isAI);
    if (humans.length && humans.every(p => !p.alive)) endRoom(r, "怪物");
  }
  if (Date.now() >= r.endsAt && r.status === "active") {
    const score = {};
    for (const p of r.actors.values()) if (!p.isAI && p.alive) score[p.team] = (score[p.team] || 0) + p.level * 100 + p.hp;
    const winner = Object.entries(score).sort((a, b) => b[1] - a[1])[0]?.[0] || "無人";
    endRoom(r, winner);
  }
}

function startRoomLoop(r) {
  if (r.loop) return;
  scheduleEvolution(r);
  r.loop = setInterval(() => {
    if (r.status !== "active") return;
    const now = Date.now();
    for (let i = r.projectiles.length - 1; i >= 0; i--) {
      const q = r.projectiles[i], dt = Math.min(0.25, (now - q.lastAt) / 1000); q.lastAt = now;
      const ox = q.x, oy = q.y, step = Math.min(q.speed * dt, Math.hypot(q.tx - q.x, q.ty - q.y));
      const vx = q.tx - q.x, vy = q.ty - q.y, len = Math.hypot(vx, vy) || 1; q.x += vx / len * step; q.y += vy / len * step;
      let hitTarget = null;
      const candidates = (r.mode === "pve" ? [...r.monsters.values()] : [...r.actors.values()]).filter(t => t.alive && t.id !== q.ownerId && !(r.mode === "pvp" && t.team === q.team));
      for (const t of candidates) { if (segmentDistance(t.x, t.y, ox, oy, q.x, q.y) < (t.radius || 18) + q.radius) { hitTarget = t; break; } }
      const rock = OBSTACLES.some(o => segmentDistance(o.x, o.y, ox, oy, q.x, q.y) < o.r + q.radius);
      if (rock) { addFx(r, { kind: "impact", x: q.x, y: q.y, color: q.color, radius: 20 }); r.projectiles.splice(i, 1); continue; }
      if (hitTarget) {
        const hit = damage(r, { element: q.element }, hitTarget, q.base, q.element);
        if (q.kind === "drain") { const owner = r.actors.get(q.ownerId); if (owner) owner.hp = Math.min(owner.maxHp, owner.hp + Math.ceil(hit * 0.4)); }
        addFx(r, { kind: "impact", x: hitTarget.x, y: hitTarget.y, color: q.color, radius: 34 });
        event(r, `${q.ownerName} 的 ${q.skill} 命中 ${hitTarget.name}，造成 ${hit} 傷害。`, "combat");
        if (hitTarget.hp <= 0) {
          hitTarget.hp = 0; hitTarget.alive = false; hitTarget.respawnAt = now + (hitTarget.id.startsWith("mob-") ? 7000 : 9000);
          const owner = r.actors.get(q.ownerId); if (owner) { awardXP(r, owner, hitTarget.id.startsWith("mob-") ? hitTarget.xp : 80); }
        }
        r.projectiles.splice(i, 1);
      } else if (step < 1 || now - q.createdAt > 2500) { addFx(r, { kind: "impact", x: q.x, y: q.y, color: q.color, radius: 20 }); r.projectiles.splice(i, 1); }
    }
    for (const p of r.actors.values()) if (!p.isAI && p.alive && p.moveTarget) {
      const dx = p.moveTarget.x - p.x, dy = p.moveTarget.y - p.y, d = Math.hypot(dx, dy);
      if (d < 4) p.moveTarget = null;
      else moveCircle(p, dx / d * Math.min(d, p.speed * 0.25), dy / d * Math.min(d, p.speed * 0.25), 16, [...r.actors.values(), ...r.monsters.values()]);
    }
    for (const m of r.monsters.values()) {
      if (!m.alive) { if (now >= m.respawnAt) { m.alive = true; m.hp = m.maxHp; const spawn = safePoint(20); m.x = spawn.x; m.y = spawn.y; } continue; }
      const targets = [...r.actors.values()].filter(p => p.alive);
      if (!targets.length) continue;
      const t = targets.sort((a, b) => dist(m, a) - dist(m, b))[0], d = dist(m, t);
      if (d > 30) moveCircle(m, (t.x - m.x) / (d || 1) * 2.6, (t.y - m.y) / (d || 1) * 2.6, 18, [...r.actors.values(), ...r.monsters.values()]);
      if (d < 52 && now - m.lastAttack > 1500) {
        m.lastAttack = now; const hit = Math.max(1, m.atk - t.def * 0.35); t.hp -= hit;
        if (t.hp <= 0) { t.hp = 0; t.alive = false; t.respawnAt = now + 9000; event(r, `${t.name} 被 ${m.name} 擊倒！`, "combat"); }
      }
    }
    for (const p of r.actors.values()) {
      if (!p.isAI || !p.alive) continue;
      let target;
      if (r.mode === "pve") target = [...r.monsters.values()].filter(m => m.alive).sort((a, b) => dist(p, a) - dist(p, b))[0];
      else target = [...r.actors.values()].filter(q => q.alive && q.team !== p.team).sort((a, b) => dist(p, a) - dist(p, b))[0];
      if (!target) continue;
      const d = dist(p, target);
      if (d > 42) moveCircle(p, (target.x - p.x) / (d || 1) * p.speed * 0.035, (target.y - p.y) / (d || 1) * p.speed * 0.035, 16, [...r.actors.values(), ...r.monsters.values()]);
      if (d < 115 && now - p.lastBasic > 1250) {
        p.lastBasic = now;
        const hit = damage(r, p, target, p.atk, p.element);
        if (target.hp <= 0) {
          target.alive = false; target.hp = 0;
          if (target.id.startsWith("mob-")) { target.respawnAt = now + 7000; awardXP(r, p, target.xp); event(r, `${p.name} 擊敗 ${target.name}，獲得 ${target.xp} XP。`, "combat"); }
          else awardXP(r, p, 80);
        }
      }
    }
    for (const p of r.actors.values()) if (!p.alive && p.respawnAt && now >= p.respawnAt && r.status === "active") {
      p.alive = true; p.hp = Math.ceil(p.maxHp * 0.55); const spawn = safePoint(18); p.x = spawn.x; p.y = spawn.y; p.moveTarget = null; p.respawnAt = 0;
      event(r, `${p.name} 已重新加入戰場。`, "info");
    }
    checkWin(r); emitRoom(r);
  }, 250);
}

function joinRoom(socket, data) {
  const mode = data.mode === "pvp" ? "pvp" : "pve";
  let r = [...rooms.values()].find(x => x.mode === mode && x.status === "active" && [...x.actors.values()].filter(p => !p.isAI).length < MAX);
  if (!r) r = createRoom(mode);
  const ai = [...r.actors.values()].find(p => p.isAI);
  if (ai) r.actors.delete(ai.id);
  const job = classes[data.job] ? data.job : "戰士", name = String(data.name || "冒險者").slice(0, 12);
  const team = mode === "pvp" ? (Math.random() < 0.5 ? "A" : "B") : "A";
  const p = makeActor(socket.id, name, job, false, team, r.id);
  r.actors.set(socket.id, p); socket.join(r.id); socketRoom.set(socket.id, r.id);
  fillAI(r); startRoomLoop(r);
  event(r, `${name} 加入 ${mode === "pvp" ? "PVP 對戰" : "PVE 冒險"} 房間。`);
  socket.emit("joined", { roomId: r.id, mode }); emitRoom(r);
}

io.on("connection", socket => {
  socket.on("join", data => { if (socketRoom.has(socket.id)) return; joinRoom(socket, data || {}); });
  socket.on("move", pos => {
    const r = roomFor(socket.id), p = r?.actors.get(socket.id); if (!p || !p.alive || r.status !== "active") return;
    const x = clamp(Number(pos.x) || p.x, 16, MAP.w - 16), y = clamp(Number(pos.y) || p.y, 16, MAP.h - 16);
    p.moveTarget = { x, y };
  });
  socket.on("attack", targetId => {
    const r = roomFor(socket.id), p = r?.actors.get(socket.id); if (!r || !p || !p.alive || r.status !== "active") return;
    const target = r.actors.get(targetId) || r.monsters.get(targetId); if (!target || !target.alive || target.id === p.id) return;
    if (r.mode === "pve" && !target.id.startsWith("mob-")) return;
    if (r.mode === "pvp" && (target.id.startsWith("mob-") || target.team === p.team)) return;
    if (dist(p, target) > 125 || Date.now() - p.lastBasic < 750) return;
    p.lastBasic = Date.now(); const hit = damage(r, p, target, p.atk, p.element);
    event(r, `${p.name} 普通攻擊 ${target.name}，造成 ${hit} 傷害。`, "combat");
    if (target.hp <= 0) {
      target.hp = 0; target.alive = false; target.respawnAt = Date.now() + 9000;
      if (target.id.startsWith("mob-")) { target.respawnAt = Date.now() + 7000; awardXP(r, p, target.xp); event(r, `${target.name} 被擊敗，${p.name} 獲得 ${target.xp} XP。`, "combat"); }
      else { awardXP(r, p, 80); event(r, `${target.name} 被擊倒，${p.name} 獲得 80 XP。`, "combat"); }
    }
    checkWin(r); emitRoom(r);
  });
  socket.on("skill", data => {
    const r = roomFor(socket.id), p = r?.actors.get(socket.id); if (!r || !p || !p.alive || r.status !== "active") return;
    const name = data?.name, def = skillDefs[name]; if (!def || !p.skills.includes(name)) return;
    const now = Date.now(); if ((p.cooldowns[name] || 0) > now) { socket.emit("notice", "技能還在冷卻中。"); return; }
    const target = r.actors.get(data.targetId) || r.monsters.get(data.targetId);
    if (def.kind === "damage" || def.kind === "drain") {
      if (!target || !target.alive || target.id === p.id || (r.mode === "pve" && !target.id.startsWith("mob-")) || (r.mode === "pvp" && (target.id.startsWith("mob-") || target.team === p.team)) || dist(p, target) > def.range) return;
      const color = elColorFor(def.element || p.element);
      const dx = target.x - p.x, dy = target.y - p.y, len = Math.hypot(dx, dy) || 1;
      r.projectiles.push({
        id: newId(), ownerId: p.id, ownerName: p.name, team: p.team, skill: name, kind: def.kind,
        x: p.x + dx / len * 20, y: p.y + dy / len * 20, tx: target.x, ty: target.y, speed: 560, radius: 10,
        base: p.atk * def.mul, element: def.element || p.element, color, createdAt: now, lastAt: now
      });
      addFx(r, { kind: "cast", x: p.x, y: p.y, color, radius: 38 });
      event(r, `${p.name} 施放 ${name}！`, "skill");
    } else if (def.kind === "heal") { p.hp = Math.min(p.maxHp, p.hp + Math.ceil(p.maxHp * 0.28)); addFx(r, { kind: "heal", x: p.x, y: p.y, color: "#62f0a2", radius: 52 }); event(r, `${p.name} 使用 ${name}，恢復生命。`, "skill"); }
    else if (def.kind === "shield") { p.shieldUntil = now + 5000; addFx(r, { kind: "shield", x: p.x, y: p.y, color: "#70dfff", radius: 48 }); event(r, `${p.name} 使用 ${name}，獲得 5 秒護盾。`, "skill"); }
    else if (def.kind === "dash") { const ox = p.x, oy = p.y; moveCircle(p, (Math.random() - 0.5) * 180, (Math.random() - 0.5) * 180, 16, [...r.actors.values(), ...r.monsters.values()]); addFx(r, { kind: "dash", x: ox, y: oy, x2: p.x, y2: p.y, color: "#c5a4ff", radius: 28 }); event(r, `${p.name} 使用 ${name}！`, "skill"); }
    else if (def.kind === "summon") { p.atk += 2; event(r, `${p.name} 使用 ${name}，短暫獲得召喚增益。`, "skill"); setTimeout(() => { if (r.actors.has(p.id)) p.atk = Math.max(1, p.atk - 2); }, 8000); }
    p.cooldowns[name] = now + def.cd * 1000; checkWin(r); emitRoom(r);
  });
  socket.on("disconnect", () => {
    const r = roomFor(socket.id); socketRoom.delete(socket.id); if (!r) return;
    r.actors.delete(socket.id); socket.leave(r.id);
    if (r.actors.size === 0) { clearTimeout(r.evolutionTimer); clearInterval(r.loop); rooms.delete(r.id); }
    else { fillAI(r); event(r, "一名玩家離開房間，AI 已補位。"); emitRoom(r); }
  });
});

server.listen(PORT, () => console.log("Chaos Evolution v2 running on " + PORT));
