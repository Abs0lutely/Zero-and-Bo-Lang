// Optional dedicated host. Terminate TLS at the reverse proxy and use VITE_GAME_SERVER=wss://...
import { WebSocketServer, WebSocket } from "ws";
import { listing, isCode } from "./src/lobby";
import { Room, hash, settings } from "./src/room";
const wss = new WebSocketServer({
  port: Number(process.env.PORT || 8787),
  maxPayload: 4096,
});
const watchers = new Set<WebSocket>();
class Host {
  constructor(readonly code: string) {}
  published = "";
  entry() {
    return listing(this.room, this.code, new Set(this.peers.keys()));
  }
  announce() {
    const room = this.entry();
    const next = room ? JSON.stringify(room) : "";
    if (next === this.published) return;
    this.published = next;
    const payload = JSON.stringify({ code: this.code, room });
    for (const ws of watchers) if (ws.readyState === 1) ws.send(payload);
  }
  room = new Room();
  peers = new Map<string, WebSocket>();
  touched = Date.now();
  broadcast() {
    this.announce();
    for (const [id, ws] of this.peers) {
      if (!this.room.s.ps.some((q) => q.id === id)) {
        ws.send(JSON.stringify({ exit: true, error: "你已被移出房间" }));
        ws.close();
        this.peers.delete(id);
      } else ws.send(JSON.stringify({ view: this.room.view(id) }));
    }
  }
}
const rooms = new Map<string, Host>();
wss.on("connection", (ws, request) => {
  if (request.url === "/lobby") {
    watchers.add(ws);
    ws.on("close", () => watchers.delete(ws));
    ws.on("error", () => ws.terminate());
    ws.on("message", () => ws.close(1008, "Read only"));
    ws.send(
      JSON.stringify({
        rooms: [...rooms.values()]
          .map((r) => r.entry())
          .filter(Boolean)
          .reverse(),
      }),
    );
    return;
  }
  let h: Host | undefined,
    id = "",
    t = 0,
    requests = 0,
    alive = true;
  const heartbeat = setInterval(() => {
    if (!alive || !h) return ws.terminate();
    alive = false;
    ws.ping();
  }, 15000);
  ws.on("pong", () => (alive = true));
  ws.on("error", () => ws.terminate());
  ws.on("message", (raw) => {
    try {
      if (Date.now() - t > 1000) {
        t = Date.now();
        requests = 0;
      }
      if (++requests > 30) return ws.close();
      const a = JSON.parse(raw.toString());
      if (!h) {
        if (
          !isCode(a.code) ||
          request.url !== "/room/" + a.code ||
          !/^[a-f0-9]{32}$/.test(a.token) ||
          !settings(a.c)
        )
          throw Error("房间参数无效");
        id = hash(a.token);
        let host = rooms.get(a.code);
        if (!host || !host.room.s.ps.length) {
          if (!a.create) throw Error("房间不存在");
          host = new Host(a.code);
          host.room.listed = a.listed === true;
          host.room.s.c = a.c;
        } else if (a.create && !host.room.s.ps.some((p) => p.id === id)) {
          ws.send(
            JSON.stringify({
              taken: true,
              error: "房间码已占用，请重新创建",
              exit: true,
            }),
          );
          ws.close();
          return;
        }
        host.room.join(id, a.name);
        h = host;
        rooms.set(a.code, h);
        h.peers.get(id)?.close();
        h.peers.set(id, ws);
      } else if (h.peers.get(id) === ws) h.room.act(id, a);
      h.broadcast();
    } catch (e) {
      ws.send(JSON.stringify({ error: (e as Error).message, exit: !h }));
    }
  });
  ws.on("close", () => {
    clearInterval(heartbeat);
    if (h?.peers.get(id) === ws) {
      h.peers.delete(id);
      h.room.disconnect(id, Date.now());
      h.touched = Date.now();
      h.announce();
    }
  });
});
setInterval(() => {
  for (const [code, h] of rooms) {
    if (!h.peers.size) {
      if (Date.now() - h.touched > 1800000) rooms.delete(code);
    } else if (h.room.tick()) h.broadcast();
  }
}, 75);
