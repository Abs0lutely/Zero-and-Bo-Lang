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

const between = (low: number, high: number) =>
  low + Math.random() * (high - low);
const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));
function weighted(weights: number[]) {
  let draw = Math.random() * sum(weights);
  for (const [j, w] of weights.entries()) if ((draw -= w) < 0) return j;
  return weights.length - 1;
}
function median(values: number[]) {
  const a = [...values].sort((x, y) => x - y);
  return (a[Math.floor((a.length - 1) / 2)] + a[Math.floor(a.length / 2)]) / 2;
}
function plan(move: Move, why: string, delay = 650 + rand(1300)): Plan {
  return { move, why, delay };
}

function bid(
  c: Config,
  budget: number,
  remaining: number,
  target: number,
  hist: number[],
  style: number,
) {
  const value = target / c.rounds;
  const fair = (budget / remaining) * ((2 * target) / (c.rounds + 1));
  // A single overbid must not inflate a whole table's subsequent bids.
  const market = hist.length ? median(hist) : fair;
  const anchor = 0.65 * fair + 0.35 * clamp(market, 0.5 * fair, 1.5 * fair);
  const cap = Math.min(
    budget,
    Math.ceil((style === 2 ? 12 : 19) + value * (style === 2 ? 26 : 36)),
  );
  if (remaining === 1) {
    const reserve = Math.round(
      budget * between(0, [0.14, 0.33, 0.45, 0.22][style]),
    );
    const amount = Math.min(budget - reserve, style === 2 ? cap : budget);
    return plan(
      [amount],
      "末轮在剩余预算内竞价，留下 " + (budget - amount) + " 枚筹码。",
    );
  }
  const amount = Math.min(
    cap,
    Math.round(
      [
        fair * between(1.02, 1.68),
        fair * between(0.52, 1.04),
        fair * between(0.1, 1.85),
        anchor * between(0.81, 1.29),
      ][style],
    ),
  );
  return plan(
    [amount],
    [
      "以目标价值为基准，增加竞争投入。",
      "按剩余轮数分摊预算，留出余量。",
      "按目标价值随机出价，本轮上限 " + cap + " 枚。",
      hist.length
        ? "以近期对手出价中位数 " +
          market +
          " 为参考，用目标价值和预算约束出价。"
        : "按目标价值与每轮预算试探。",
    ][style],
  );
}

function mind(c: Config, n: number, recent: Log[], i: number, style: number) {
  const next = (i + 1) % n,
    prev = (i + n - 1) % n;
  const equilibrium = c.variant ? 0.5 : 0.4;
  const conceal = recent.map((l) => l.moves[next][0]),
    guesses = recent.map((l) => l.moves[prev][1]);
  const twice = (f: (l: Log) => boolean) =>
    recent.length >= 2 && recent.slice(-2).every(f);
  const exposed = twice((l) => l.moves[i][0] === l.moves[prev][1]);
  const missed = twice((l) => l.moves[i][1] !== l.moves[next][0]);
  // Shrink small samples toward equilibrium. Hiding avoids the previous
  // neighbour's bias, guessing follows the next neighbour's bias.
  const bias = (a: number[]) =>
    (count(a, 0) - equilibrium * a.length) / (a.length + 2);
  const strength = [0.46, 0.52, 0.2, 0.92][style];
  const drift = [0.14, -0.12, 0.03, 0][style] / (1 + recent.length);
  const left = (p: number) => (Math.random() < clamp(p, 0.12, 0.88) ? 0 : 1);
  const hide = left(
    equilibrium + drift - (strength + (exposed ? 0.42 : 0)) * bias(guesses),
  );
  const guess = left(
    equilibrium + drift + (strength + (missed ? 0.42 : 0)) * bias(conceal),
  );
  return plan(
    [hide, guess],
    (exposed ? "连续被猜中，加强对上家偏好的规避。" : "") +
      (missed ? "连续猜错，加大下家近期藏位的权重。" : "") +
      "以左侧 " +
      Math.round(equilibrium * 100) +
      "% 为基准，分别随机决定藏位与预测。",
  );
}

function grab(c: Config, n: number, recent: Log[], i: number, style: number) {
  const floor = 1000 + rand(601);
  const limit = c.seconds * 1000;
  const typical = recent.length ? median(recent.map((l) => l.elapsed)) : 2600;
  const lead = rand(181);
  // Partial adjustment with an independent baseline prevents the observed
  // minimum of a group from becoming the next group's common target.
  const adjusted =
    between(1300, 4750) * 0.8 + 0.2 * clamp(typical, 1500, 5000) - lead;
  const conservative =
    n > 2
      ? between(1200, Math.max(3500, 5400 - 200 * n))
      : between(1700, limit * 0.66);
  const time = [
    between(1010, 3740),
    conservative,
    between(1000, 4800),
    Math.max(floor, adjusted),
  ][style];
  const relax = (recent.at(-1)?.delta[i] ?? 0) > 0 ? rand(950) : 0;
  const delay = Math.round(Math.min(limit - 1, time + relax));
  return plan(
    [1],
    [
      "偏早出手，同时随机改变等待时间。",
      "保留等待收益，按参与人数限制最长等待。",
      "在可抢时间窗内随机出手。",
      "参考近期结束时间的中位数，随机设定下限，最多提前 180 毫秒。",
    ][style] + (relax ? "上轮获胜，本轮多等片刻。" : ""),
    delay,
  );
}

function unique(
  c: Config,
  recent: Log[],
  hist: number[],
  i: number,
  style: number,
) {
  const limit = c.variant ? 10 : 20;
  const repeated =
    recent.length >= 2 &&
    recent[0].moves.some(
      (_, j) => j !== i && recent.slice(-2).every((l) => l.moves[j][0] === 1),
    );
  const won = recent
    .slice(-3)
    .some((l) =>
      l.moves.some((a, j) => j !== i && a[0] === 1 && l.delta[j] > 0),
    );
  if (
    style === 3 &&
    (repeated || won) &&
    Math.random() < (repeated ? 0.81 : 0.62)
  )
    return plan([1], "近期有人反复选 1 或靠 1 赢分，尝试封堵。");
  const choices = [
    [5, 3, 2, 1],
    [1, 2, 2, 4, 4, 3, 2],
    range(limit).map(() => 1),
    range(6).map((k) => 1 / ((k + 1) ** 0.7 * (1 + count(hist, k + 1)))),
  ];
  const x = 1 + weighted(choices[style]);
  return plan(
    [x],
    [
      "偏向较小数字，偶尔向上试探。",
      "偏向中小数字，也会回到前三位。",
      "从全部可选数字中随机选择。",
      "在 1 至 6 中，给较小且近期较少出现的数字更高权重。",
    ][style],
  );
}

function allocate(c: Config, recent: Log[], i: number, style: number) {
  const values = zones(c);
  const pressure = values.map((_, k) =>
    recent.length
      ? sum(
          recent.map((l) =>
            Math.max(...l.moves.map((a, j) => (i === j ? 0 : a[k]))),
          ),
        ) / recent.length
      : 40,
  );
  const weights = values.map((v, k) => {
    const repeats = recent.filter((l) => top(l.moves[i]) === k).length;
    const appeal = style === 3 ? v / (10 + pressure[k]) : style === 2 ? 1 : v;
    return appeal / (1 + repeats * 0.72);
  });
  const key = weighted(weights),
    second = (key + 1 + rand(2)) % 3,
    rest = 3 - key - second;
  const a = [0, 0, 0];
  a[key] = [55 + rand(30), 44 + rand(8), 34 + rand(53), 48 + rand(29)][style];
  const left = 100 - a[key];
  a[second] =
    style === 1 ? Math.min(a[key], left - 3 - rand(10)) : rand(left + 1);
  a[rest] = left - a[second];
  // After repeatedly winning a zone, explore a different front.
  const streak =
    recent.length >= 3
      ? values.findIndex((_, k) =>
          recent
            .slice(-3)
            .every((l) =>
              l.moves.every((b, j) => i === j || b[k] < l.moves[i][k]),
            ),
        )
      : -1;
  if (streak >= 0 && a[streak] > 25) {
    const shift = a[streak] - 15 - rand(11);
    a[streak] -= shift;
    a[(streak + 1 + rand(2)) % 3] += shift;
    return plan(
      a,
      "连续三轮拿下区域 " + (streak + 1) + "，转移资源试探另一区域。",
    );
  }
  return plan(
    a,
    [
      "按区域价值轮换主攻，随机改变集中度。",
      "优先经营两个区域，给另一区留少量资源。",
      "随机调整重心和次要区域的投入。",
      "比较分值与近期对手的最高投入，降低重复主攻的概率。",
    ][style],
  );
}

function cycle(recent: Log[], hist: number[], i: number, style: number) {
  const last = recent.at(-1),
    before = recent.at(-2);
  if (last && before && style !== 2) {
    const repeated = last.moves.filter(
      ([x], j) =>
        j !== i &&
        before.moves[j][0] === x &&
        [last, before].every((l) => (l.moves[i][0] + 1) % 3 === x),
    );
    if (repeated.length) {
      const counter = repeated[rand(repeated.length)][0];
      return plan(
        [Math.random() < 0.8 ? (counter + 1) % 3 : rand(3)],
        "连续被" + hands[counter] + "克制，切到二阶反制并保留随机变化。",
      );
    }
  }
  if (!last || style === 2 || Math.random() < [0.42, 0.46, 1, 0.27][style])
    return plan([rand(3)], "随机换招，降低可预测性。");
  const common = frequent(hist, 3);
  const pick =
    style === 0
      ? weighted([4, 2, 2])
      : style === 1
        ? last.delta[i] < 0
          ? (last.moves[i][0] + 2) % 3
          : last.moves[i][0]
        : (common + 1) % 3;
  return plan(
    [pick],
    style === 3
      ? "针对近期常见的" + hands[common] + "出招。"
      : style === 1
        ? "根据上一轮输赢决定是否换招。"
        : "偏好石头，同时混入其他招式。",
  );
}

export function decide(
  c: Config,
  ps: Player[],
  logs: Log[],
  i: number,
  target: number,
  style: number,
): Plan {
  const recent = logs.slice(-5);
  const hist = recent.flatMap((l) =>
    l.moves.filter((_, j) => j !== i).map((a) => a[0]),
  );
  switch (c.mode) {
    case 0:
      return grab(c, ps.length, recent, i, style);
    case 1:
      return bid(c, ps[i].budget, c.rounds - logs.length, target, hist, style);
    case 2:
      return unique(c, recent, hist, i, style);
    case 3:
      return allocate(c, recent, i, style);
    case 4:
      return cycle(recent, hist, i, style);
    default:
      return mind(c, ps.length, recent, i, style);
  }
}
