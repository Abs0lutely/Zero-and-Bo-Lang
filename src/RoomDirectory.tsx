import React, { useEffect, useState } from "react";
import { Radio, RefreshCw, Users } from "lucide-react";
import { modes, talks } from "./game";
import { art } from "./content";
import { isCode, type Listing } from "./lobby";

function valid(room: Listing) {
  return (
    room &&
    isCode(room.code) &&
    Number.isInteger(room.mode) &&
    !!modes[room.mode] &&
    Number.isInteger(room.talk) &&
    !!talks[room.talk] &&
    Number.isInteger(room.seats) &&
    room.seats > 0 &&
    room.seats < 8
  );
}
export function Lobby({
  server,
  join,
}: {
  server: string;
  join: (code: string) => void;
}) {
  const [rooms, setRooms] = useState<Listing[]>([]);
  const [status, setStatus] = useState("正在连接大厅…");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let socket: WebSocket | undefined,
      timer = 0,
      tries = 0;
    function stop() {
      window.clearTimeout(timer);
      const old = socket;
      socket = undefined;
      old?.close();
    }
    function connect() {
      stop();
      if (document.hidden) return;
      setStatus("正在连接大厅…");
      const ws = (socket = new WebSocket(server + "/lobby"));
      ws.onmessage = (event) => {
        if (ws !== socket) return;
        try {
          const { rooms, code, room } = JSON.parse(event.data);
          if (Array.isArray(rooms)) {
            setRooms(rooms.filter(valid));
            setStatus("");
            tries = 0;
          } else if (isCode(code)) {
            setRooms((previous) => {
              const rest = previous.filter((r) => r.code !== code);
              return valid(room) && room.code === code ? [room, ...rest] : rest;
            });
          }
        } catch {
          ws.close();
        }
      };
      ws.onclose = () => {
        if (ws !== socket) return;
        setStatus("暂时无法获取房间，仍可输入房间码加入");
        if (tries < 4) timer = window.setTimeout(connect, 3000 * 2 ** tries++);
      };
    }
    connect();
    document.addEventListener("visibilitychange", connect);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", connect);
    };
  }, [server, retry]);
  return (
    <section className="directory" aria-label="可加入的房间">
      <div className="line directoryTitle">
        <h2>
          <Radio size={21} />
          可加入的房间{!status && <span>{rooms.length}</span>}
        </h2>
        <small aria-live="polite">
          {status ||
            (!rooms.length ? "暂无公开房间，创建一个邀请好友吧" : "实时更新")}
        </small>
        <button
          className="icon"
          title="刷新房间列表"
          aria-label="刷新房间列表"
          onClick={() => setRetry((v) => v + 1)}
        >
          <RefreshCw size={17} />
        </button>
      </div>
      {!status && rooms.length > 0 && (
        <div className="roomList">
          {rooms.map((r) => (
            <button
              key={r.code}
              onClick={() => join(r.code)}
              aria-label={"加入房间 " + r.code + " " + modes[r.mode]}
            >
              <img alt="" src={art[r.mode]} />
              <span>
                <b>{modes[r.mode]}</b>
                <small>
                  #{r.code} · {talks[r.talk]}
                </small>
              </span>
              <small>
                <Users />
                {r.seats}/8
              </small>
              <strong>加入</strong>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
