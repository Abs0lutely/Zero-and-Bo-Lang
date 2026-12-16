import { WebSocket } from "ws";
import assert from "node:assert/strict";
import { uid } from "../src/room";
import { config } from "../src/game";
import type { Listing } from "../src/lobby";
const base = process.env.GAME_URL || "ws://127.0.0.1:8899";
const code = "0" + String(Math.floor(Math.random() * 1000)).padStart(3, "0");
const known = new Map<string, Listing>();
const wait = async (check: () => unknown) => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > 5000) throw Error("Timeout: " + check.toString());
    await new Promise((r) => setTimeout(r, 25));
  }
};
const lobby = new WebSocket(base + "/lobby");
let initial = false;
lobby.on("message", (data) => {
  const p = JSON.parse(data.toString());
  if (p.rooms) {
    initial = true;
    for (const r of p.rooms) known.set(r.code, r);
  } else if (p.room) known.set(p.code, p.room);
  else known.delete(p.code);
});
await wait(() => initial);
async function client(create: boolean, listed = true) {
  const socket = new WebSocket(base + "/room/" + code);
  const send = (payload: object) => socket.send(JSON.stringify(payload));
  socket.on("open", () =>
    send({ token: uid(), name: "test", code, c: config(1), create, listed }),
  );
  const first = await new Promise<any>((resolve, reject) => {
    socket.on("error", reject);
    socket.once("message", (d) => resolve(JSON.parse(d.toString())));
  });
  return { socket, send, first };
}
const host = await client(true);
assert.ok(host.first.view);
await wait(() => known.has(code));
assert.deepEqual(known.get(code), { mode: 1, talk: 0, seats: 1, code });
const clash = await client(true);
assert.ok(clash.first.taken);
clash.socket.close();
host.send({ type: "set", c: { ...config(2), rounds: 1 } });
await wait(() => known.get(code)?.mode === 2);
const second = await client(false);
await wait(() => known.get(code)?.seats === 2);
for (let i = 0; i < 6; i++) host.send({ type: "bot", style: 1 });
await wait(() => !known.has(code));
second.socket.close();
host.send({ type: "remove", id: second.first.view.ps[1].id });
await wait(() => known.get(code)?.seats === 7);
host.send({ type: "start" });
await wait(() => !known.has(code));
host.socket.close();
lobby.close();
console.log(
  "Lobby registration, leading zero, collision, metadata, full, reopen, start passed",
);
