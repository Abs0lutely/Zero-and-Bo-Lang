import type { Room } from "./room";

export type Listing = {
  code: string;
  mode: number;
  talk: number;
  seats: number;
};

export function isCode(value: unknown): value is string {
  return typeof value === "string" && /^[0-9]{4}$/.test(value);
}

export function roomCode() {
  const n = crypto.getRandomValues(new Uint32Array(1))[0];
  return (n % 10000).toString().padStart(4, "0");
}

// List only seats that can be joined now. A disconnected player keeps their
// seat during the reconnection grace period, but can't keep a room visible.
export function listing(
  room: Room,
  code: string,
  connected: Set<string>,
): Listing | null {
  const { s, listed } = room;
  if (
    !listed ||
    !isCode(code) ||
    s.phase !== "lobby" ||
    s.ps.length >= 8 ||
    !s.ps.some((p) => p.bot < 0 && !p.away && connected.has(p.id))
  )
    return null;
  return { code, mode: s.c.mode, talk: s.c.talk, seats: s.ps.length };
}
