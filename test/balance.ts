import assert from "node:assert/strict";
import {
  config,
  decide,
  range,
  human,
  settle,
  valid,
  rand,
  type Log,
} from "../src/game";
const original = Math.random;
let seed = 20261216;
const order = [3, 0, 1, 2];
function simulate(mode: number, rounds: number, bots = order) {
  const c = { ...config(mode), rounds };
  const ps = [-1, ...bots].map((k, i) => human(String(i), "test", k)),
    logs: Log[] = [];
  const pool = range(rounds).map((k) => k + 1);
  for (let r = 0; r < rounds; r++) {
    const target = mode === 1 ? pool.splice(rand(pool.length), 1)[0] : 0;
    const move =
      mode === 5
        ? [Number(Math.random() >= 0.4), Number(Math.random() >= 0.4)]
        : mode === 3
          ? [33, 33, 34]
          : mode === 1
            ? [2 * target]
            : [1];
    const plans = ps.map((p, i) =>
      i
        ? decide(c, ps, logs, i, target, p.bot)
        : { move, delay: 1250 + rand(3251) },
    );
    const elapsed = Math.min(...plans.map((p) => p.delay));
    const first = plans.findIndex((p) => p.delay === elapsed);
    const moves = plans.map((p, i) => {
      assert.ok(valid(c, p.move, ps[i]));
      if (mode === 1) ps[i].budget -= p.move[0];
      if (mode === 2 && i === 1) assert.ok(p.move[0] <= 6);
      return mode === 0 ? [i === first ? elapsed : 0] : p.move;
    });
    const delta = settle(c, moves, target);
    ps.forEach((p, i) => (p.score += delta[i]));
    logs.push({ moves, delta, reasons: [], elapsed, target });
  }
  return { logs, ps };
}
const wins = (logs: Log[]) =>
  range(5).map((i) => logs.filter((l) => l.delta[i] > 0).length);
function permutations(a: number[]): number[][] {
  return a.length
    ? a.flatMap((x) =>
        permutations(a.filter((y) => y !== x)).map((b) => [x, ...b]),
      )
    : [[]];
}
try {
  // 32-bit LCG, confined to this standalone simulation.
  Math.random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const groups = range(1000).map(() =>
    range(3).flatMap(() => simulate(0, 8).logs),
  );
  const all = groups.flat(),
    big = (a: Log[]) => a.filter((l) => l.elapsed >= 2000).length;
  console.log(
    "贪婪 [玩家,自适应,激进,保守,随机]",
    wins(groups[0]),
    big(groups[0]),
    wins(all),
    big(all),
    "过半组",
    groups.filter((g) => Math.max(...wins(g)) > 12).length,
  );
  assert.ok(Math.max(...wins(groups[0])) <= 12 && big(groups[0]) > 0);
  assert.ok(
    Math.max(...wins(all)) < 0.4 * all.length && big(all) > 0.05 * all.length,
  );
  const unique = range(1000).flatMap(() => simulate(2, 10).logs);
  console.log("唯一", wins(unique));
  assert.ok(wins(unique)[0] < 3000 && wins(unique).every((x) => x > 0));
  let sweep = 0,
    defense = 0,
    hasDefense = 0;
  for (let k = 0; k < 1000; k++) {
    const { logs } = simulate(3, 5);
    const won = (l: Log, i: number, j: number) =>
      l.moves.every((a, h) => h === i || a[j] < l.moves[i][j]);
    if (order.some((_, i) => logs.every((l) => won(l, i + 1, 2)))) sweep++;
    const zones = logs.flatMap((l) =>
      range(3).filter((j) => won(l, 3, j)),
    ).length;
    defense += zones;
    if (zones) hasDefense++;
    if (!k)
      console.log(
        "首局三区",
        logs.map((l) => l.moves.findIndex((_, i) => won(l, i, 2))),
        "保守区胜",
        zones,
      );
  }
  console.log("三线 横扫/保守区胜/有区胜局数", sweep, defense, hasDefense);
  assert.ok(sweep === 0 && hasDefense > 500);
  const bids = range(1000).map(() => simulate(1, 7).logs);
  const max = Math.max(
    ...bids.map((g) => g.find((l) => l.target === 2)!.moves[4][0]),
  );
  console.log(
    "随机2分最高价",
    max,
    "末轮后尚余筹码局数",
    order.map(
      (_, i) =>
        bids.filter((g) => g.reduce((x, l) => x + l.moves[i + 1][0], 0) < 100)
          .length,
    ),
  );
  assert.ok(max <= 20);
  const shares = permutations(order).map((bots) => {
    const champs = [0, 0, 0, 0, 0];
    for (let g = 0; g < 250; g++) {
      const { ps } = simulate(5, 10, bots);
      const best = Math.max(...ps.map((p) => p.score)),
        leaders = ps.filter((p) => p.score === best);
      leaders.forEach((p) => (champs[p.bot + 1] += 1 / leaders.length / 250));
    }
    return champs;
  });
  console.log(
    "猜心24种座次冠军占比区间 [玩家,激进,保守,随机,自适应]",
    range(5).map((i) =>
      [
        Math.min(...shares.map((a) => a[i])),
        Math.max(...shares.map((a) => a[i])),
      ].map((v) => v.toFixed(3)),
    ),
  );
  assert.ok(Math.max(...shares.flat()) < 0.5 && Math.min(...shares.flat()) > 0);
  const counter: Log = {
    moves: [[1], [0]],
    delta: [4200, -4200],
    target: 0,
    elapsed: 0,
    reasons: [],
  };
  const count = range(1000).filter(
    () =>
      decide(
        config(4),
        [human("a", "甲"), human("b", "乙", 3)],
        [counter, counter],
        1,
        0,
        3,
      ).move[0] === 2,
  ).length;
  console.log("循环 连续两轮石头被布克制后出剪刀", count);
  assert.ok(count > 750 && count < 970);
} finally {
  Math.random = original;
}
