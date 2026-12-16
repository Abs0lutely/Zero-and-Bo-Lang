// Optional dedicated host. Terminate TLS at the reverse proxy and use VITE_GAME_SERVER=wss://...
import { WebSocketServer, WebSocket } from "ws";
import { Room, hash, settings } from "./src/room";
const wss = new WebSocketServer({
  port: Number(process.env.PORT || 8787),
  maxPayload: 4096,
});
class Host {
  room = new Room();
  peers = new Map<string, WebSocket>();
  touched = Date.now();
  broadcast() {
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
wss.on("connection", (ws) => {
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
          !/^[A-Z0-9]{6}$/.test(a.code) ||
          !/^[a-f0-9]{32}$/.test(a.token) ||
          !settings(a.c)
        )
          throw Error("房间参数无效");
        id = hash(a.token);
        let host = rooms.get(a.code);
        if (!host) {
          if (!a.create) throw Error("房间不存在");
          host = new Host();
          host.room.s.c = a.c;
        } else if (a.create && !host.room.s.ps.some((p) => p.id === id))
          throw Error("房间码已占用");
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
