// Built-in deterministic bots. A bot is { name, blurb, bid(view) } where
// view = { order, size, ceiling, capacity, seat, ordersLeft, score,
// opponentScore } and bid returns an integer bid or null to pass.
import { mulberry32, hashSeed } from './engine.js';

function clampBid(view, share) {
  const cost = 3 * view.size;
  if (view.size > view.capacity || view.ceiling <= cost) return null;
  const bid = cost + Math.max(1, Math.round((view.ceiling - cost) * share));
  return Math.min(view.ceiling, bid);
}

export const BOTS = [
  {
    name: 'Sprint', blurb: 'Bids just above cost to win volume.',
    bid: v => clampBid(v, 0.12),
  },
  {
    name: 'Marge', blurb: 'Bids for margin, happy to lose thin orders.',
    bid: v => clampBid(v, 0.62),
  },
  {
    name: 'Taktik', blurb: 'Adapts to remaining capacity and orders left.',
    bid: v => {
      const scarcity = v.capacity / Math.max(1, v.ordersLeft * 3);
      return clampBid(v, 0.25 + 0.45 * Math.min(1, scarcity));
    },
  },
  {
    name: 'Zufall-fix', blurb: 'Seeded pseudo-random, same every run.',
    bid: v => {
      const rnd = mulberry32(hashSeed(`zufall-${v.order}-${v.size}-${v.ceiling}-${v.seat}`));
      return clampBid(v, 0.1 + rnd() * 0.7);
    },
  },
  {
    name: 'Taktik v2', blurb: 'Taktik with endgame capacity dumping.',
    bid: v => {
      const scarcity = v.capacity / Math.max(1, v.ordersLeft * 3);
      let share = 0.22 + 0.45 * Math.min(1, scarcity);
      if (v.ordersLeft <= 5 && v.capacity >= v.size * 2) share *= 0.55;
      return clampBid(v, share);
    },
  },
];

export const botByName = name => BOTS.find(b => b.name === name) || BOTS[0];
