import {
  describe,
  modes,
  variants,
  rate,
  fmt,
  hands,
  count,
  range,
  sum,
  talks,
  unit,
  zones,
  type Config,
} from "./game";
import { defaultsMove, type Summary } from "./room";
export const art = Object.entries(
  import.meta.glob("./art/*.webp", { eager: true, import: "default" }),
)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, v]) => v as string);
export const labels = [
  "时机博弈",
  "资源管理",
  "群体预期",
  "资源分配",
  "混合策略",
  "心理预测",
];
export const intros = [
  "抢先出手，还是再等等？",
  "秘密出价，争夺高分。",
  "选最小且唯一的数。",
  "分兵三路，争夺区域。",
  "石头剪刀布，随机应变。",
  "隐藏选择，预判对手。",
];
export const lessons = [
  "等待会同时放大收益和风险。如果只看这一轮，继续等到下一秒是否值得，取决于你认为别人会先按的概率。开放交流能改变预期，但承诺并无约束力。",
  "每一枚筹码都有机会成本。赢下一分花掉的筹码，之后就不能再用来争夺七分。对照目标顺序是否公开，比较自己如何为未来留出筹码。",
  "如果所有人都认为 1 最好，1 就可能失效。猜到别人也在猜你的想法，这就是多层次推理。改变数字范围，看看大家的选择会不会更集中。",
  "这是布洛托博弈的一种变体。赢下一处的多余投入不能转移到另一处。观察得分相近的局中，哪种分配最容易被对手针对。",
  "在标准两人对局中，每种招式各以三分之一概率独立出现是一组纳什均衡。相同的频率仍可能藏着可预测的出招顺序，轮流出三招就是一例。",
  "从预测者角度看，猜左的期望收益是 30p − 10，猜右是 10 − 20p，p 为对手藏左的概率。两者相等时 p 为 40%。每条对抗边的混合均衡是藏左和猜左各 40%，对称奖励下均为 50%。",
];
export const examples = [
  "四人局每秒增加 1,000 分，第 12 秒抢到可得 12,000 分，其余三人各失 4,000 分。",
  "两人出价 18 和 12 争夺 5 分。双方都扣除筹码，出 18 的人得 5 分，另一人失 5 分。",
  "五人选了 1、1、2、3、5。两个 1 抵消，选 2 的玩家赢 100 分，其他人各失 25 分。",
  "两人分别投入 40 / 40 / 20 和 30 / 30 / 40。在默认分值下，第一人净得 30 + 30 − 40 = 20 分。",
  "你出石头，另两人都出剪刀。你得 20 分，他们各失 10 分。若三人各出一招，每人净得 0 分。",
  "你猜下家藏左，猜中则按默认规则得 20 分，下家失 20 分。同时，上家的预测也会影响你。",
];
export function rules(c: Config) {
  const share = "赢家所得由其余玩家均摊扣除。";
  return (
    [
      "每秒增加 " +
        rate(c).toLocaleString("en-US") +
        " 分。首秒后开放抢夺，以主持端最先受理为准。超时无人抢夺全员得零分。" +
        share,
      "整局共有 100 枚筹码，所有人秘密出价且都消耗出价。目标为 1 至 " +
        c.rounds +
        " 分，各出现一次。唯一最高价者赢得目标全分，其余每人扣除目标分 ÷（人数 − 1）。最高价并列时全员得 0 分。",
      "在 " +
        variants[2][c.variant] +
        " 内选一个整数。没有重复的最小数字获胜，得 100 分。若全都重复则无人得分。" +
        share,
      "将每轮 100 点资源分到三个区域，分值分别为 " +
        zones(c).join("、") +
        "。逐区比较，唯一最高者得分，并列最高该区无人得分。净分 = 自己赢得的区值之和 − 其他玩家各自赢得区值之和的平均数。五人局中，其他四人共赢 60 分，你赢 40 分，净得 40 − 60 ÷ 4 = 25 分。",
      "石头胜剪刀，剪刀胜布，布胜石头。与每位对手分别比较，胜得 10 分，负失 10 分，平手 0 分。" +
        (c.variant ? "可查看此前全场出招频率。" : ""),
      "按座位顺序，每人藏左或右，同时预测下家。猜中左得 " +
        (c.variant ? 10 : 20) +
        " 分，猜中右得 10 分，猜错失 10 分。被猜者获得相反分数。",
    ][c.mode] +
    (c.mode
      ? (c.mode === 4
          ? " 超时随机出招"
          : " 超时默认「" + describe(c.mode, defaultsMove[c.mode]) + "」") +
        "，连续两次超时由电脑接管本局。"
      : "")
  );
}
export const colors = [
  "#ff6859",
  "#91bcff",
  "#ffcc69",
  "#a2dfbb",
  "#ce9dff",
  "#ff92b9",
  "#80d9e6",
  "#d5d5d5",
];
export const pct = (a: number, b: number) =>
  b ? Math.round((100 * a) / b) + "%" : "—";
export function metrics({ c, ps, logs }: Summary, i: number) {
  const n = logs.length,
    other = (i + 1) % ps.length,
    as = logs.map((l) => l.moves[i]),
    xs = as.map((a) => a[0]),
    all = logs.flatMap((l) => l.moves.map((a) => a[0]));
  const wins = logs.filter((l) => l.delta[i] > 0).length;
  const freq = (k: number) => pct(count(xs, k), n);
  switch (c.mode) {
    case 0:
      return [
        [
          "平均结束",
          (sum(logs.map((l) => l.elapsed)) / n / 1000).toFixed(2) + "s",
        ],
        ["抢到次数", String(wins)],
        ["抢到比例", pct(wins, n)],
      ];
    case 1:
      return [
        ["历轮出价", xs.join(" · ")],
        ["消耗筹码", String(sum(xs))],
        [
          "每枚净收益",
          sum(xs) ? (ps[i].score / unit / sum(xs)).toFixed(2) : "—",
        ],
      ];
    case 2:
      return [
        [
          "热门数字",
          Array.from(new Set(all))
            .sort((a, b) => count(all, b) - count(all, a))
            .slice(0, 3)
            .join(" · "),
        ],
        [
          "重复率",
          pct(
            logs.filter(
              (l, k) =>
                count(
                  l.moves.map((a) => a[0]),
                  xs[k],
                ) > 1,
            ).length,
            n,
          ),
        ],
        [
          "获胜数字",
          logs
            .map((l) => l.moves[l.delta.findIndex((v) => v > 0)]?.[0] || "–")
            .join(" · "),
        ],
      ];
    case 3:
      return range(3).map((k) => [
        "区域 " + (k + 1) + " · 我 / 全场",
        pct(sum(as.map((a) => a[k])), n * 100) +
          " / " +
          pct(
            sum(logs.flatMap((l) => l.moves.map((a) => a[k]))),
            n * 100 * ps.length,
          ),
      ]);
    case 4:
      return [
        ["石 / 布 / 剪", range(3).map(freq).join(" / ")],
        [
          "连续重复",
          pct(xs.slice(1).filter((v, k) => xs[k] === v).length, n - 1),
        ],
        [
          "被克制率",
          pct(
            sum(
              logs.map((l, k) =>
                count(
                  l.moves.map((a) => a[0]),
                  (xs[k] + 1) % 3,
                ),
              ),
            ),
            n * (ps.length - 1),
          ),
        ],
      ];
    default:
      return [
        [
          "藏左 / 猜左",
          freq(0) +
            " / " +
            pct(
              count(
                as.map((a) => a[1]),
                0,
              ),
              n,
            ),
        ],
        [
          "预测准确率",
          pct(logs.filter((l, k) => l.moves[other][0] === as[k][1]).length, n),
        ],
        ["理论左侧概率", c.variant ? "50%" : "40%"],
      ];
  }
}
export const condition = (c: Config) =>
  c.mode === 0 ? talks[c.talk] : variants[c.mode][c.variant];
