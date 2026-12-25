// BotArena screens: arena (live duel), replay, leaderboard, version
// comparison and the developer page — all driven by the real duel engine.
import { runDuel, exportLog, importLog } from './engine.js';
import { BOTS, botByName } from './bots.js';

const app = document.getElementById('app');
const tabsEl = document.getElementById('tabs');
const SCREENS = ['Arena', 'Replay', 'Leaderboard', 'Compare', 'Developer'];
let screen = 'Arena';
let state = { a: 'Taktik', b: 'Marge', seed: 'arena-42', step: 17, playing: false, log: null };
let timer = null;

function duel() { state.log = runDuel(botByName(state.a), botByName(state.b), state.seed); return state.log; }
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

function botOptions(sel) {
  return BOTS.map(b => `<option ${b.name === sel ? 'selected' : ''}>${b.name}</option>`).join('');
}

function seedLine(log) {
  return `<div class="seedline">seed <b>${esc(log.seed)}</b> · log hash <b>${log.hash}</b></div>`;
}

function rowsTable(log, upto, highlight) {
  const rows = log.rows.slice(0, upto).map((r, i) => `
    <tr class="${i === highlight ? 'cur' : ''}">
      <td>${r.playing}.${r.n}</td><td>${r.size} units</td><td>≤ ${r.ceiling}</td>
      <td>${r.bids[0] ?? 'pass'}</td><td>${r.bids[1] ?? 'pass'}</td>
      <td>${r.winner ? esc(r.winner) : '— nobody'}</td>
      <td>${r.capacity[0]} / ${r.capacity[1]}</td><td>${r.score[0]} : ${r.score[1]}</td>
      <td class="muted">${esc(r.why)}</td></tr>`).join('');
  return `<table><tr><th>order</th><th>size</th><th>ceiling</th><th>seat 1 bid</th><th>seat 2 bid</th>
    <th>winner</th><th>capacity left</th><th>score</th><th>why</th></tr>${rows}</table>`;
}

function renderArena() {
  const log = duel();
  const step = Math.min(state.step, 60);
  const cur = log.rows[Math.max(0, step - 1)];
  const aScore = log.rows.slice(0, step).reduce((s, r) => s + (r.winner === state.a ? r.bids[r.winnerSeat - 1] - 3 * r.size : 0), 0);
  const bScore = log.rows.slice(0, step).reduce((s, r) => s + (r.winner === state.b ? r.bids[r.winnerSeat - 1] - 3 * r.size : 0), 0);
  app.innerHTML = `
  <div class="card"><div class="row">
    <label>Bot A <select id="selA">${botOptions(state.a)}</select></label>
    <label>Bot B <select id="selB">${botOptions(state.b)}</select></label>
    <label>Seed <input id="seed" value="${esc(state.seed)}" size="12"></label>
    <button class="btn" id="play">${state.playing ? 'Pause' : 'Play'}</button>
    <button class="btn" id="back">◀ Step</button>
    <button class="btn" id="fwd">Step ▶</button>
    <button class="btn" id="reset">Restart</button>
  </div>
  <p>${seedLine(log)}</p>
  <div class="score">
    <div><div class="big">${esc(state.a)} ${aScore}</div><div class="muted">${esc(botByName(state.a).blurb)}</div></div>
    <div><div class="big">${esc(state.b)} ${bScore}</div><div class="muted">${esc(botByName(state.b).blurb)}</div></div>
    <div><div class="big">order ${step}/60</div><div class="muted">${cur ? esc(cur.why) : 'press play'}</div></div>
  </div></div>
  <div class="card">${rowsTable(log, Math.max(step, 1), step - 1)}</div>`;
  bindArena();
}

function bindArena() {
  const $ = id => document.getElementById(id);
  $('selA').onchange = e => { state.a = e.target.value; state.step = 0; render(); };
  $('selB').onchange = e => { state.b = e.target.value; state.step = 0; render(); };
  $('seed').onchange = e => { state.seed = e.target.value || 'arena-42'; state.step = 0; render(); };
  $('fwd').onclick = () => { state.step = Math.min(60, state.step + 1); render(); };
  $('back').onclick = () => { state.step = Math.max(0, state.step - 1); render(); };
  $('reset').onclick = () => { state.step = 0; state.playing = false; clearInterval(timer); render(); };
  $('play').onclick = () => {
    state.playing = !state.playing;
    clearInterval(timer);
    if (state.playing) timer = setInterval(() => {
      state.step = Math.min(60, state.step + 1);
      if (state.step >= 60) { state.playing = false; clearInterval(timer); }
      render();
    }, 450);
    render();
  };
}

function renderReplay() {
  const log = duel();
  const step = Math.min(Math.max(state.step, 1), 60);
  const cur = log.rows[step - 1];
  app.innerHTML = `
  <div class="card"><h2>Replay — every order, and why it was won or lost</h2>
  ${seedLine(log)}
  <p class="muted">Same seed and same two bots always produce this exact log. Final:
     <b>${esc(log.winner)}</b> ${log.totals[state.a]} : ${log.totals[state.b]} (both playings, seats swapped).</p>
  <div class="row"><button class="btn" id="back">◀ Step</button>
  <span class="big" style="font-size:30px">order ${cur.playing}.${cur.n}</span>
  <button class="btn" id="fwd">Step ▶</button>
  <span>${esc(cur.why)}</span></div></div>
  <div class="card">${rowsTable(log, 60, step - 1)}</div>`;
  document.getElementById('fwd').onclick = () => { state.step = Math.min(60, step + 1); render(); };
  document.getElementById('back').onclick = () => { state.step = Math.max(1, step - 1); render(); };
}

function leaderboard() {
  const table = new Map(BOTS.map(b => [b.name, { name: b.name, w: 0, d: 0, l: 0, pts: 0, score: 0, games: 0 }]));
  for (const x of BOTS) for (const y of BOTS) {
    if (x === y) continue;
    for (const seed of ['league-1', 'league-2', 'league-3']) {
      const log = runDuel(x, y, seed);
      const tx = table.get(x.name), ty = table.get(y.name);
      tx.score += log.totals[x.name]; ty.score += log.totals[y.name];
      tx.games++; ty.games++;
      if (log.winner === 'draw') { tx.d++; ty.d++; tx.pts++; ty.pts++; }
      else if (log.winner === x.name) { tx.w++; ty.l++; tx.pts += 3; }
      else { ty.w++; tx.l++; ty.pts += 3; }
    }
  }
  return [...table.values()].sort((p, q) => q.pts - p.pts || q.score - p.score);
}

function renderBoard() {
  const rows = leaderboard().map((r, i) => `<tr class="${i === 0 ? 'win' : ''}">
    <td>${i + 1}</td><td><b>${esc(r.name)}</b></td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td>
    <td><b>${r.pts}</b></td><td>${(r.score / r.games).toFixed(1)}</td></tr>`).join('');
  app.innerHTML = `<div class="card"><h2>Leaderboard — round-robin, every pair, both seat orders, 3 seeds</h2>
  <table><tr><th>#</th><th>bot</th><th>wins</th><th>draws</th><th>losses</th><th>league points (3/1/0)</th><th>avg score</th></tr>${rows}</table>
  <p class="muted">Deterministic: re-running the league always gives this table.</p></div>`;
}

function renderCompare() {
  const x = botByName('Taktik'), y = botByName('Taktik v2');
  const opponents = ['Sprint', 'Marge', 'Zufall-fix'].map(botByName);
  let changed = [];
  const rows = opponents.map(opp => {
    let sx = 0, sy = 0;
    for (const seed of ['cmp-1', 'cmp-2', 'cmp-3']) {
      const lx = runDuel(x, opp, seed), ly = runDuel(y, opp, seed);
      sx += lx.totals[x.name] - lx.totals[opp.name];
      sy += ly.totals[y.name] - ly.totals[opp.name];
      lx.rows.forEach((r, i) => {
        const r2 = ly.rows[i];
        if (r.winner !== r2.winner && changed.length < 8)
          changed.push(`${opp.name} seed ${seed} order ${r.playing}.${r.n}: ${r.winner || 'nobody'} → ${r2.winner || 'nobody'}`);
      });
    }
    return `<tr><td>${esc(opp.name)}</td><td>${sx > 0 ? '+' : ''}${sx}</td><td>${sy > 0 ? '+' : ''}${sy}</td><td><b>${sy - sx > 0 ? '+' : ''}${sy - sx}</b></td></tr>`;
  }).join('');
  app.innerHTML = `<div class="card"><h2>Version comparison — Taktik vs Taktik v2, same opponents, same seeds</h2>
  <table><tr><th>opponent</th><th>Taktik margin</th><th>Taktik v2 margin</th><th>difference</th></tr>${rows}</table>
  <h2 style="margin-top:22px">Orders where the result changed</h2>
  <pre>${changed.map(esc).join('\n') || 'none'}</pre></div>`;
}

function renderDeveloper() {
  const log = duel();
  app.innerHTML = `<div class="card"><h2>Developer page — the bot interface</h2>
  <p>A bot is a JavaScript object with a <code>bid(view)</code> function. It receives only what it may
  see and returns an integer bid, or <code>null</code> to pass. A bid is valid above cost
  (3 points per capacity unit), at or below the ceiling, with enough capacity left.</p>
  <pre>// view = { order, size, ceiling, capacity, seat, ordersLeft, score, opponentScore }
export const myBot = {
  name: 'MyBot',
  blurb: 'What it does, in one line.',
  bid(view) {
    const cost = 3 * view.size;
    if (view.size > view.capacity || view.ceiling &lt;= cost) return null; // pass
    return Math.min(view.ceiling, cost + Math.max(1, Math.round((view.ceiling - cost) * 0.4)));
  },
};
// Add it to BOTS in game/src/bots.js and it appears in every screen.</pre>
  <h2>Export / import a duel log (JSON)</h2>
  ${seedLine(log)}
  <textarea id="logbox">${esc(exportLog(log))}</textarea>
  <div class="row" style="margin-top:10px">
    <button class="btn" id="exp">Export current duel</button>
    <button class="btn" id="imp">Import log from box</button>
    <span id="msg" class="muted"></span></div></div>`;
  document.getElementById('exp').onclick = () => {
    document.getElementById('logbox').value = exportLog(duel());
    document.getElementById('msg').textContent = 'exported, hash ' + state.log.hash;
  };
  document.getElementById('imp').onclick = () => {
    try {
      const log2 = importLog(document.getElementById('logbox').value);
      document.getElementById('msg').textContent =
        `imported ${log2.botA} vs ${log2.botB}, seed ${log2.seed}, hash ${log2.hash}, winner ${log2.winner}`;
    } catch (e) { document.getElementById('msg').textContent = 'import failed: ' + e.message; }
  };
}

function render() {
  tabsEl.innerHTML = SCREENS.map(s =>
    `<button data-s="${s}" class="${s === screen ? 'on' : ''}">${s}</button>`).join('');
  tabsEl.querySelectorAll('button').forEach(b => b.onclick = () => { screen = b.dataset.s; render(); });
  ({ Arena: renderArena, Replay: renderReplay, Leaderboard: renderBoard, Compare: renderCompare, Developer: renderDeveloper })[screen]();
}

// Screenshot staging: ?shot=arena|replay|board|compare
const shot = new URLSearchParams(location.search).get('shot');
if (shot === 'replay') { screen = 'Replay'; state.step = 23; }
if (shot === 'board') screen = 'Leaderboard';
if (shot === 'compare') screen = 'Compare';
if (shot === 'arena') state.step = 14;
render();
