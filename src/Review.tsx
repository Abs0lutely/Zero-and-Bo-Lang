import React, { useState } from "react";
import {
  fmt,
  range,
  sum,
  modes,
  styles,
  describe,
  unit,
  type Log,
  type Config,
  type Player,
} from "./game";
import type { Summary } from "./room";
import { colors, metrics, lessons, condition } from "./content";
import { FlaskConical, Lightbulb } from "lucide-react";
export function Score({ v }: { v: number }) {
  return (
    <strong className={"score " + (v > 0 ? "plus" : v < 0 ? "minus" : "")}>
      {fmt(v)}
    </strong>
  );
}
export function Round({ l, c, ps }: { l: Log; c: Config; ps: Player[] }) {
  return (
    <div className="round">
      {ps.map((p, i) => (
        <div key={p.id}>
          <div className="line">
            <b>{p.name}</b>
            <span>{describe(c.mode, l.moves[i])}</span>
            <Score v={l.delta[i]} />
          </div>
          {l.reasons[i] && <p>{l.reasons[i]}</p>}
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
}: {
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
          <small>{styles[ps[j].bot] || "玩家"}</small>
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
            第 {k + 1} 轮　{l.target ? "目标 " + l.target + " 分" : ""}　
            <Score v={l.delta[index]} />
          </summary>
          <Round l={l} c={c} ps={ps} />
        </details>
      ))}
    </div>
  );
}
