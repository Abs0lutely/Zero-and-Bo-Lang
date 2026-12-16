import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowLeft,
  Bot,
  BookOpen,
  Check,
  Copy,
  FlaskConical,
  LogOut,
  Play,
  Plus,
  RotateCcw,
  Send,
  UserRound,
  VolumeX,
  X,
  Lock,
  Timer,
} from "lucide-react";
import {
  type Config,
  type Move,
  valid,
  config,
  defaults,
  describe,
  emojis,
  fmt,
  hands,
  modes,
  range,
  rate,
  styles,
  sum,
  talks,
  variants,
  zones,
  count,
} from "./game";
import type { View, Cmd } from "./room";
import { Session } from "./session";
import {
  colors,
  art,
  examples,
  labels,
  rules,
  condition,
  pct,
} from "./content";
import { Round, Score, Review, roundSummary, History } from "./Review";
type Props = {
  s: View;
  session: Session;
  alert: (s: string) => void;
  exit: () => void;
};
function Options({
  s,
  send,
  owner,
}: {
  s: View;
  send: (a: Cmd) => void;
  owner: boolean;
}) {
  const c = s.c,
    m = c.mode;
  function set(part: Partial<Config>) {
    send({ type: "set", c: { ...c, ...part } });
  }
  return (
    <>
      <div className="line">
        <h2>对局设置</h2>
        <small>{owner ? "房主可调整" : "等待房主开局"}</small>
      </div>
      <fieldset disabled={!owner}>
        <div className="choices">
          {modes.map((mode, i) => (
            <button
              key={i}
              className={i === m ? "chosen" : ""}
              onClick={() =>
                set({
                  mode: i,
                  rounds: defaults[i],
                  variant: config(i).variant,
                })
              }
            >
              <img src={art[i]} alt="" />
              {mode}
            </button>
          ))}
        </div>
        <div className="fields">
          {[
            ["回合数", c.rounds, range(20).map((i) => i + 1 + " 轮")],
            [
              "决策时间",
              c.seconds,
              [10, 15, 20, 30, 45, 60].map((n) => n + " 秒"),
            ],
            ["模式参数", c.variant, variants[m]],
            ["交流环境", c.talk, talks],
          ].map(([k, v, opts], i) => (
            <label key={i}>
              {String(k)}
              <select
                value={Number(v)}
                onChange={(e) =>
                  set({
                    [["rounds", "seconds", "variant", "talk"][i]]:
                      +e.target.value,
                  })
                }
              >
                {(opts as string[]).map((t, j) => (
                  <option key={j} value={i < 2 ? parseInt(t) : j}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </fieldset>
      <article className="insight">
        <h4>
          <BookOpen size={18} /> {labels[m]}
        </h4>
        <p>{rules(c)}</p>
        <details>
          <summary>查看示例</summary>
          {examples[m]}
        </details>
      </article>
      {owner && (
        <button className="wide red" onClick={() => send({ type: "start" })}>
          <Play />
          开始游戏
        </button>
      )}
    </>
  );
}
function Players({
  explain,
  s,
  session,
  send,
  now,
}: {
  s: View;
  session: Session;
  send: (a: Cmd) => void;
  now: number;
  explain: boolean;
}) {
  const [style, select] = useState(3);
  const owner = session.id === s.host,
    lobby = s.phase === "lobby";
  return (
    <div className="panel roster">
      <div className="line">
        <h3>房间成员</h3>
        <small>{s.ps.length} / 8</small>
      </div>
      {s.ps.map((p, i) => {
        const emoji = s.chat.findLast(
          (x) => x.emoji && x.id === p.id && now - x.time < 2600,
        );
        return (
          <div key={p.id} className="line person">
            <span
              className="face"
              style={{ color: colors[i], backgroundColor: colors[i] + "20" }}
            >
              {emoji ? (
                <span className="emotion" key={emoji.time}>
                  {emoji.text}
                </span>
              ) : p.bot >= 0 || p.auto ? (
                <Bot />
              ) : (
                <UserRound />
              )}
            </span>
            <div className="grow">
              <b>
                {p.name}
                {session.id === p.id ? " · 我" : ""}
              </b>
              <small>
                {p.auto
                  ? "电脑接管"
                  : p.bot >= 0
                    ? explain
                      ? styles[p.bot]
                      : "电脑"
                    : p.id === s.host
                      ? "房主"
                      : "玩家"}
                {s.locked.includes(p.id)
                  ? s.phase === "show"
                    ? " · 已就绪"
                    : " · 已锁定"
                  : ""}
                {!lobby && s.c.mode === 1 ? " · " + p.budget + " 枚" : ""}
              </small>
            </div>
            {!lobby && <Score v={p.score} />}
            {lobby && owner && p.bot >= 0 && (
              <select
                className="tiny"
                aria-label={p.name + "策略"}
                value={p.bot}
                onChange={(e) =>
                  send({ type: "bot", style: +e.target.value, id: p.id })
                }
              >
                {styles.map((n, k) => (
                  <option value={k} key={k}>
                    {n}
                  </option>
                ))}
              </select>
            )}
            {owner && p.id !== session.id && p.bot < 0 && s.c.talk !== 2 && (
              <button
                className={"icon " + (s.muted.includes(p.id) ? "minus" : "")}
                title={s.muted.includes(p.id) ? "解除禁言" : "禁言"}
                onClick={() => send({ type: "mute", id: p.id })}
              >
                <VolumeX />
              </button>
            )}
            {lobby && owner && p.id !== session.id && (
              <button
                className="icon"
                title="移出房间"
                onClick={() => send({ type: "remove", id: p.id })}
              >
                <X />
              </button>
            )}
          </div>
        );
      })}
      {lobby && owner && s.ps.length < 8 && (
        <>
          <div className="addbot">
            <select
              aria-label="新增电脑策略"
              value={style}
              onChange={(e) => select(+e.target.value)}
            >
              {styles.map((v, i) => (
                <option key={v} value={i}>
                  {v}
                </option>
              ))}
            </select>
            <button onClick={() => send({ type: "bot", style })}>
              <Plus />
              添加电脑
            </button>
          </div>
          <small>
            {
              [
                "偏爱抢先与高投入。",
                "倾向留出资源、降低波动。",
                "按随机分布行动。",
                "根据最近五轮的公开行动调整。",
              ][style]
            }
          </small>
        </>
      )}
    </div>
  );
}
function Chat({
  s,
  send,
  id,
}: {
  s: View;
  send: (a: Cmd) => void;
  id: string;
}) {
  const [text, set] = useState(""),
    [hide, filter] = useState<string[]>([]);
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroll.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [s.chat.length, s.chat.at(-1)?.time]);
  if (s.c.talk === 2)
    return (
      <div className="panel">
        <h3>
          <Lock />
          完全隔离
        </h3>
        <p>本局隐藏聊天、表情和他人的提交状态。</p>
      </div>
    );
  const mute = s.muted.includes(id);
  return (
    <div className="panel">
      <h3>房间聊天</h3>
      <div className="chat" ref={scroll}>
        {!s.chat.length && <small>给对手发个表情吧</small>}
        {s.chat
          .filter((t) => !hide.includes(t.id))
          .map((t) => (
            <div key={t.id + t.time}>
              <button
                disabled={t.id === id}
                title="屏蔽此人"
                onClick={() => filter([...hide, t.id])}
              >
                {s.ps.find((p) => p.id === t.id)?.name || "已离开"}{" "}
              </button>{" "}
              {t.text}
            </div>
          ))}
      </div>
      {hide.length > 0 && (
        <button onClick={() => filter([])}>解除所有屏蔽</button>
      )}
      {mute ? (
        <p>已被房主禁言</p>
      ) : (
        <>
          <div className="emotes">
            {emojis.map((e) => (
              <button
                key={e}
                onClick={() => send({ type: "say", emoji: true, text: e })}
              >
                {e}
              </button>
            ))}
          </div>
          {s.c.talk === 0 && (
            <form
              className="line"
              onSubmit={(e) => {
                e.preventDefault();
                if (text.trim()) {
                  send({ type: "say", emoji: false, text });
                  set("");
                }
              }}
            >
              <input
                value={text}
                placeholder="说点什么…"
                maxLength={100}
                onChange={(e) => set(e.target.value)}
              />
              <button className="icon" aria-label="发送">
                <Send />
              </button>
            </form>
          )}
        </>
      )}
    </div>
  );
}
function Turn({
  s,
  session,
  now,
  send,
}: {
  s: View;
  session: Session;
  now: number;
  send: (a: Cmd) => void;
}) {
  const c = s.c,
    m = c.mode,
    j = s.ps.findIndex((p) => p.id === session.id),
    p = s.ps[j];
  const [a, set] = useState<Move>(
    [[1], [0], [-1], [33, 33, 34], [0], [-1, -1]][m],
  );
  const [clicked, press] = useState(false);
  const done = s.locked.includes(session.id);
  const left = Math.ceil((s.until - now) / 1000),
    elapsed = Math.floor((now - s.start) / 1000);
  const change = (i: number, v: number) =>
    set(a.map((x, k) => (k === i ? v : x)));
  const freq = s.logs.flatMap((l) => l.moves.map((m) => m[0]));
  const over = s.opening || left <= 0;
  return (
    <>
      <div className="line">
        <h3>
          第 {s.logs.length + 1} / {c.rounds} 轮
        </h3>
        <b className={left < 6 ? "minus" : ""}>
          <Timer size={17} /> {elapsed < 0 ? "准备" : Math.max(left, 0) + " 秒"}
        </b>
      </div>
      <div className="track">
        <i
          style={{
            width:
              Math.max(
                0,
                Math.min(100, (100 * (s.until - now)) / 1000 / c.seconds),
              ) + "%",
          }}
        />
      </div>
      <div className="decision">
        {p.auto ? (
          <p>本局已由电脑接管，下局可重新参与。</p>
        ) : done || over ? (
          <>
            <Lock size={40} />
            <h2>{over ? "正在揭晓…" : "已锁定选择"}</h2>
            {!over && <p>等待其他玩家提交</p>}
          </>
        ) : m === 0 ? (
          <>
            <small>当前奖金池 · 每秒 +{rate(c).toLocaleString("en-US")}</small>
            <div className="pot" key={elapsed}>
              {(Math.max(0, elapsed) * rate(c)).toLocaleString("en-US")}
            </div>
            <button
              className={elapsed < 1 ? "grab preparing" : "grab red"}
              disabled={elapsed < 1 || clicked}
              onClick={() => {
                press(true);
                send({ type: "grab", key: s.key });
                window.setTimeout(() => press(false), 900);
              }}
            >
              {elapsed < 1
                ? elapsed < 0
                  ? "准备 " + -elapsed
                  : "即将开放"
                : clicked
                  ? "抢夺中…"
                  : "立即抢夺"}
            </button>
            <p>以主持端收到抢夺的先后顺序为准</p>
          </>
        ) : (
          <>
            {m === 1 ? (
              <>
                <span>本轮争夺</span>
                <h1>{s.targets[s.logs.length]} 分</h1>
                {c.variant === 1 && <p>目标顺序　{s.targets.join(" · ")}</p>}
                <label>
                  剩余 {p.budget} 枚筹码
                  <input
                    aria-label="出价"
                    type="number"
                    min={0}
                    max={p.budget}
                    value={a[0]}
                    onChange={(e) =>
                      set([
                        Math.min(
                          p.budget,
                          Math.max(0, Math.floor(+e.target.value)),
                        ),
                      ])
                    }
                  />
                </label>
                <input
                  aria-label="出价滑杆"
                  type="range"
                  min={0}
                  max={p.budget}
                  value={a[0]}
                  onChange={(e) => set([+e.target.value])}
                />
              </>
            ) : m === 2 ? (
              <>
                <h2>选择一个数字</h2>
                <div className="numbers">
                  {range(c.variant ? 10 : 20).map((k) => (
                    <button
                      key={k}
                      className={a[0] === k + 1 ? "chosen" : ""}
                      onClick={() => set([k + 1])}
                    >
                      {k + 1}
                    </button>
                  ))}
                </div>
              </>
            ) : m === 3 ? (
              <>
                <h2>分配 100 点资源</h2>
                {zones(c).map((v, k) => (
                  <label className="zone" key={k}>
                    <span>
                      区域 {k + 1} · {v} 分
                    </span>
                    <input
                      aria-label={"区域" + (k + 1)}
                      type="range"
                      min="0"
                      max="100"
                      value={a[k]}
                      onChange={(e) => change(k, +e.target.value)}
                    />
                    <input
                      aria-label={"投入" + (k + 1)}
                      type="number"
                      min="0"
                      max="100"
                      value={a[k]}
                      onChange={(e) =>
                        change(
                          k,
                          Math.min(
                            100,
                            Math.max(0, Math.floor(+e.target.value)),
                          ),
                        )
                      }
                    />
                  </label>
                ))}
                <div className="line">
                  <b>剩余 {100 - sum(a)} 点</b>
                  <button
                    disabled={a[0] + a[1] > 100}
                    onClick={() => change(2, 100 - a[0] - a[1])}
                  >
                    余量投给区域 3
                  </button>
                </div>
              </>
            ) : m === 4 ? (
              <>
                <h2>选择你的招式</h2>
                <div className="hands">
                  {hands.map((h, k) => (
                    <button
                      className={a[0] === k ? "chosen" : ""}
                      key={k}
                      onClick={() => set([k])}
                    >
                      <span>{["✊", "✋", "✌️"][k]}</span>
                      {h}
                      {!!c.variant && (
                        <small>{pct(count(freq, k), freq.length)}</small>
                      )}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              [
                "你藏在哪一边？",
                "预测下家「" + s.ps[(j + 1) % s.ps.length].name + "」的位置",
              ].map((t, k) => (
                <div key={k}>
                  <h3>{t}</h3>
                  <div className="hands">
                    {["左", "右"].map((d, i) => (
                      <button
                        key={d}
                        className={a[k] === i ? "chosen" : ""}
                        onClick={() => change(k, i)}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
            <button
              className="red wide"
              disabled={!valid(c, a, p)}
              onClick={() => session.submit(a)}
            >
              <Check />
              {a.includes(-1)
                ? m === 2
                  ? "请选择数字"
                  : "请选择藏位和预测"
                : "锁定 · " + describe(m, a)}
            </button>
          </>
        )}
      </div>
    </>
  );
}
export function Table(props: Props) {
  const { s, session, alert, exit } = props;
  const offset = React.useMemo(() => s.at - Date.now(), [s]);
  const [time, tick] = useState(Date.now);
  const active = s.phase === "turn" || s.phase === "show";
  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), active ? 100 : 500);
    return () => clearInterval(t);
  }, [active]);
  const now = time + offset,
    owner = session.id === s.host,
    c = s.c,
    solo = session.opt.solo,
    code = session.opt.code;
  const send = (a: Cmd) => session.send(a);
  const link =
    location.href.split(/[?#]/)[0] +
    "?server=" +
    encodeURIComponent(session.opt.server) +
    "#" +
    code;
  const copy = () =>
    navigator.clipboard
      ?.writeText(link)
      .then(() => alert("已复制邀请链接"))
      .catch(() => alert("请分享房间码 " + code));
  const [hints, setHints] = useState(false);
  const explain = solo && hints;
  const ready = s.locked.includes(session.id);
  const action = s.logs.length === c.rounds ? "查看结算" : "下一轮";
  return (
    <>
      <div className="roomtop line">
        <button onClick={exit}>
          <LogOut />
          退出房间
        </button>
        {solo ? (
          <b>
            <Bot /> 人机练习
          </b>
        ) : (
          <button onClick={copy}>
            房间码 <strong>{code}</strong>
            <Copy />
          </button>
        )}
      </div>
      <div className="room">
        <section className="panel arena">
          {s.phase === "lobby" ? (
            <Options s={s} send={send} owner={owner} />
          ) : (
            <>
              <div className="line match">
                <h2>{modes[c.mode]}</h2>
                <small>{talks[c.talk]}</small>
              </div>
              {s.phase === "end" ? (
                <>
                  <h2>对局结束</h2>
                  <h3>
                    {s.ps
                      .filter(
                        (p) =>
                          p.score === Math.max(...s.ps.map((q) => q.score)),
                      )
                      .map((p) => p.name)
                      .join("、")}{" "}
                    获胜
                  </h3>
                  {owner ? (
                    <>
                      <div className="actions">
                        <button
                          className="red"
                          onClick={() => send({ type: "experiment" })}
                        >
                          <FlaskConical />
                          对照实验
                        </button>
                        <button onClick={() => send({ type: "again" })}>
                          <RotateCcw />
                          再来一局
                        </button>
                        <button onClick={() => send({ type: "back" })}>
                          更换玩法
                        </button>
                      </div>
                      <p>
                        对照实验只改变
                        {
                          [
                            "交流环境",
                            "目标可见性",
                            "可选数字范围",
                            "区域分值",
                            "出招频率提示",
                            "猜中奖励",
                          ][c.mode]
                        }
                        ，保留上局结果比较。
                      </p>
                    </>
                  ) : (
                    <p>等待房主选择下一局</p>
                  )}
                  <Review
                    explain={explain}
                    s={s}
                    me={session.id}
                    before={s.before}
                    change={s.change}
                  />
                </>
              ) : (
                <>
                  {s.phase === "turn" ? (
                    <Turn
                      key={s.key}
                      s={s}
                      session={session}
                      send={send}
                      now={now}
                    />
                  ) : (
                    <div className="reveal" key={s.key}>
                      <h2>第 {s.logs.length} 轮揭晓</h2>
                      <p>{roundSummary(s.logs.at(-1)!, c, s.ps)}</p>
                      <Round
                        l={s.logs.at(-1)!}
                        c={c}
                        ps={s.ps}
                        explain={explain}
                      />
                      <button
                        className="wide red"
                        disabled={ready}
                        onClick={() => send({ type: "next" })}
                      >
                        {solo
                          ? action
                          : (ready ? "已就绪" : "就绪") +
                            " · " +
                            action +
                            "（" +
                            Math.max(0, Math.ceil((s.until - now) / 1000)) +
                            " 秒）"}
                      </button>
                      {!solo && (
                        <small>全员就绪后提前继续，倒计时结束自动继续。</small>
                      )}
                    </div>
                  )}
                  <details>
                    <summary>玩法规则</summary>
                    <p>{rules(c)}</p>
                  </details>
                  <History s={s} explain={explain} />
                </>
              )}
            </>
          )}
        </section>
        <aside>
          {solo && (
            <label className="hint-toggle">
              <input
                type="checkbox"
                checked={hints}
                onChange={(e) => setHints(e.target.checked)}
              />
              显示电脑策略与决策依据
            </label>
          )}
          <Players
            explain={explain}
            s={s}
            session={session}
            send={send}
            now={now}
          />
          {!solo && <Chat s={s} send={send} id={session.id} />}
        </aside>
      </div>
    </>
  );
}
