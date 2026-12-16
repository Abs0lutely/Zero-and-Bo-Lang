import { DurableObject } from "cloudflare:workers";
import type { Listing } from "../src/lobby";

// One hibernating directory for the whole game. Only GameRoom RPCs can
// publish entries; browser sockets are read-only and never carry game state.
export class Lobby extends DurableObject<unknown> {
  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env);
    ctx.storage.sql.exec(
      "CREATE TABLE IF NOT EXISTS rooms (code TEXT PRIMARY KEY, mode INTEGER, talk INTEGER, seats INTEGER)",
    );
  }

  async fetch() {
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    const rooms = this.ctx.storage.sql
      .exec("SELECT code,mode,talk,seats FROM rooms ORDER BY rowid DESC")
      .toArray();
    pair[1].send(JSON.stringify({ rooms }));
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  update(code: string, room: Listing | null) {
    const db = this.ctx.storage.sql;
    if (room) {
      db.exec(
        "INSERT OR REPLACE INTO rooms VALUES(?,?,?,?)",
        code,
        room.mode,
        room.talk,
        room.seats,
      );
    } else {
      db.exec("DELETE FROM rooms WHERE code=?", code);
    }
    const delta = JSON.stringify({ code, room });
    for (const ws of this.ctx.getWebSockets()) {
      if (ws.readyState === 1) ws.send(delta);
    }
  }

  webSocketMessage(ws: WebSocket) {
    ws.close(1008, "Read only");
  }
  webSocketClose(ws: WebSocket) {
    ws.close(1000);
  }
}
