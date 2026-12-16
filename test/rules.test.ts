import test from "node:test";
import assert from "node:assert/strict";
import {
  settle,
  config,
  range,
  sum,
  valid,
  unit,
  variants,
  decide,
  human,
  type Log,
} from "../src/game";
import { Room, lock } from "../src/room";
test("reference outcomes and ties", () => {
  const play = (m: number, a: number[][]) =>
    settle(config(m), a, 5).map((x) => x / unit);
  assert.deepEqual(
    play(0, [[12000], [0], [0], [0]]),
    [12000, -4000, -4000, -4000],
  );
  assert.deepEqual(play(1, [[18], [12]]), [5, -5]);
  assert.deepEqual(play(1, [[7], [7], [1]]), [0, 0, 0]);
  assert.deepEqual(
    play(2, [[1], [1], [2], [3], [5]]),
    [-25, -25, 100, -25, -25],
  );
  assert.deepEqual(play(2, [[1], [1]]), [0, 0]);
  assert.deepEqual(
    play(3, [
      [40, 40, 20],
      [30, 30, 40],
    ]),
    [20, -20],
  );
  assert.deepEqual(play(4, [[0], [2], [2]]), [20, -10, -10]);
  assert.deepEqual(
    play(5, [
      [1, 0],
      [0, 0],
    ]),
    [30, -30],
  );
});
test("all variants and bot profiles from two to eight seats conserve exact scores", () => {
  for (let n = 2; n <= 8; n++)
    variants.forEach((opts, mode) =>
      opts.forEach((_, variant) => {
        const c = { ...config(mode), variant };
        for (let k = 0; k < 40; k++) {
          const ps = range(n).map((i) => human(String(i), "test", (i + k) % 4)),
            logs: Log[] = [];
          for (let r = 1; r <= c.rounds; r++) {
            const plans = ps.map((p, i) => decide(c, ps, logs, i, r, p.bot));
            const win = Math.min(...plans.map((p) => p.delay));
            const moves = plans.map((p, i) => {
              assert.ok(valid(c, p.move, ps[i]));
              if (mode === 1) ps[i].budget -= p.move[0];
              return mode === 0
                ? [plans.findIndex((q) => q.delay === win) === i ? win : 0]
                : p.move;
            });
            const delta = settle(c, moves, r);
            assert.equal(sum(delta), 0);
            logs.push({ moves, delta, reasons: [], target: r, elapsed: win });
          }
        }
      }),
    );
});
function game(m: number, talk = 0) {
  const r = new Room({ ...config(m), talk });
  r.join("a", "甲");
  r.join("b", "乙");
  r.act("a", { type: "start" }, 0);
  return r;
}
test("secret lock, isolated room, tampering and duplicate submissions", () => {
  const r = game(1, 2),
    key = r.s.key;
  const seal = { type: "seal" as const, key, digest: lock(key, [3], "salt") };
  r.act("b", seal, 1);
  assert.deepEqual(r.view("a").locked, []);
  assert.equal(r.view("a").targets.length, 1);
  assert.throws(() => r.act("b", seal, 2));
  assert.throws(() => r.act("b", { type: "say", text: "🙂", emoji: true }));
  const open = { type: "open" as const, key, move: [3], salt: "salt" };
  assert.throws(() => r.act("b", open, 2));
  r.act("a", seal, 3);
  assert.throws(() => r.act("a", { ...open, move: [9] }, 4));
  r.act("b", open, 5);
  r.act("a", open, 6);
  assert.equal(r.s.ps[1].budget, 97);
  assert.deepEqual(r.s.logs[0].delta, [0, 0]);
});
test("only the first valid grab succeeds and waiting pays nothing", () => {
  const r = game(0),
    a = { type: "grab" as const, key: r.s.key };
  assert.throws(() => r.act("b", a, 2500));
  r.act("a", a, 4210);
  assert.throws(() => r.act("b", a, 4210));
  assert.equal(r.s.logs.length, 1);
  r.tick(r.s.until);
  r.tick(r.s.until);
  assert.deepEqual(r.s.logs[1].delta, [0, 0]);
});
test("timeouts, transfer, moderation, emoji-only, player capacity", () => {
  const r = game(2, 1);
  assert.throws(() => r.act("b", { type: "say", text: "foo", emoji: false }));
  r.act("b", { type: "say", text: "🙂", emoji: true });
  r.act("a", { type: "mute", id: "b" });
  assert.throws(() => r.act("b", { type: "say", text: "🙂", emoji: true }));
  r.tick(r.s.until);
  r.tick(r.s.until);
  r.tick(r.s.until);
  assert.ok(r.s.ps.every((p) => p.auto));
  r.act("a", { type: "leave" });
  assert.equal(r.s.host, "b");
  const lobby = new Room();
  range(8).forEach((i) => lobby.join(String(i), "玩家"));
  assert.throws(() => lobby.join("9", "第九人"));
});
test("solo pauses even after the final reveal, and names survive mode changes", () => {
  const r = new Room({ ...config(4), rounds: 2 });
  r.manualReveal = true;
  r.join("a", "甲");
  for (let k = 0; k < 7; k++) r.act("a", { type: "bot", style: 3 });
  const names = r.s.ps.map((p) => p.name);
  assert.equal(new Set(names).size, 8);
  assert.ok(names.every((n) => !/[0-9]/.test(n)));
  r.act("a", { type: "start" }, 0);
  for (let k = 0; k < 2; k++) {
    r.tick(r.s.until);
    assert.equal(r.s.phase, "show");
    r.tick(1e6);
    assert.equal(r.s.phase, "show");
    r.act("a", { type: "next" }, 1e6);
    assert.equal(r.s.phase, k === 0 ? "turn" : "end");
  }
  r.act("a", { type: "back" });
  r.act("a", { type: "set", c: config(2) });
  r.act("a", { type: "bot", style: 0, id: r.s.ps[1].id });
  assert.deepEqual(
    r.s.ps.map((p) => p.name),
    names,
  );
});
test("online requires all humans or deadline for each reveal, including the final one", () => {
  const r = game(0);
  r.s.c.rounds = 2;
  r.tick(r.s.until);
  const deadline = r.s.until;
  for (let k = 0; k < 2; k++) r.act("a", { type: "next" }, deadline - 1);
  assert.equal(r.s.phase, "show");
  assert.deepEqual(r.view("b").locked, ["a"]);
  r.act("b", { type: "next" }, deadline - 1);
  assert.equal(r.s.phase, "turn");
  assert.deepEqual(r.view("a").locked, []);
  r.tick(r.s.until);
  assert.equal(r.s.phase, "show");
  r.tick(r.s.until);
  assert.equal(r.s.phase, "end");
  assert.equal(r.s.logs.length, 2);
});
test("cycle timeout samples all three actions", (t) => {
  const r = game(4);
  const random = t.mock.method(Math, "random", () => 0);
  for (const v of [0, 1, 2]) {
    random.mock.mockImplementation(() => (v + 0.5) / 3);
    r.finish(r.s.until);
    assert.deepEqual(r.s.logs.at(-1)?.moves[0], [v]);
    r.tick(r.s.until);
  }
});
