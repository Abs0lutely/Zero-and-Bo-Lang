import { DurableObject } from "cloudflare:workers";
import { Room, hash, settings } from "../src/room";

type Env = { ROOMS: DurableObjectNamespace<GameRoom> };
type Seat = { id: string; at: number; count: number };
const expiry = 30 * 60 * 1000;
export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);
    if (url.pathname === "/health")
      return Response.json({ ok: true, protocol: 1 });
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket")
      return new Response("Zero Sum · WebSocket required", { status: 426 });
    const code = url.pathname.match(/^\/room\/([A-Z0-9]{6})$/)?.[1];
    if (!code) return new Response("Bad room code", { status: 400 });
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
  },
} satisfies ExportedHandler<Env>;
export class GameRoom extends DurableObject<Env> {
  room = new Room();
  timer?: ReturnType<typeof setTimeout>;
  last = 0;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.ctx.blockConcurrencyWhile(async () => {
      const snapshot = await ctx.storage.get<{
        data: Room;
        removed: string[];
        last: number;
      }>("snapshot");
      if (snapshot) {
        Object.assign(this.room, snapshot.data, {
          knocked: new Set(snapshot.removed),
        });
        this.last = snapshot.last;
      }
    });
  }
  async fetch() {
    if (this.ctx.getWebSockets().length >= 18)
      return new Response("Room full", { status: 429 });
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    pair[1].serializeAttachment({ id: "", at: Date.now(), count: 0 });
    this.schedule();
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  sockets() {
    return this.ctx.getWebSockets().filter((w) => w.readyState === 1);
  }
  seat(ws: WebSocket): Seat {
    return ws.deserializeAttachment();
  }
  webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    const now = Date.now(),
      meta = this.seat(ws);
    if (typeof message !== "string" || message.length > 2048)
      return ws.close(1008, "Invalid frame");
    if (now - meta.at > 1000) {
      meta.at = now;
      meta.count = 0;
    }
    if (++meta.count > 25) return ws.close(1008, "Too fast");
    ws.serializeAttachment(meta);
    try {
      const a = JSON.parse(message);
      if (!meta.id) {
        if (!/^[a-f0-9]{32}$/.test(a.token) || !settings(a.c))
          throw Error("房间参数无效");
        const id = hash(a.token),
          s = this.room.s;
        if (!s.ps.length) {
          if (!a.create) throw Error("房间不存在或已过期");
          s.c = a.c;
        } else if (a.create && !s.ps.some((p) => p.id === id))
          throw Error("房间已存在");
        this.room.join(id, a.name);
        for (const other of this.sockets())
          if (other !== ws && this.seat(other).id === id)
            other.close(4001, "Reconnected");
        meta.id = id;
        ws.serializeAttachment(meta);
      } else {
        this.room.act(meta.id, a, now);
        if (a.type === "leave") ws.close(1000, "Bye");
      }
      this.sync();
    } catch (e) {
      ws.send(JSON.stringify({ error: (e as Error).message, exit: !meta.id }));
      if (!meta.id) ws.close(4000, "Rejected");
    }
  }
  webSocketClose(ws: WebSocket) {
    const id = this.seat(ws)?.id;
    if (id && !this.sockets().some((w) => w !== ws && this.seat(w).id === id)) {
      this.room.disconnect(id, Date.now());
      this.sync();
    }
  }
  webSocketError(ws: WebSocket) {
    ws.close(1011, "Disconnected");
    this.webSocketClose(ws);
  }
  sync() {
    this.last = Date.now();
    const { knocked, ...data } = this.room;
    this.ctx.storage.put("snapshot", {
      data,
      removed: [...knocked].slice(-128),
      last: this.last,
    });
    for (const ws of this.sockets()) {
      const id = this.seat(ws).id;
      if (!id) continue;
      if (!this.room.s.ps.some((p) => p.id === id)) {
        ws.send(JSON.stringify({ exit: true, error: "你已被移出房间" }));
        ws.close(4003, "Removed");
      } else ws.send(JSON.stringify({ view: this.room.view(id) }));
    }
    this.schedule();
  }
  // Short timers keep active rounds responsive. The alarm also covers hibernation and eviction.
  schedule() {
    if (this.timer) clearTimeout(this.timer);
    const now = Date.now(),
      r = this.room,
      s = r.s,
      times: number[] = [];
    const active = this.sockets().filter((ws) => {
      const a = this.seat(ws);
      if (!a.id) times.push(a.at + 12000);
      return a.id;
    });
    if (!active.length) times.push((this.last || now) + expiry);
    else {
      if (s.phase === "turn" || s.phase === "show")
        times.push(r.revealBy || s.until);
      if (s.phase === "turn")
        for (const [id, plan] of Object.entries(r.plans))
          if (!r.sealed[id]) times.push(s.start + plan.delay);
      if (s.ps.some((p) => p.bot < 0 && !p.away && !(p.id in r.offline)))
        for (const t of Object.values(r.offline)) times.push(t + 15001);
    }
    if (!times.length) {
      this.ctx.storage.deleteAlarm();
      return;
    }
    const dt = Math.max(20, Math.min(...times) - now);
    if (dt < 65000) this.timer = setTimeout(() => this.run(), dt);
    this.ctx.storage.setAlarm(now + dt + 1000);
  }
  run() {
    const now = Date.now();
    for (const ws of this.sockets()) {
      const a = this.seat(ws);
      if (!a.id && now - a.at >= 12000) ws.close(4000, "Timeout");
    }
    if (!this.sockets().some((ws) => this.seat(ws).id)) {
      if (now - this.last >= expiry) {
        this.ctx.storage.deleteAll();
        this.room = new Room();
        this.last = 0;
        return;
      }
    } else if (this.room.tick(now)) {
      this.sync();
      return;
    }
    this.schedule();
  }
  async alarm() {
    this.run();
  }
}
