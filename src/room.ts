import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import {
  config,
  decide,
  emojis,
  human,
  range,
  settle,
  valid,
  variants,
  rand,
  type Config,
  type Player,
  type Move,
  type Log,
  type Plan,
} from "./game";
export const hash = (value: string) =>
  bytesToHex(sha256(new TextEncoder().encode(value)));
export const uid = () => bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
export const lock = (key: string, a: Move, salt: string) =>
  hash(JSON.stringify([key, a, salt]));
export type Summary = { c: Config; logs: Log[]; ps: Player[] };
export type Chat = { id: string; text: string; time: number; emoji: boolean };
export type State = Summary & {
  host: string;
  phase: "lobby" | "turn" | "show" | "end";
  key: string;
  start: number;
  until: number;
  targets: number[];
  chat: Chat[];
  muted: string[];
  before?: Summary;
  change: string;
  at: number;
};
export type View = State & { locked: string[]; opening: boolean };
export type Cmd =
  | { type: "set"; c: Config }
  | { type: "bot"; style: number; id?: string }
  | { type: "remove" | "mute"; id: string }
  | { type: "start" | "next" | "leave" | "back" | "experiment" | "again" }
  | { type: "say"; text: string; emoji: boolean }
  | { type: "grab"; key: string }
  | { type: "seal"; key: string; digest: string }
  | { type: "open"; key: string; move: Move; salt: string };
export const defaultsMove: Move[] = [[0], [0], [1], [33, 33, 34], [0], [0, 0]];
export function settings(c: Config) {
  return (
    c &&
    Number.isInteger(c.mode) &&
    variants[c.mode] &&
    Number.isInteger(c.variant) &&
    variants[c.mode][c.variant] &&
    [0, 1, 2].includes(c.talk) &&
    [10, 15, 20, 30, 45, 60].includes(c.seconds) &&
    Number.isInteger(c.rounds) &&
    c.rounds >= 1 &&
    c.rounds <= 20
  );
}
const sample = (c: Config, ps: Player[], logs: Log[]) =>
  structuredClone({ c, ps, logs });
const bots = [
  "赤焰",
  "青岚",
  "流星",
  "灵犀",
  "北辰",
  "白露",
  "飞羽",
  "海棠",
  "星河",
  "长风",
];
function insist(ok: unknown, msg = "操作无效") {
  if (!ok) throw new Error(msg);
}
export class Room {
  listed = false;
  manualReveal = false;
  ready: string[] = [];
  s: State = {
    host: "",
    phase: "lobby",
    key: "",
    start: 0,
    until: 0,
    targets: [],
    chat: [],
    muted: [],
    change: "",
    at: 0,
    c: config(),
    ps: [],
    logs: [],
  };
  plans: Record<string, Plan> = {};
  sealed: Record<string, string> = {};
  moves: Record<string, Move> = {};
  revealBy = 0;
  offline: Record<string, number> = {};
  knocked = new Set<string>();
  constructor(c = config()) {
    this.s.c = c;
  }
  view(id: string, now = Date.now()): View {
    const s = this.s;
    const locked = (
      s.phase === "show" ? this.ready : Object.keys(this.sealed)
    ).filter((k) => s.c.talk !== 2 || k === id);
    return {
      ...s,
      at: now,
      locked,
      opening: !!this.revealBy,
      targets:
        s.c.mode === 1
          ? s.targets.slice(
              0,
              s.c.variant
                ? s.targets.length
                : s.logs.length + Number(s.phase === "turn"),
            )
          : [],
      chat: s.c.talk === 2 ? [] : s.chat,
    };
  }
  // Only completed rounds survive an unplanned change of peer authority.
  restore(v: View, host: string, now: number) {
    const { opening, locked, ...s } = structuredClone(v);
    this.s = s;
    this.ready = s.phase === "show" ? locked : [];
    s.host = host;
    s.ps.forEach((p) => {
      if (p.id !== host && p.bot < 0 && !p.away) this.offline[p.id] = now;
    });
    if (s.phase === "turn") {
      const left = range(s.c.rounds)
        .map((i) => i + 1)
        .filter((v) => !s.targets.includes(v));
      while (left.length) s.targets.push(left.splice(rand(left.length), 1)[0]);
      this.turn(now);
    }
  }
  join(id: string, name: string) {
    const s = this.s;
    insist(!this.knocked.has(id), "你已被移出房间");
    delete this.offline[id];
    const p = s.ps.find((x) => x.id === id);
    if (p) {
      p.away = false;
      if (!s.ps.some((q) => q.id === s.host && !q.away)) s.host = id;
      return;
    }
    insist(s.phase === "lobby", "对局已开始，请等待房主返回房间");
    insist(s.ps.length < 8, "房间已满");
    insist(typeof name === "string" && name.trim(), "请输入昵称");
    if (!s.host || !s.ps.some((q) => q.id === s.host && !q.away)) s.host = id;
    s.ps.push(human(id, name.trim().slice(0, 12)));
  }
  disconnect(id: string, now: number) {
    this.offline[id] = now;
  }
  replace(p: Player) {
    const s = this.s;
    p.away = true;
    if (s.host === p.id)
      s.host = s.ps.find((q) => q.bot < 0 && !q.away)?.id || p.id;
    if (s.phase === "lobby") {
      s.ps = s.ps.filter((q) => q !== p);
      if (!s.ps.some((q) => q.bot < 0)) s.host = "";
    } else if (s.phase === "turn" && !p.auto) {
      p.auto = true;
      if (!this.sealed[p.id]) {
        this.plan(p, s.ps.indexOf(p));
        const plan = this.plans[p.id];
        if (s.c.mode === 0)
          plan.delay = Math.max(plan.delay, Date.now() - s.start + 450);
      }
    }
  }
  act(id: string, a: Cmd, now = Date.now()) {
    const s = this.s,
      p = s.ps.find((q) => q.id === id);
    if (!p || p.bot >= 0 || p.away) throw Error("尚未加入房间");
    const owner = s.host === id;
    if (a.type === "leave") {
      this.replace(p);
      return;
    }
    if (a.type === "say") {
      insist(
        s.c.talk !== 2 &&
          typeof a.text === "string" &&
          typeof a.emoji === "boolean" &&
          (a.emoji ? emojis.includes(a.text) : s.c.talk === 0) &&
          !s.muted.includes(id),
        "当前不可发言",
      );
      insist(a.text.trim() && a.text.length <= 100, "请输入 1 至 100 个字符");
      insist(
        !s.chat.some((x) => x.id === id && now - x.time < 850),
        "请稍后再发",
      );
      s.chat = [
        ...s.chat.slice(-39),
        { id, text: a.text.trim(), emoji: a.emoji, time: now },
      ];
      return;
    }
    if (a.type === "grab" || a.type === "seal" || a.type === "open") {
      insist(
        s.phase === "turn" && a.key === s.key && now >= s.start && !p.auto,
        "本轮尚未开始或已结束",
      );
      if (a.type === "grab") {
        insist(
          s.c.mode === 0 && now - s.start >= 1000 && now < s.until,
          "奖金尚未开放或已结束",
        );
        if (!this.robotGrab(now)) this.finish(now, id);
      } else if (a.type === "seal") {
        insist(
          s.c.mode !== 0 &&
            !this.revealBy &&
            now < s.until &&
            !this.sealed[id] &&
            typeof a.digest === "string" &&
            /^[a-f0-9]{64}$/.test(a.digest),
          "无法重复提交或已超时",
        );
        this.sealed[id] = a.digest;
      } else {
        insist(
          this.revealBy &&
            now < this.revealBy &&
            !this.moves[id] &&
            valid(s.c, a.move, p) &&
            lock(s.key, a.move, a.salt) === this.sealed[id],
          "出招校验失败",
        );
        this.moves[id] = a.move;
      }
      this.tick(now);
      return;
    }
    if (a.type === "next") {
      insist(s.phase === "show");
      if (!this.ready.includes(id)) this.ready.push(id);
      this.tick(now);
      return;
    }
    insist(owner, "仅房主可操作");
    if (a.type === "mute") {
      s.muted = s.muted.includes(a.id)
        ? s.muted.filter((k) => k !== a.id)
        : [...s.muted, a.id];
      return;
    }
    if (a.type === "back") {
      insist(s.phase === "end");
      s.phase = "lobby";
      s.logs = [];
      s.before = undefined;
      s.change = "";
      s.ps = s.ps.filter((q) => !q.away).map((q) => human(q.id, q.name, q.bot));
      return;
    }
    if (a.type === "experiment" || a.type === "again") {
      insist(s.phase === "end");
      s.before = sample(s.c, s.ps, s.logs);
      s.change = "同规则再战";
      if (a.type === "experiment") {
        if (s.c.mode === 0) {
          s.c.talk = s.c.talk === 2 ? 0 : 2;
          s.change = "交流环境";
        } else {
          s.c.variant = 1 - s.c.variant;
          s.change = [
            "",
            "目标可见性",
            "可选范围",
            "区域分值",
            "频率提示",
            "命中奖励",
          ][s.c.mode];
        }
      }
      this.begin(now);
      return;
    }
    insist(s.phase === "lobby", "对局中不可调整");
    switch (a.type) {
      case "set":
        insist(settings(a.c));
        if (s.c.talk !== a.c.talk) s.chat = [];
        s.c = { ...a.c };
        break;
      case "bot": {
        insist([0, 1, 2, 3].includes(a.style));
        const q = s.ps.find((x) => x.id === a.id);
        if (q) {
          insist(q.bot >= 0);
          q.bot = a.style;
        } else {
          insist(s.ps.length < 8, "房间已满");
          const available = bots.filter(
            (name) => !s.ps.some((p) => p.name === name),
          );
          s.ps.push(human(uid(), available[rand(available.length)], a.style));
        }
        break;
      }
      case "remove":
        insist(a.id !== id);
        s.ps = s.ps.filter((q) => q.id !== a.id);
        this.knocked.add(a.id);
        break;
      case "start":
        insist(s.ps.length >= 2, "请邀请好友或添加电脑");
        this.begin(now);
        break;
      default:
        throw Error("未知操作");
    }
  }
  begin(now: number) {
    const s = this.s;
    s.logs = [];
    s.chat = [];
    s.ps = s.ps.map((p) => ({
      ...human(p.id, p.name, p.bot),
      away: p.away,
      auto: p.away,
    }));
    const pool = range(s.c.rounds).map((k) => k + 1);
    s.targets = range(s.c.rounds).map(
      () => pool.splice(rand(pool.length), 1)[0],
    );
    if (s.c.mode === 1 && s.before)
      s.targets = s.before.logs.map((l) => l.target);
    this.turn(now);
  }
  plan(p: Player, i: number) {
    const s = this.s;
    this.plans[p.id] = decide(
      s.c,
      s.ps,
      s.logs,
      i,
      s.targets[s.logs.length],
      p.auto ? 2 : p.bot,
    );
  }
  turn(now: number) {
    const s = this.s;
    s.phase = "turn";
    s.key = uid();
    s.start = now + (s.c.mode === 0 ? 2200 : 0);
    s.until = s.start + s.c.seconds * 1000;
    this.plans = {};
    this.moves = {};
    this.sealed = {};
    this.revealBy = 0;
    s.ps.forEach((p, i) => {
      if (p.auto || p.bot >= 0) this.plan(p, i);
    });
  }
  robotGrab(now: number) {
    const s = this.s,
      best = Object.entries(this.plans).sort(
        (a, b) => a[1].delay - b[1].delay,
      )[0];
    if (
      best &&
      s.start + best[1].delay < s.until &&
      s.start + best[1].delay <= now
    ) {
      this.finish(s.start + best[1].delay, best[0]);
      return true;
    }
    return false;
  }
  tick(now = Date.now()) {
    const s = this.s;
    let dirty = false;
    for (const [id, t] of Object.entries(this.offline)) {
      if (
        now - t > 15000 &&
        s.ps.some((p) => p.bot < 0 && !p.away && !(p.id in this.offline))
      ) {
        const p = s.ps.find((q) => q.id === id);
        if (p) this.replace(p);
        delete this.offline[id];
        dirty = true;
      }
    }
    if (s.phase === "show") {
      const allReady =
        this.ready.length > 0 &&
        s.ps.every(
          (p) => p.bot >= 0 || p.auto || p.away || this.ready.includes(p.id),
        );
      if (!allReady && (this.manualReveal || now < s.until)) return dirty;
      this.ready = [];
      if (s.logs.length >= s.c.rounds) s.phase = "end";
      else this.turn(now);
      return true;
    }
    if (s.phase !== "turn") return dirty;
    if (s.c.mode === 0) {
      if (this.robotGrab(now)) return true;
      if (now >= s.until) {
        this.finish(s.until);
        return true;
      }
      return dirty;
    }
    for (const [k, v] of Object.entries(this.plans)) {
      if (!this.sealed[k] && now >= s.start + v.delay) {
        this.sealed[k] = "bot";
        this.moves[k] = v.move;
        dirty = true;
      }
    }
    if (
      !this.revealBy &&
      (now >= s.until || s.ps.every((p) => this.sealed[p.id]))
    ) {
      this.revealBy = now + 3500;
      dirty = true;
    }
    if (
      this.revealBy &&
      (now >= this.revealBy ||
        s.ps.every((p) => !this.sealed[p.id] || this.moves[p.id]))
    ) {
      this.finish(now);
      return true;
    }
    return dirty;
  }
  finish(now: number, winner?: string) {
    const s = this.s,
      c = s.c,
      reasons: string[] = [],
      elapsed = now - s.start;
    const moves = s.ps.map((p) => {
      const move = this.moves[p.id];
      const missing = !move && c.mode !== 0;
      reasons.push(
        missing
          ? c.mode === 4
            ? "超时，随机出招。"
            : "超时，使用默认行动。"
          : this.plans[p.id]?.why || "",
      );
      p.miss = missing ? p.miss + 1 : 0;
      if (p.miss >= 2) p.auto = true;
      return c.mode === 0
        ? [p.id === winner ? elapsed : 0]
        : move || (c.mode === 4 ? [rand(3)] : defaultsMove[c.mode]);
    });
    const target = c.mode === 1 ? s.targets[s.logs.length] : 0;
    const delta = settle(c, moves, target);
    s.ps.forEach((p, i) => {
      p.score += delta[i];
      if (c.mode === 1) p.budget -= moves[i][0];
    });
    s.logs.push({ moves, delta, reasons, elapsed, target });
    s.phase = "show";
    this.ready = [];
    s.until = this.manualReveal ? 0 : now + 15000;
    this.revealBy = 0;
    this.sealed = {};
    this.moves = {};
    this.plans = {};
  }
}
