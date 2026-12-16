import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Plus,
  DoorOpen,
  Bot,
  Volume2,
  VolumeX,
  Settings2,
  History,
  LayoutGrid,
  BookOpen,
  Users,
  X,
  Check,
  Play,
  Lightbulb,
  ChevronRight,
  FlaskConical,
  Timer,
  UserRound,
  Gamepad2,
  RotateCcw,
} from "lucide-react";
import { modes, config, defaults, styles, range, fmt } from "./game";
import { uid, type View, type Summary } from "./room";
import {
  Session,
  defaultServer,
  savedServer,
  saveServer,
  endpoint,
  type Options,
} from "./session";
import { art, labels, intros, rules, lessons, examples } from "./content";
import { Review } from "./Review";
import { Lobby } from "./RoomDirectory";
import { roomCode, isCode } from "./lobby";
import { Table } from "./Table";
import "./style.css";

type RecordItem = {
  solo?: boolean;
  s: Summary;
  me: string;
  when: string;
  key: string;
  before?: Summary;
  change: string;
};
const panels = ["游戏大厅", "博弈学堂", "对局记录"];
const icons = [LayoutGrid, BookOpen, History];
const randomName = () =>
  "玩家" + String(Math.floor(1000 + Math.random() * 9000));
const invite = () => location.hash.slice(1).match(/^[0-9]{4}$/)?.[0] || "";
const getRecords = (): RecordItem[] =>
  JSON.parse(localStorage.getItem("zbl-history") || "[]");
let audio: AudioContext | undefined;
function ping(high = false) {
  if (localStorage.getItem("silent") === "1" || !window.AudioContext) return;
  audio ??= new AudioContext();
  const o = audio.createOscillator(),
    g = audio.createGain(),
    now = audio.currentTime;
  o.frequency.value = high ? 660 : 330;
  o.connect(g);
  g.connect(audio.destination);
  g.gain.setValueAtTime(0.045, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
  o.start();
  o.stop(now + 0.18);
}
function Logo() {
  return (
    <svg width="36" viewBox="0 0 42 42" aria-hidden="true">
      <path fill="#ff4938" d="M0 21 15 3h26L30 15H20L9 28Z" />
      <path fill="#fff" d="m42 21-15 18H1l11-12h10l11-13z" />
    </svg>
  );
}
export function Modal({
  children,
  close,
  title,
}: {
  children: React.ReactNode;
  close: () => void;
  title: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialog">
        <div className="line">
          <h2>{title}</h2>
          <button className="icon" aria-label="关闭" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
function Learn({ m }: { m: number }) {
  return (
    <>
      <p>{rules(config(m))}</p>
      <article className="insight">
        <h4>举个例子</h4>
        <p>{examples[m]}</p>
      </article>
      <h4>
        <Lightbulb size={18} /> {labels[m]}
      </h4>
      <p>{lessons[m]}</p>
    </>
  );
}
function SavedReview({ rec }: { rec: RecordItem }) {
  const [show, setShow] = useState(false);
  return (
    <>
      {rec.solo && (
        <label className="hint-toggle">
          <input
            type="checkbox"
            checked={show}
            onChange={(e) => setShow(e.target.checked)}
          />
          显示电脑策略与决策依据
        </label>
      )}
      <Review {...rec} explain={!!rec.solo && show} />
    </>
  );
}
function App() {
  const [url, urlTo] = useState<string>(savedServer);
  const source = invite()
    ? new URLSearchParams(location.search).get("server")
    : null;
  const dest = source ?? url;
  const [tab, tabTo] = useState(0),
    [modal, show] = useState(invite() ? "加入房间" : ""),
    [mode, choose] = useState(0);
  const [name, rename] = useState(
      () => localStorage.getItem("zbl-name") || randomName(),
    ),
    [code, setCode] = useState(invite);
  const [listed, setListed] = useState(true);
  const [mute, setMute] = useState(localStorage.getItem("silent") === "1"),
    [reduce, setReduce] = useState(localStorage.getItem("motion") === "1");
  const [view, set] = useState<View>(),
    [status, note] = useState(""),
    [toast, info] = useState(""),
    [rec, record] = useState<RecordItem>();
  const ref = useRef<Session | null>(null),
    to = useRef(0),
    last = useRef("");
  function alert(msg: string) {
    info(msg);
    clearTimeout(to.current);
    to.current = window.setTimeout(() => info(""), 3300);
  }
  function open(o: Options, resume = false) {
    ref.current?.stop();
    set(undefined);
    note("正在连接…");
    show("");
    const x = (ref.current = new Session(
      o,
      (v) => {
        if (v.phase + v.key !== last.current) {
          last.current = v.phase + v.key;
          if (v.phase === "show" || v.phase === "end") ping(true);
        }
        if (v.phase === "end") {
          const old = getRecords();
          if (!old.some((r) => r.key === v.key)) {
            const { c, logs, ps, before, change } = v;
            try {
              localStorage.setItem(
                "zbl-history",
                JSON.stringify(
                  [
                    {
                      s: { c, logs, ps },
                      key: v.key,
                      me: x.id,
                      solo: o.solo,
                      before,
                      change,
                      when: new Date().toLocaleString("zh-CN"),
                    },
                    ...old,
                  ].slice(0, 20),
                ),
              );
            } catch {
              alert("本机存储空间不足");
            }
          }
        }
        set(v);
      },
      note,
      alert,
    ));
    x.start(resume);
  }
  function enter(solo = false, join = false, listingCode?: string) {
    if (!name.trim()) {
      alert("请填写昵称");
      return;
    }
    if (join && !isCode(listingCode ?? code)) {
      alert("请输入四位数字房间码");
      return;
    }
    localStorage.setItem("zbl-name", name.trim());
    let backend = "";
    try {
      backend = solo ? "" : endpoint(join && !listingCode ? dest : url);
    } catch {
      alert("请检查联机地址");
      return;
    }
    open({
      server: backend,
      solo,
      code: join ? (listingCode ?? code) : roomCode(),
      listed: !join && !!backend && listed,
      create: !join,
      c: config(mode),
      name: name.trim(),
      token: uid(),
    });
  }
  function leave() {
    const x = ref.current;
    if (x) {
      x.send({ type: "leave" });
      x.stop();
      sessionStorage.removeItem("state-" + x.opt.code);
    }
    ref.current = null;
    set(undefined);
    note("");
    show("");
    tabTo(0);
    sessionStorage.removeItem("session");
    sessionStorage.removeItem("reveal");
    if (location.hash) history.replaceState(null, "", location.pathname);
  }
  useEffect(() => {
    const saved = sessionStorage.getItem("session");
    if (saved) {
      const o = JSON.parse(saved);
      if (!invite() || (invite() === o.code && o.server === dest))
        open(o, true);
    }
    const handle = () => {
      if (invite() && !ref.current) {
        setCode(invite());
        show("加入房间");
      }
    };
    window.addEventListener("hashchange", handle);
    const tick = () => {
      if (ref.current && !ref.current.ready && !ref.current.closed)
        note("连接时间较长，请重试或检查网络");
    };
    const timer = setInterval(tick, 20000);
    return () => {
      window.removeEventListener("hashchange", handle);
      clearInterval(timer);
      ref.current?.stop();
    };
  }, []);
  useEffect(() => {
    document.body.classList.toggle("reduce", reduce);
    localStorage.setItem("motion", reduce ? "1" : "0");
  }, [reduce]);
  const nickname = (
    <label>
      我的昵称
      <input
        value={name}
        onChange={(e) => rename(e.target.value)}
        placeholder="输入昵称"
        maxLength={12}
      />
    </label>
  );
  const detail = (i: number) => {
    choose(i);
    show("玩法介绍");
  };
  const onAudio = () => {
    localStorage.setItem("silent", mute ? "0" : "1");
    setMute(!mute);
    if (mute) ping();
  };
  const actions = (
    <div className="actions">
      <button className="red" onClick={() => show("创建房间")}>
        <Plus />
        创建房间
      </button>
      <button onClick={() => show("加入房间")}>
        <DoorOpen />
        加入房间
      </button>
      <button onClick={() => show("人机练习")}>
        <Bot />
        人机练习
      </button>
    </div>
  );
  const active = view || status;
  return (
    <>
      <header>
        <div className="wrap bar">
          <button
            className="logo"
            onClick={() => (active ? show("退出房间") : tabTo(0))}
          >
            <Logo />
            ZERO SUM
          </button>
          {!active && (
            <nav>
              {panels.map((p, i) => {
                const Icon = icons[i];
                return (
                  <button
                    key={p}
                    className={tab === i ? "selected" : ""}
                    onClick={() => tabTo(i)}
                  >
                    <Icon />
                    {p}
                  </button>
                );
              })}
            </nav>
          )}
          <div className="tools">
            <button
              className="icon"
              onClick={onAudio}
              aria-label={mute ? "开启音效" : "关闭音效"}
              title={mute ? "开启音效" : "关闭音效"}
            >
              {mute ? <VolumeX /> : <Volume2 />}
            </button>
            <button
              className="icon"
              aria-label="设置"
              title="设置"
              onClick={() => show("设置")}
            >
              <Settings2 />
            </button>
            <i />
            <button className="profile" onClick={() => show("设置")}>
              <span>
                <UserRound size={17} />
              </span>
              {name}
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        {status ? (
          <section className="panel center waiting">
            <h2>{status}</h2>
            <p>联机需要网络连接。人机练习可在本地运行。</p>
            <div className="actions">
              <button onClick={leave}>返回大厅</button>
              <button
                className="red"
                onClick={() => open(ref.current!.opt, true)}
              >
                <RotateCcw />
                重新连接
              </button>
            </div>
          </section>
        ) : view ? (
          <Table
            s={view}
            session={ref.current!}
            exit={() => show("退出房间")}
            alert={alert}
          />
        ) : tab === 0 ? (
          <>
            <section className="hero">
              <div className="sun" />
              <img className="board" src={art[6]} alt="黑白棋子在棋盘上对峙" />
              <div className="copy">
                <div className="eyebrow">
                  <i /> ZERO SUM GAME
                </div>
                <h1>
                  零和博弈<span>。</span>
                </h1>
                <p>你的每一分收益，都来自对手的损失。</p>
                {actions}
              </div>
            </section>
            {savedServer() && (
              <Lobby
                key={savedServer()}
                server={savedServer()}
                join={(code) => enter(false, true, code)}
              />
            )}
            <div className="sectionTitle">
              <h2>游戏模式</h2>
              <small>
                <Users /> 2–8 人 <em /> 支持人机对战
              </small>
            </div>
            <section className="cards">
              {modes.map((m, i) => (
                <button className="tile" key={m} onClick={() => detail(i)}>
                  <img src={art[i]} alt="" />
                  <span className="tag">{labels[i]}</span>
                  <strong>{m}</strong>
                  <span className="intro">{intros[i]}</span>
                  <span className="meta">
                    <Timer />
                    {defaults[i]} 回合
                  </span>
                </button>
              ))}
            </section>
          </>
        ) : tab === 1 ? (
          <section>
            <h2>博弈学堂</h2>
            <article className="panel">
              <h3>为什么叫零和？</h3>
              <p>
                把每个人的得失相加，结果始终是零。比如三人争夺 100 分，赢家得
                100 分，另外两人各失 50
                分。每局从零开始，最终积分最高者获胜，同分并列。积分只用于练习。
              </p>
            </article>
            <div className="library">
              {modes.map((m, i) => (
                <article className="panel" key={m}>
                  <h3>{m}</h3>
                  <Learn m={i} />
                  <button
                    onClick={() => {
                      choose(i);
                      show("人机练习");
                    }}
                  >
                    <Bot />
                    练习这一局
                  </button>
                </article>
              ))}
            </div>
          </section>
        ) : (
          <section>
            <h2>对局记录</h2>
            <p>本机最近 20 局，点开查看逐轮策略与得分。</p>
            {!getRecords().length ? (
              <article className="panel center">
                <History size={40} />
                <h3>还没有完成的对局</h3>
                <button onClick={() => tabTo(0)}>前往游戏大厅</button>
              </article>
            ) : (
              getRecords().map((r) => (
                <button
                  className="panel line record"
                  key={r.key}
                  onClick={() => {
                    record(r);
                    show("对局复盘");
                  }}
                >
                  <b>{modes[r.s.c.mode]}</b>
                  <small>{r.when}</small>
                  <strong>
                    {fmt(r.s.ps.find((p) => p.id === r.me)?.score || 0)}
                  </strong>
                  <ChevronRight />
                </button>
              ))
            )}
          </section>
        )}
        {!active && (
          <footer>
            <span>ZERO SUM</span>所有积分均为虚拟分数，仅用于博弈学习
          </footer>
        )}
      </main>
      {modal && (
        <Modal
          title={modal === "玩法介绍" ? modes[mode] : modal}
          close={() => {
            urlTo(savedServer());
            show("");
          }}
        >
          {modal === "玩法介绍" ? (
            <>
              <Learn m={mode} />
              <div className="actions">
                <button className="red" onClick={() => show("人机练习")}>
                  <Bot />
                  人机练习
                </button>
                <button onClick={() => show("创建房间")}>
                  <Plus />
                  创建房间
                </button>
              </div>
            </>
          ) : modal === "设置" ? (
            <>
              {!active && (
                <>
                  {nickname}
                  <label>
                    联机服务器（留空使用好友直连）
                    <input
                      type="url"
                      placeholder="wss://你的服务.workers.dev"
                      value={url}
                      onChange={(e) => urlTo(e.target.value)}
                    />
                  </label>
                  {defaultServer && url !== defaultServer && (
                    <button onClick={() => urlTo(defaultServer)}>
                      <RotateCcw />
                      恢复默认服务器
                    </button>
                  )}
                </>
              )}
              <label className="line">
                减少动态效果
                <input
                  type="checkbox"
                  checked={reduce}
                  onChange={() => setReduce(!reduce)}
                />
              </label>
              <label className="line">
                游戏音效
                <input type="checkbox" checked={!mute} onChange={onAudio} />
              </label>
              <button
                className="red wide"
                onClick={() => {
                  try {
                    if (!active) urlTo(saveServer(url));
                  } catch {
                    alert("请输入有效的 wss:// 服务地址");
                    return;
                  }
                  const v = name.trim() || randomName();
                  rename(v);
                  localStorage.setItem("zbl-name", v);
                  show("");
                }}
              >
                保存设置
              </button>
            </>
          ) : modal === "对局复盘" && rec ? (
            <SavedReview rec={rec} />
          ) : modal === "退出房间" ? (
            <>
              <p>
                {ref.current?.opt.solo
                  ? "退出后本次练习将结束。"
                  : "退出后，对局中的座位由电脑接管。直连房主离开时，接任者将重开未完成的回合。"}
              </p>
              <button className="red wide" onClick={leave}>
                确认退出
              </button>
            </>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                enter(modal === "人机练习", modal === "加入房间");
              }}
            >
              {nickname}
              {modal === "加入房间" ? (
                <label>
                  房间码
                  <input
                    placeholder="输入四位数字房间码"
                    inputMode="numeric"
                    pattern="[0-9]{4}"
                    required
                    autoComplete="off"
                    value={code}
                    onChange={(e) =>
                      setCode(
                        e.target.value
                          .normalize("NFKC")
                          .replace(/[^0-9]/g, "")
                          .slice(0, 4),
                      )
                    }
                    maxLength={4}
                  />
                </label>
              ) : (
                <>
                  <h4>选择玩法</h4>
                  <div className="choices">
                    {modes.map((m, i) => (
                      <button
                        type="button"
                        key={i}
                        className={i === mode ? "chosen" : ""}
                        onClick={() => choose(i)}
                      >
                        <img alt="" src={art[i]} />
                        {m}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {modal === "创建房间" && url && (
                <label className="line">
                  在大厅公开房间
                  <input
                    type="checkbox"
                    checked={listed}
                    onChange={(e) => setListed(e.target.checked)}
                  />
                </label>
              )}
              <p>
                {modal === "人机练习"
                  ? "本地练习，可搭配 1 至 7 位电脑对手。"
                  : defaultServer &&
                      (modal === "加入房间" ? dest : url) === defaultServer
                    ? modal === "创建房间"
                      ? listed
                        ? "大厅中的玩家可以直接加入，开局或满员后自动隐藏。"
                        : "大厅不展示此房间，其他人仍可通过房间码或邀请链接加入。"
                      : "输入好友分享的四位数字即可加入。"
                    : (modal === "加入房间" ? dest : url)
                      ? "连接服务器 " +
                        (modal === "加入房间" ? dest : url) +
                        "，请确认来源可信。"
                      : "好友直连，房主请保持页面在线。网络环境可能影响连接与抢夺先后。"}
              </p>
              <button className="red wide" type="submit">
                {modal === "人机练习" ? "设置练习" : modal}
              </button>
            </form>
          )}
          {toast && <div className="toast">{toast}</div>}
        </Modal>
      )}
      {toast && !modal && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
