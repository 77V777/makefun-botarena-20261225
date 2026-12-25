// BotArena duel engine: sealed-bid delivery orders, fully deterministic.
// Rules: 30 orders (size 1-5, ceiling 8-28), each bot starts a playing with
// 24 capacity, cost is 3 points per capacity unit, a valid bid is above cost
// and at or below the ceiling, lowest valid bid wins, seat 1 wins ties.
// The same order sequence is played twice with seats swapped; totals decide.

export function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeOrders(seed) {
  const rnd = mulberry32(hashSeed(String(seed)));
  return Array.from({ length: 30 }, (_, i) => ({
    n: i + 1,
    size: 1 + Math.floor(rnd() * 5),
    ceiling: 8 + Math.floor(rnd() * 21),
  }));
}

export function validBid(bid, order, capacity) {
  return Number.isInteger(bid) && bid > 3 * order.size && bid <= order.ceiling && order.size <= capacity;
}

function playOnce(botSeat1, botSeat2, orders, playing) {
  const bots = [botSeat1, botSeat2];
  const capacity = [24, 24];
  const score = [0, 0];
  const rows = [];
  for (const order of orders) {
    const bids = bots.map((bot, seat) => {
      const view = {
        order: order.n, size: order.size, ceiling: order.ceiling,
        capacity: capacity[seat], seat: seat + 1, ordersLeft: 31 - order.n,
        score: score[seat], opponentScore: score[1 - seat],
      };
      const bid = bot.bid(view);
      return validBid(bid, order, capacity[seat]) ? bid : null;
    });
    let winner = -1;
    if (bids[0] !== null && bids[1] !== null) winner = bids[0] <= bids[1] ? 0 : 1; // seat 1 priority on ties
    else if (bids[0] !== null) winner = 0;
    else if (bids[1] !== null) winner = 1;
    let why;
    if (winner === -1) why = 'no valid bid — order goes to nobody';
    else {
      const profit = bids[winner] - 3 * order.size;
      capacity[winner] -= order.size;
      score[winner] += profit;
      why = bids[0] !== null && bids[0] === bids[1]
        ? `equal bids ${bids[0]} — seat 1 priority decides`
        : `lowest valid bid ${bids[winner]} wins, profit ${profit}`;
    }
    rows.push({
      playing, n: order.n, size: order.size, ceiling: order.ceiling,
      bids, winner: winner === -1 ? null : bots[winner].name, winnerSeat: winner + 1 || null,
      capacity: [...capacity], score: [...score], why,
    });
  }
  return { rows, score, capacity };
}

export function runDuel(botA, botB, seed) {
  const orders = makeOrders(seed);
  const first = playOnce(botA, botB, orders, 1);
  const second = playOnce(botB, botA, orders, 2);
  const totalA = first.score[0] + second.score[1];
  const totalB = first.score[1] + second.score[0];
  const log = {
    seed: String(seed), botA: botA.name, botB: botB.name, orders,
    rows: [...first.rows, ...second.rows],
    totals: { [botA.name]: totalA, [botB.name]: totalB },
    winner: totalA === totalB ? 'draw' : totalA > totalB ? botA.name : botB.name,
  };
  log.hash = logHash(log);
  return log;
}

export function logHash(log) {
  const text = JSON.stringify([log.seed, log.botA, log.botB, log.rows.map(r => [r.playing, r.n, r.bids, r.winnerSeat])]);
  let h1 = 2166136261, h2 = 42424242;
  for (let i = 0; i < text.length; i++) {
    h1 = Math.imul(h1 ^ text.charCodeAt(i), 16777619);
    h2 = Math.imul(h2 ^ text.charCodeAt(i), 1597334677);
  }
  return ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')).slice(0, 12);
}

export function exportLog(log) { return JSON.stringify(log, null, 2); }
export function importLog(text) {
  const log = JSON.parse(text);
  if (!log.seed || !Array.isArray(log.rows)) throw new Error('not a BotArena duel log');
  log.hash = logHash(log);
  return log;
}
