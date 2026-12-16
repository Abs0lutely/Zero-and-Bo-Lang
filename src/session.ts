import { roomCode } from "./lobby";
import Peer, { type DataConnection } from "peerjs";
import { Room, hash, uid, lock, type View, type Cmd } from "./room";
import { type Config, type Move } from "./game";
const env = import.meta.env;
export function endpoint(raw: string) {
  if (!raw.trim()) return "";
  const url = new URL(raw.trim().replace(/^https:/, "wss:"));
  if (
    (url.protocol !== "wss:" &&
      !(
        url.protocol === "ws:" &&
        ["127.0.0.1", "localhost"].includes(url.hostname)
      )) ||
    url.username ||
    url.password ||
    url.hash ||
    url.search ||
    url.pathname !== "/"
  )
    throw Error("请输入有效的 wss:// 服务地址");
  return url.origin;
}
export const defaultServer = endpoint(
  env.VITE_GAME_SERVER ??
    (env.PROD ? "wss://zero-and-bo-lang.bakshade.workers.dev" : ""),
);
// Older versions wrote an empty entry even when only the nickname changed.
export function savedServer(): string {
  const stored = localStorage.getItem("zbl-server");
  return stored === "direct" ? "" : stored || defaultServer;
}
export function saveServer(value: string) {
  const url = endpoint(value);
  if (url === defaultServer) localStorage.removeItem("zbl-server");
  else localStorage.setItem("zbl-server", url || "direct");
  return url;
}
const prefix = "zbl-v1-";
const peerOptions = env.VITE_PEER_PORT
  ? {
      host: location.hostname,
      port: Number(env.VITE_PEER_PORT),
      secure: false,
      path: "/",
    }
  : {};
export type Options = {
  server: string;
  code: string;
  create: boolean;
  solo: boolean;
  listed: boolean;
  c: Config;
  name: string;
  token: string;
};
type Packet = { view?: View; error?: string; exit?: boolean };
type Wire = { hello?: string; name?: string; cmd?: Cmd };
const saved = (name: string) =>
  JSON.parse(sessionStorage.getItem(name) || "null");
export class Session {
  opt: Options;
  id: string;
  room?: Room;
  peer?: Peer;
  link?: DataConnection;
  ws?: WebSocket;
  clients = new Map<string, DataConnection>();
  timer = 0;
  retry = 0;
  collisions = 0;
  retryCode() {
    if (!this.opt.create || this.current || this.collisions++ >= 10)
      return false;
    this.opt.code = roomCode();
    return true;
  }
  current?: View;
  closed = false;
  ready = false;
  opened = "";
  update: (s: View) => void;
  status: (s: string) => void;
  alert: (s: string) => void;
  constructor(
    opt: Options,
    update: (s: View) => void,
    status: (s: string) => void,
    alert: (s: string) => void,
  ) {
    this.opt = opt;
    this.id = hash(opt.token);
    this.update = update;
    this.status = status;
    this.alert = alert;
  }
  start(resume = false) {
    const o = this.opt;
    const snap = resume ? (saved("state-" + o.code) as View) : null;
    if (snap && Date.now() - snap.at < 1800000) this.current = snap;
    else if (resume && snap) {
      this.status("房间已过期");
      return;
    }
    if (o.solo) {
      this.lead();
      return;
    }
    if (o.server) {
      this.connectServer();
      return;
    }
    this.connectPeer(o.create && (!resume || !!this.current));
  }
  connectServer() {
    this.status("正在连接对局服务器…");
    const ws = (this.ws = new WebSocket(
      this.opt.server + "/room/" + this.opt.code,
    ));
    ws.onopen = () => ws.send(JSON.stringify(this.opt));
    ws.onmessage = (e) => {
      try {
        if (this.ws !== ws || this.closed) return;
        const packet = JSON.parse(e.data);
        if (packet.taken && this.retryCode()) {
          ws.close();
          this.connectServer();
          return;
        }
        this.packet(packet);
      } catch {
        this.status("服务器消息格式错误");
        this.stop();
      }
    };
    ws.onclose = () => {
      if (this.ws === ws && !this.closed) this.reconnect();
    };
  }
  connectPeer(lead: boolean) {
    if (this.closed) return;
    this.status(lead ? "正在建立联机房间…" : "正在连接房主…");
    const o = this.opt;
    const peer = (this.peer = lead
      ? new Peer(prefix + o.code, peerOptions)
      : new Peer(peerOptions));
    let failed = false;
    const fail = () => {
      if (this.closed || this.peer !== peer || failed) return;
      failed = true;
      if (!this.current) {
        peer.destroy();
        this.status("直连失败，请核对房间码或在设置中配置联机服务器");
        return;
      }
      this.reconnect();
    };
    window.setTimeout(() => {
      if (!this.ready && this.peer === peer) fail();
    }, 18000);
    peer.on("disconnected", () => {
      if (!this.closed && !peer.destroyed && peer.disconnected)
        peer.reconnect();
    });
    peer.on("error", (e) => {
      if (this.room && this.ready) {
        this.alert("信令暂时中断，已连接的玩家可继续游戏");
        return;
      }
      if (e.type === "unavailable-id" && lead && this.retryCode()) {
        failed = true;
        peer.destroy();
        this.connectPeer(true);
        return;
      }
      if (e.type === "unavailable-id" && this.current) {
        failed = true;
        peer.destroy();
        this.connectPeer(false);
        return;
      }
      fail();
    });
    peer.on("open", () => {
      if (this.closed || this.peer !== peer) return;
      if (lead) {
        this.lead();
        return;
      }
      const link = (this.link = peer.connect(prefix + o.code, {
        reliable: true,
        serialization: "binary",
      }));
      link.on("open", () => link.send({ hello: o.token, name: o.name }));
      link.on("data", (d) => this.packet(d as Packet));
      link.on("close", fail);
      link.on("error", fail);
    });
    peer.on("connection", (link) => {
      if (!lead) {
        link.close();
        return;
      }
      let id = "";
      link.on("data", (data) => {
        const d = data as Wire;
        try {
          if (!this.room) return;
          if (!id && d.hello && /^[a-f0-9]{32}$/.test(d.hello) && d.name) {
            const k = hash(d.hello);
            if (k === this.id) throw Error("重复连接");
            this.room.join(k, d.name);
            id = k;
            const old = this.clients.get(k);
            this.clients.set(k, link);
            old?.close();
          } else if (id && this.clients.get(id) === link && d.cmd) {
            this.room.act(id, d.cmd);
            if (d.cmd.type === "leave") {
              this.clients.delete(id);
              link.close();
            }
          } else return;
          this.publish();
        } catch (e) {
          link.send({ error: (e as Error).message, exit: !id });
        }
      });
      link.on("close", () => {
        if (this.clients.get(id) === link) {
          this.clients.delete(id);
          this.room?.disconnect(id, Date.now());
        }
      });
    });
  }
  reconnect() {
    if (this.closed || this.retry) return;
    this.ready = false;
    this.opened = "";
    this.status("连接中断，正在重新连接…");
    const v = this.current;
    const order =
      v?.ps
        .filter((p) => p.id !== v.host && p.bot < 0 && !p.away)
        .findIndex((p) => p.id === this.id) ?? -1;
    this.retry = window.setTimeout(
      () => {
        this.peer?.destroy();
        this.retry = 0;
        if (this.closed) return;
        if (this.opt.server) this.connectServer();
        else this.connectPeer(!!v && (order === 0 || v.host === this.id));
      },
      v?.host === this.id ? 1300 : order === 0 ? 2700 : 4200,
    );
  }
  lead() {
    const o = this.opt,
      r = (this.room = new Room(o.c));
    r.manualReveal = o.solo;
    if (this.current) r.restore(this.current, this.id, Date.now());
    else {
      r.join(this.id, o.name);
      if (o.solo) r.act(this.id, { type: "bot", style: 3 });
    }
    o.create = true;
    this.publish();
    this.timer = window.setInterval(() => {
      if (r.tick()) this.publish();
    }, 80);
  }
  publish() {
    const room = this.room!;
    for (const [id, client] of this.clients) {
      if (!client.open) continue;
      if (!room.s.ps.some((p) => p.id === id)) {
        client.send({ exit: true, error: "你已被移出房间" });
        this.clients.delete(id);
        continue;
      }
      client.send({ view: room.view(id) });
    }
    this.packet({ view: structuredClone(room.view(this.id)) });
  }
  packet(d: Packet) {
    if (this.closed) return;
    if (d.error) this.alert(d.error);
    if (d.exit) {
      this.stop();
      this.status(d.error || "房间已关闭");
      return;
    }
    const v = d.view;
    if (!v) return;
    if (!v.ps.some((p) => p.id === this.id)) {
      this.status("你已离开房间");
      this.stop();
      return;
    }
    this.ready = true;
    this.status("");
    this.current = v;
    sessionStorage.setItem("session", JSON.stringify(this.opt));
    sessionStorage.setItem("state-" + this.opt.code, JSON.stringify(v));
    this.update(v);
    if (v.opening && v.locked.includes(this.id) && this.opened !== v.key) {
      const reveal = saved("reveal");
      if (reveal?.key === v.key) {
        this.opened = v.key;
        this.send(reveal);
      }
    }
  }
  submit(move: Move) {
    const key = this.current!.key,
      salt = uid();
    sessionStorage.setItem(
      "reveal",
      JSON.stringify({ type: "open", key, move, salt }),
    );
    this.send({ type: "seal", key, digest: lock(key, move, salt) });
  }
  send(a: Cmd) {
    if (!this.ready || this.closed) return;
    try {
      if (this.room) {
        this.room.act(this.id, a);
        this.publish();
      } else if (this.ws) this.ws.send(JSON.stringify(a));
      else this.link?.send({ cmd: a });
    } catch (e) {
      this.alert((e as Error).message);
    }
  }
  stop() {
    this.closed = true;
    this.ready = false;
    clearInterval(this.timer);
    clearTimeout(this.retry);
    this.ws?.close();
    this.peer?.destroy();
  }
}
