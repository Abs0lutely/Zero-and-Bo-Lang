import React, { useState } from "react";
import {
  fmt,
  hands,
  count,
  zones,
  range,
  sum,
  styles,
  describe,
  unit,
  type Log,
  type Config,
  type Player,
} from "./game";
import type { Summary } from "./room";
import { colors, pct, metrics, lessons, condition } from "./content";
import { FlaskConical, Lightbulb } from "lucide-react";
export function Score({ v }: { v: number }) {
  return (
    <strong className={"score " + (v > 0 ? "plus" : v < 0 ? "minus" : "")}>
      {fmt(v)}
    </strong>
  );
}
export function roundSummary(l: Log, c: Config, ps: Player[]) {
  const best = Math.max(...l.delta);
  const leaders = ps
    .flatMap((p, i) => (l.delta[i] === best ? [p.name] : []))
    .join("、");
  const i = l.delta.indexOf(best);
  const x = l.moves.map((a) => a[0]);
  switch (c.mode) {
    case 0:
      return best
        ? leaders +
            " · " +
            describe(0, l.moves[i]) +
            " " +
            fmt(best, false) +
            " 分"
        : "无人抢夺";
    case 1:
      return (
        "目标 " +
        l.target +
        " 分 · " +
        (best ? leaders + " 出价 " : "最高价并列 ") +
        Math.max(...x) +
        " 枚"
      );
    case 2:
      return best ? leaders + " · 最小唯一数 " + x[i] : "无唯一数 · 全员平局";
    case 3:
      return (
        (best ? leaders + " " + fmt(best) : "全员平局") +
        " · " +
        zones(c)
          .map((v, j) => {
            const bids = l.moves.map((a) => a[j]),
              high = Math.max(...bids);
            return (
              j +
              1 +
              "区 " +
              v +
              "分 " +
              (count(bids, high) > 1 ? "平局" : ps[bids.indexOf(high)].name) +
              " 投" +
              high
            );
          })
          .join(" / ")
      );
    default: {
      const key =
        c.mode === 4
          ? hands.map((h, k) => h + count(x, k)).join(" · ")
          : "猜中 " +
            l.moves.filter((a, k) => a[1] === x[(k + 1) % ps.length]).length +
            "/" +
            ps.length +
            " · 藏左 " +
            count(x, 0) +
            " 人";
      return (best ? leaders + " " + fmt(best) : "全员平局") + " · " + key;
    }
  }
}

export function History({ s, explain }: { s: Summary; explain: boolean }) {
  const { ps, c, logs } = s;
  const n = logs.length;
  if (!n) return null;
  const all = logs.flatMap((l) => l.moves.map((a) => a[0]));
  return (
    <section className="history">
      <h4>已揭晓 {n} 轮</h4>
      {c.mode === 2 ? (
        <>
          <small>全场选数次数 · 含重复</small>
          <div className="frequencies">
            {range(c.variant ? 10 : 20).map((k) => (
              <span key={k}>
                {k + 1}
                <b>{count(all, k + 1)} 次</b>
              </span>
            ))}
          </div>
        </>
      ) : c.mode === 5 ? (
        <table>
          <thead>
            <tr>
              <th>座位顺序</th>
              <th>藏左</th>
              <th>猜左</th>
              <th>猜中</th>
            </tr>
          </thead>
          <tbody>
            {ps.map((p, i) => (
              <tr key={p.id}>
                <td>{p.name}</td>
                {[0, 1].map((k) => (
                  <td key={k}>
                    {pct(logs.filter((l) => !l.moves[i][k]).length, n)}
                  </td>
                ))}
                <td>
                  {pct(
                    logs.filter(
                      (l) => l.moves[i][1] === l.moves[(i + 1) % ps.length][0],
                    ).length,
                    n,
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {logs
        .map((l, i) => (
          <details key={i}>
            <summary>
              第 {i + 1} 轮　{roundSummary(l, c, ps)}
            </summary>
            <Round l={l} c={c} ps={ps} explain={explain} />
          </details>
        ))
        .reverse()}
    </section>
  );
}
export function Round({
  l,
  c,
  ps,
  explain = false,
}: {
  explain?: boolean;
  l: Log;
  c: Config;
  ps: Player[];
}) {
  return (
    <div className="round">
      {ps.map((p, i) => (
        <div key={p.id}>
          <div className="line">
            <b>{p.name}</b>
            <span>{describe(c.mode, l.moves[i])}</span>
            <Score v={l.delta[i]} />
          </div>
          {(explain || (p.bot < 0 && !p.auto)) && l.reasons[i] && (
            <p>{l.reasons[i]}</p>
          )}
        </div>
      ))}
      <div className="line">
        <small>本轮得失合计</small>
        <b>Σ = {sum(l.delta) / unit}</b>
      </div>
    </div>
  );
}
function Chart({ ps, logs }: Summary) {
  const lines = ps.map((_, i) => {
    const a = [0];
    logs.forEach((l) => a.push(a.at(-1)! + l.delta[i]));
    return a;
  });
  const max = Math.max(1, ...lines.flat().map(Math.abs));
  return (
    <svg
      className="chart"
      role="img"
      aria-label="各玩家累计得分曲线"
      viewBox="0 0 500 152"
    >
      {range(5).map((i) => (
        <path
          key={i}
          stroke={i === 2 ? "#777" : "#343538"}
          d={"M6 " + (8 + i * 34) + "h488"}
        />
      ))}
      {lines.map((a, i) => (
        <polyline
          key={i}
          points={a
            .map(
              (v, k) =>
                6 + (488 * k) / logs.length + "," + (76 - (68 * v) / max),
            )
            .join(" ")}
          fill="none"
          stroke={colors[i]}
          strokeWidth="2.5"
        />
      ))}
    </svg>
  );
}
export function Review({
  s,
  me,
  before,
  change,
  explain = false,
}: {
  explain?: boolean;
  s: Summary;
  me: string;
  before?: Summary;
  change?: string;
}) {
  const { ps, c, logs } = s;
  const [index, setIndex] = useState(
    Math.max(
      0,
      ps.findIndex((p) => p.id === me),
    ),
  );
  const order = range(ps.length).sort((a, b) => ps[b].score - ps[a].score);
  const metric = (q: Summary) => (
    <div className="metrics">
      {metrics(q, index).map(([k, v]) => (
        <div key={k}>
          <small>{k}</small>
          <b>{v}</b>
        </div>
      ))}
    </div>
  );
  return (
    <div className="review">
      <h3>最终排名</h3>
      {order.map((j, i) => (
        <div className="rank line" key={j}>
          <span style={{ color: colors[j] }}>
            #{order.findIndex((k) => ps[k].score === ps[j].score) + 1}　
            {ps[j].name}
            {ps[j].id === me ? "（我）" : ""}
          </span>
          <small>
            {ps[j].bot < 0 ? "玩家" : explain ? styles[ps[j].bot] : "电脑"}
          </small>
          <Score v={ps[j].score} />
        </div>
      ))}
      <Chart {...s} />
      <div className="line">
        <h3>策略分析</h3>
        <select
          aria-label="分析玩家"
          value={index}
          onChange={(e) => setIndex(+e.target.value)}
        >
          {ps.map((p, i) => (
            <option key={i} value={i}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      {before && (
        <>
          <h4>
            <FlaskConical size={17} /> 对照实验 · {change}
          </h4>
          <p>
            上局 · {condition(before.c)}　{fmt(before.ps[index].score)}
          </p>
          {metric(before)}
          <p>
            本局 · {condition(c)}　{fmt(ps[index].score)}
          </p>
        </>
      )}
      {metric(s)}
      <article className="insight">
        <h4>
          <Lightbulb size={18} /> 博弈笔记
        </h4>
        <p>{lessons[c.mode]}</p>
        <small>单局样本有限，多玩几局再比较策略。</small>
      </article>
      <h3>逐轮复盘</h3>
      {logs.map((l, k) => (
        <details key={k}>
          <summary>
            第 {k + 1} 轮　{roundSummary(l, c, ps)}
            <small className="round-personal">
              {ps[index].name} 本轮 <Score v={l.delta[index]} />
            </small>
          </summary>
          <Round l={l} c={c} ps={ps} explain={explain} />
        </details>
      ))}
    </div>
  );
}
