import { WebSocket } from "ws";
import { strict as assert } from "node:assert";
import { uid, lock, type View, type Cmd } from "../src/room";
import { range, config, sum } from "../src/game";
const url = process.env.GAME_URL || "ws://127.0.0.1:8899";
import { roomCode } from "../src/lobby";
const code = roomCode();
const c = { ...config(2), talk: 2, rounds: 1 };
function client(i: number) {
  const ws = new WebSocket(url + "/room/" + code);
  const token = uid();
  let v: View | undefined;
  let reveal = "";
  const send = (a: Cmd) => ws.send(JSON.stringify(a));
  ws.on("open", () =>
    ws.send(
      JSON.stringify({ name: "测试" + i, create: i === 0, token, c, code }),
    ),
  );
  ws.on("message", (raw) => {
    const p = JSON.parse(raw.toString());
    if (p.error) throw Error(p.error);
    v = p.view as View;
    if (v.opening && reveal !== v.key) {
      reveal = v.key;
      send({ type: "open", key: v.key, move: [i + 1], salt: token });
    }
  });
  return {
    ws,
    send,
    seal: () =>
      send({ type: "seal", key: v!.key, digest: lock(v!.key, [i + 1], token) }),
    get: () => v!,
  };
}
const wait = async (test: () => boolean) => {
  const t = Date.now();
  while (!test()) {
    if (Date.now() - t > 10000) throw Error("Timeout");
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
};
const host = client(0);
await wait(() => !!host.get());
const players = [host, ...range(7).map((i) => client(i + 1))];
await wait(() => players.every((p) => p.get()?.ps.length === 8));
host.send({ type: "start" });
await wait(() => players.every((p) => p.get().phase === "turn"));
players[1].seal();
await wait(() => players[1].get().locked.length === 1);
assert.equal(host.get().locked.length, 0);
players.forEach((p, i) => {
  if (i !== 1) p.seal();
});
await readyAll();
for (const p of players) {
  const { logs, ps } = p.get();
  assert.equal(logs.length, 1);
  assert.equal(sum(ps.map((q) => q.score)), 0);
  assert.equal(ps[0].score, 42000);
  assert.equal(ps[1].score, -6000);
}
host.send({ type: "experiment" });
await wait(() =>
  players.every((p) => p.get().phase === "turn" && p.get().c.variant === 1),
);
players.forEach((p) => p.seal());
await readyAll();
players.forEach((p) => {
  assert.equal(p.get().before?.logs.length, 1);
  p.ws.close();
});
console.log(
  "8 seats · isolation · commit/reveal · fractional transfers · repeat experiment passed",
);

async function readyAll() {
  await wait(() => players.every((p) => p.get().phase === "show"));
  host.send({ type: "next" });
  await wait(() => host.get().locked.length === 1);
  assert.ok(
    players
      .slice(1)
      .every((p) => p.get().phase === "show" && !p.get().locked.length),
  );
  players.slice(1).forEach((p) => p.send({ type: "next" }));
  await wait(() => players.every((p) => p.get().phase === "end"));
}
