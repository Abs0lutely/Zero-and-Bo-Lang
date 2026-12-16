import test from "node:test";
import assert from "node:assert/strict";
import { Room } from "../src/room";
import { isCode, listing, roomCode } from "../src/lobby";

test("codes contain exactly four decimal digits, including leading zeroes", () => {
  for (let i = 0; i < 500; i++) assert.ok(isCode(roomCode()));
  for (const v of ["0000", "0123", "9999"]) assert.ok(isCode(v));
  for (const v of ["1", "123", "12345", "ABCDEF", 1234, "A012", " 1234"])
    assert.ok(!isCode(v));
});

test("only public waiting rooms with connected people and open seats are listed", () => {
  const r = new Room();
  r.join("host", "private nickname");
  const get = () => listing(r, "0012", new Set(["host"]));
  assert.equal(get(), null);
  r.listed = true;
  assert.deepEqual(get(), { code: "0012", mode: 0, talk: 0, seats: 1 });
  assert.equal(listing(r, "0012", new Set()), null);
  for (let i = 0; i < 7; i++) r.act("host", { type: "bot", style: 1 });
  assert.equal(get(), null);
  r.act("host", { type: "remove", id: r.s.ps[1].id });
  assert.equal(get()?.seats, 7);
  r.act("host", { type: "start" });
  assert.equal(get(), null);
});
