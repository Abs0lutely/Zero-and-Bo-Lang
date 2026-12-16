export const modes = [
  "贪婪时刻",
  "暗标战争",
  "最小唯一数",
  "三线争夺",
  "循环克制",
  "猜心博弈",
];
export const styles = ["激进型", "保守型", "随机型", "自适应型"];
export const talks = ["开放交流", "仅表情", "完全隔离"];
export const emojis = ["🙂", "😅", "😏", "🤨", "😡", "🤐", "😜", "😰"];
export const hands = ["石头", "布", "剪刀"];
export const defaults = [5, 7, 10, 5, 15, 10];
export const variants = [
  ["每秒 +100", "每秒 +1,000", "每秒 +10,000"],
  ["逐轮揭晓", "公开顺序"],
  ["1 至 20", "1 至 10"],
  ["30 / 30 / 40", "10 / 20 / 70"],
  ["常规对局", "公开出招频率"],
  ["猜中左侧 +20", "左右均为 +10"],
];
export type Config = {
  mode: number;
  rounds: number;
  seconds: number;
  talk: number;
  variant: number;
};
export function config(mode = 0): Config {
  return {
    mode,
    rounds: defaults[mode],
    seconds: 30,
    talk: 0,
    variant: mode === 0 ? 1 : 0,
  };
}
export type Player = {
  id: string;
  name: string;
  bot: number;
  score: number;
  budget: number;
  miss: number;
  auto: boolean;
  away: boolean;
};
export const human = (id: string, name: string, bot = -1): Player => ({
  id,
  name,
  bot,
  score: 0,
  budget: 100,
  miss: 0,
  auto: false,
  away: false,
});
export type Move = number[];
export type Log = {
  moves: Move[];
  delta: number[];
  reasons: string[];
  elapsed: number;
  target: number;
};
export const unit = 420; // LCM(1,...,7)
export const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);
export function fmt(v: number, signed = true) {
  const t = Math.abs(v),
    r = t % unit;
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  const g = gcd(r, unit);
  return (
    (v < 0 ? "−" : signed && v > 0 ? "+" : "") +
    (t >= unit || !r ? Math.floor(t / unit).toLocaleString("en-US") : "") +
    (r ? " " + r / g + "/" + unit / g : "")
  );
}
export const rand = (n: number) => Math.floor(Math.random() * n);
export const range = (n: number) => Array.from({ length: n }, (_, i) => i);
export const rate = (c: Config) => [100, 1000, 10000][c.variant];
export const zones = (c: Config) => (c.variant ? [10, 20, 70] : [30, 30, 40]);
export const count = (a: number[], x: number) =>
  a.filter((v) => v === x).length;
const top = (a: number[]) => a.indexOf(Math.max(...a));
const frequent = (a: number[], n: number) =>
  top(range(n).map((i) => count(a, i)));
export function describe(m: number, a: Move) {
  const [x, y] = a;
  return [
    x ? (x / 1000).toFixed(2) + " 秒抢得" : "等待",
    x + " 枚",
    String(x),
    a.join(" / "),
    hands[x],
    "藏" + (x ? "右" : "左") + " · 猜" + (y ? "右" : "左"),
  ][m];
}
export function valid(c: Config, a: Move, p: Player) {
  if (
    !Array.isArray(a) ||
    a.length !== [1, 1, 1, 3, 1, 2][c.mode] ||
    !a.every((v) => Number.isInteger(v) && v >= 0 && v <= 100)
  )
    return false;
  return [
    a[0] === 1,
    a[0] <= p.budget,
    a[0] > 0 && a[0] <= (c.variant ? 10 : 20),
    sum(a) === 100,
    a[0] < 3,
    a.every((v) => v < 2),
  ][c.mode];
}
export function settle(c: Config, moves: Move[], target = 0) {
  const n = moves.length,
    d = Array(n).fill(0) as number[],
    x = moves.map((a) => a[0]);
  function award(i: number, v: number) {
    if (i < 0) return;
    for (let k = 0; k < n; k++)
      d[k] += k === i ? v * unit : (-v * unit) / (n - 1);
  }
  function high(a: number[], v: number) {
    const i = top(a);
    if (count(a, a[i]) === 1) award(i, v);
  }
  switch (c.mode) {
    case 0:
      award(
        x.findIndex((v) => v > 0),
        Math.floor(Math.max(...x) / 1000) * rate(c),
      );
      break;
    case 1:
      high(x, target);
      break;
    case 2:
      award(x.indexOf(Math.min(...x.filter((v) => count(x, v) === 1))), 100);
      break;
    case 3:
      zones(c).forEach((v, i) =>
        high(
          moves.map((a) => a[i]),
          v,
        ),
      );
      break;
    case 4:
      x.forEach((a, i) =>
        x.forEach((b) => (d[i] += [0, 10, -10][(a - b + 3) % 3] * unit)),
      );
      break;
    case 5:
      moves.forEach(([, guess], i) => {
        const j = (i + 1) % n,
          points = (guess !== x[j] ? -10 : guess || c.variant ? 10 : 20) * unit;
        d[i] += points;
        d[j] -= points;
      });
      break;
  }
  if (sum(d) !== 0 || !d.every(Number.isSafeInteger)) throw Error("积分异常");
  return d;
}
export type Plan = { move: Move; why: string; delay: number };
export function decide(
  c: Config,
  ps: Player[],
  logs: Log[],
  i: number,
  target: number,
  style: number,
): Plan {
  const n = ps.length,
    recent = logs.slice(-5);
  const hist = recent.flatMap((l) =>
    l.moves.filter((_, j) => j !== i).map((a) => a[0]),
  );
  const smart = style === 3 && !!recent.length;
  const pick = (a: number[]) => a[style];
  const plan = (move: Move, why: string, delay = 650 + rand(1300)) => ({
    move,
    why,
    delay,
  });
  const mix = "按随机分布选择，不根据本轮对手的行动调整。";
  switch (c.mode) {
    case 0: {
      const limit = c.seconds * 1000;
      const last = recent.map((l) => l.elapsed);
      const t = smart
        ? sum(last) / last.length - 300 + rand(800) - 400
        : limit *
          ([0.045, 0.35, 0.04, 0.17][style] +
            Math.random() * [0.14, 0.5, 0.95, 0.28][style]);
      const delay = Math.min(limit - 10, Math.max(1050, Math.round(t)));
      return plan(
        [1],
        smart
          ? "依据最近 " + last.length + " 轮的平均结束时间，尝试提前抢夺。"
          : [
              "优先抢到奖金，愿意放弃后续增长。",
              "多等几秒，争取一次获得更高收益。",
              mix,
              "没有历史数据，先选择中等等待时间。",
            ][style],
        delay,
      );
    }
    case 1: {
      const b = ps[i].budget,
        remain = c.rounds - logs.length,
        avg = b / remain,
        weight = target / ((c.rounds + 1) / 2);
      const bid = pick([
        avg * (1 + Math.random()) * weight,
        avg * (0.3 + Math.random() * 0.5) * weight,
        rand(b + 1),
        smart ? (sum(hist) / hist.length) * weight + 1 : avg,
      ]);
      return plan(
        [Math.min(b, remain === 1 && style !== 2 ? b : Math.round(bid))],
        remain === 1 && style !== 2
          ? "最后一轮，用尽剩余筹码。"
          : [
              "提高高价值轮次的投入。",
              "保留筹码，减少早期消耗。",
              mix,
              smart
                ? "参考近期对手均价，再按本轮价值调整。"
                : "先按剩余轮数均分。",
            ][style],
      );
    }
    case 2: {
      const size = c.variant ? 10 : 20;
      const a = smart ? range(size).map((k) => count(hist, k + 1)) : [],
        least = a.indexOf(Math.min(...a));
      return plan(
        [1 + pick([rand(3), 2 + rand(5), rand(size), smart ? least : rand(5)])],
        [
          "优先争夺最小的三个数字。",
          "避开最热门的 1 和 2。",
          mix,
          smart ? "选择近期出现最少的数中最小的一个。" : "先从小数字试探。",
        ][style],
      );
    }
    case 3: {
      const base = zones(c);
      const totals = base.map((_, k) =>
        sum(recent.flatMap((l) => l.moves.map((a, j) => (i === j ? 0 : a[k])))),
      );
      const key = smart ? top(base.map((v, k) => v / (1 + totals[k]))) : 2;
      const a = rand(101),
        b = rand(101 - a);
      const move = [
        [10, 10, 80],
        [33, 33, 34],
        [a, b, 100 - a - b],
        base.map((_, k) => (k === key ? 60 : 20)),
      ][style];
      return plan(
        move,
        [
          "集中资源争夺第三个区域。",
          "平均分配，避免押注单一区域。",
          mix,
          smart ? "偏向近期单位投入对应分值最高的区域。" : "先争取高分区域。",
        ][style],
      );
    }
    case 4: {
      const common = frequent(hist, 3);
      return plan(
        [
          pick([
            rand(10) < 7 ? 0 : rand(3),
            (recent.at(-1)?.moves[i][0] ?? rand(3)) % 3,
            rand(3),
            smart ? (common + 1) % 3 : rand(3),
          ]),
        ],
        [
          "偏好石头，偶尔换招。",
          "沿用上一轮的出招。",
          mix,
          smart
            ? "近期对手的 " +
              hist.length +
              " 次出招中，" +
              hands[common] +
              " 出现 " +
              count(hist, common) +
              " 次，选择克制它的招式。"
            : "先随机试探。",
        ][style],
      );
    }
    default: {
      const hidden = recent.map((l) => l.moves[(i + 1) % n][0]),
        guesses = recent.map((l) => l.moves[(i + n - 1) % n][1]);
      return plan(
        [
          pick([
            rand(2),
            1,
            rand(2),
            smart ? 1 - frequent(guesses, 2) : rand(2),
          ]),
          pick([0, 1, rand(2), smart ? frequent(hidden, 2) : rand(2)]),
        ],
        [
          "优先猜左，争取高回报。",
          "藏右并猜右，避开左侧风险。",
          mix,
          smart ? "避开上家常猜的位置，并预测下家常藏的位置。" : "先随机试探。",
        ][style],
      );
    }
  }
}
