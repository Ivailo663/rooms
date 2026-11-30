import { test, expect, type Page } from "@playwright/test";

// QA probe for a1fdd3f: hold feedback (CARD-33/34/35/39), the hub-to-deck
// leave handover (CARD-42) and the seat wash (CARD-04/41). Every endpoint the
// flows write to is a stubbed state machine, so nothing reaches the live DB.
// A per-frame recorder logs every visible change, so a one-frame flash shows.

const ME = 2;
type Player = { id: number; email: string; name: string | null };
const p = (id: number, name: string | null): Player => ({ id, email: `p${id}@example.invalid`, name });
const many = (n: number, from = 100) => Array.from({ length: n }, (_, i) => p(from + i, `Player ${from + i}`));
const meP = p(ME, "Johny");

type Slot = ReturnType<typeof slot>;
const slot = (id: number, hour: number, max: number, players: Player[], price: number | null = null) => ({
  id, name: `${hour}:00`, message: null as string | null, price,
  label: `${String(hour).padStart(2, "0")}:00`, features: [] as string[],
  playersCount: players.length, max_players: max, status: "scheduled", day: "su",
  start_time: hour * 60, players, requestStatusForCurrentUser: null as null | "pending" | "denied",
});
const room = (id: number, name: string, timeslots: Slot[]) => ({
  id, name, description: null, price: null, address: "QA fixture", deniedMessage: null,
  lateJoinCutoff: 0, allowJoinOnLive: false, timeslots,
});

type Fail = "abort" | number | undefined;
type Server = {
  rooms: ReturnType<typeof room>[];
  approval: Set<number>;
  delay: { join: number; leave: number; playable: number; joined: number };
  fail: { join: Fail; leave: Fail };
  calls: string[];
};

const makeRooms = (seats: number[]) => {
  const rooms = [
    room(9601, "QA Hold Join", [slot(96010, 18, 10, many(4), 6), slot(96011, 19, 10, many(2)), slot(96012, 20, 10, many(9))]),
    room(9602, "QA Hold Approval", [slot(96020, 18, 10, many(3)), slot(96021, 19, 10, many(1))]),
    room(9603, "QA Hold Seat", [slot(96030, 15, 10, many(3)), slot(96031, 16, 10, many(2))]),
    room(9604, "QA Hold Second", [slot(96040, 12, 10, many(5))]),
  ];
  for (const r of rooms) for (const s of r.timeslots) if (seats.includes(s.id)) s.players.unshift(meP);
  return rooms;
};

const joinedSummary = (srv: Server) =>
  srv.rooms.flatMap((r) =>
    r.timeslots
      .filter((s) => s.players.some((x) => x.id === ME) || s.requestStatusForCurrentUser === "pending")
      .map((s) => ({
        timeslotId: s.id, roomId: r.id, roomName: r.name, address: r.address, label: s.label,
        day: s.day, start_time: s.start_time, status: s.status, price: s.price, features: s.features,
        players: s.players, max_players: s.max_players,
        membership: s.players.some((x) => x.id === ME) ? "joined" : "pending",
        lateJoinCutoff: r.lateJoinCutoff,
      }))
  );

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const findSlot = (srv: Server, id: number) => {
  for (const r of srv.rooms) for (const s of r.timeslots) if (s.id === id) return { r, s };
  throw new Error(`no slot ${id}`);
};

const serve = async (page: Page, seats: number[]): Promise<Server> => {
  const srv: Server = {
    rooms: makeRooms(seats), approval: new Set([9602]),
    delay: { join: 300, leave: 300, playable: 150, joined: 150 },
    fail: { join: undefined, leave: undefined }, calls: [],
  };
  await page.route(/localhost:3000\/user$/, async (r) => {
    if (r.request().method() !== "POST") return r.fallback();
    const res = await r.fetch();
    const body = await res.json().catch(() => ({}));
    await r.fulfill({ response: res, json: { ...body, terms_accepted_at: new Date().toISOString() } });
  });
  await page.route(/localhost:3000\/rooms\/playable/, async (r) => {
    srv.calls.push("GET playable");
    await wait(srv.delay.playable);
    await r.fulfill({ json: JSON.parse(JSON.stringify(srv.rooms)) }).catch(() => {});
  });
  await page.route(/localhost:3000\/timeslots\/joined/, async (r) => {
    srv.calls.push("GET joined");
    await wait(srv.delay.joined);
    await r.fulfill({ json: joinedSummary(srv) }).catch(() => {});
  });
  await page.route(/localhost:3000\/timeslots\/\d+\/(join|leave)$/, async (r) => {
    const m = new URL(r.request().url()).pathname.match(/(\d+)\/(join|leave)$/)!;
    const id = Number(m[1]);
    const kind = m[2] as "join" | "leave";
    srv.calls.push(`${kind} ${id}`);
    await wait(srv.delay[kind]);
    const fail = srv.fail[kind];
    if (fail === "abort") return r.abort("connectionrefused");
    if (typeof fail === "number") return r.fulfill({ status: fail, json: { message: "QA forced failure" } });
    const { r: rm, s } = findSlot(srv, id);
    if (kind === "leave") {
      s.players = s.players.filter((x) => x.id !== ME);
      return r.fulfill({ json: { message: "left" } });
    }
    if (srv.approval.has(rm.id)) {
      s.requestStatusForCurrentUser = "pending";
      return r.fulfill({ json: { message: "requested", status: "pending" } });
    }
    s.players = [meP, ...s.players];
    return r.fulfill({ json: { message: "joined", status: "joined" } });
  });
  return srv;
};

// ---- Per-frame recorder ----------------------------------------------------
const RECORDER = () => {
  const qa = ((window as any).__qa = { log: [] as any[], card: "", t0: 0, last: "" });
  const num = (v: string) => (isNaN(parseFloat(v)) ? v : parseFloat(v).toFixed(2));
  const snap = () => {
    const s: Record<string, unknown> = {};
    const hub = document.querySelector(".hub-card");
    s.hub = !!hub;
    if (hub) {
      const v = hub.querySelector<HTMLElement>(":scope > [data-hold-wash]");
      s.hubVeil = v ? num(getComputedStyle(v).opacity) : null;
      s.hubVeilText = v?.textContent?.replace(/\s+/g, " ").trim();
      s.hubGame = hub.querySelector("h2")?.textContent?.trim();
      const b = hub.querySelector<HTMLButtonElement>('[aria-label="Leave game"]');
      s.hubBtn = b ? (b.disabled ? "disabled" : "enabled") : "none";
    }
    const item = [...document.querySelectorAll(".deck-item")].find(
      (i) => i.querySelector("h2")?.textContent?.trim() === qa.card
    );
    s.deck = !!document.querySelector(".deck-scroll");
    if (item) {
      s.pill = [...item.querySelectorAll("span")].some((x) => x.textContent?.trim() === "You're in");
      s.washes = item.querySelectorAll("[data-wash]").length;
      s.checks = item.querySelectorAll("[data-marker=joined]").length;
      const cur = item.querySelector<HTMLElement>(".slot-tile--current");
      if (cur) {
        s.tile = cur.getAttribute("aria-label")?.split(",")[0];
        s.marker = cur.querySelector<HTMLElement>("[data-marker]")?.dataset.marker ?? "-";
        s.seatWash = !!cur.querySelector("[data-wash]");
        const hw = cur.querySelector<HTMLElement>("[data-hold-wash]");
        if (hw) {
          const cs = getComputedStyle(hw);
          const val =
            hw.dataset.holdWash === "join"
              ? cs.transform === "none" ? "1.00" : (parseFloat(cs.transform.split(",")[3]) || 0).toFixed(2)
              : num(cs.opacity);
          s.hold = `${hw.dataset.holdWash}:${val}`;
          s.veilText = hw.textContent?.replace(/\s+/g, " ").trim() || undefined;
        } else s.hold = "-";
        s.line = cur.querySelector(".slot-hint")?.textContent?.trim();
        s.price = !!cur.querySelector(".slot-price");
        s.status = cur.querySelector("[role=status]")?.textContent?.trim();
        s.btn = cur.querySelector(".slot-press")?.getAttribute("aria-label") ?? "-";
      }
    }
    return s;
  };
  const loop = () => {
    const s = snap();
    const key = JSON.stringify(s);
    if (key !== qa.last) {
      qa.last = key;
      qa.log.push({ t: Math.round(performance.now() - qa.t0), ...s });
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
};

const startLog = (page: Page, card: string) =>
  page.evaluate((c) => {
    const qa = (window as any).__qa;
    qa.card = c; qa.log = []; qa.last = ""; qa.t0 = performance.now();
  }, card);
const getLog = (page: Page) => page.evaluate(() => (window as any).__qa.log as any[]);
const dump = (title: string, log: any[]) =>
  console.log(`\n=== ${title}\n` + log.map((e) => JSON.stringify(e)).join("\n"));

// ---- Navigation and input --------------------------------------------------
const openPlay = async (page: Page, isMobile: boolean) => {
  await page.goto("/");
  if (isMobile) {
    const open = page.getByRole("button", { name: "Open menu" });
    const close = page.getByRole("button", { name: "Close menu" });
    await expect(open.or(close)).toBeVisible();
    if (await open.isVisible()) await open.click();
  }
  await page.getByText("Play", { exact: true }).click();
  if (isMobile) await page.getByRole("button", { name: "Close menu" }).click({ timeout: 2000 }).catch(() => {});
};

const card = (page: Page, name: string) =>
  page.locator(".deck-item").filter({ has: page.getByRole("heading", { name, exact: true }) });

const scrollDeckToCard = async (page: Page, name: string) => {
  // The deck may still be mounting (after "More", or a hub handover).
  await expect(card(page, name)).toHaveCount(1, { timeout: 8000 });
  await page.locator(".deck-scroll").evaluate((deck, n) => {
    const item = [...deck.querySelectorAll<HTMLElement>(".deck-item")].find(
      (i) => i.querySelector("h2")?.textContent?.trim() === n
    )!;
    deck.scrollTo({ top: item.offsetTop, behavior: "instant" });
  }, name);
  await page.waitForTimeout(400);
};

const settledCentre = async (page: Page, name: string) => {
  const cur = card(page, name).locator(".slot-tile--current");
  let box = (await cur.boundingBox())!;
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(80);
    const next = (await cur.boundingBox())!;
    const still = next.x === box.x && next.y === box.y;
    box = next;
    if (still && i > 2) break;
  }
  return { x: box.x + box.width / 2, y: box.y + box.height * 0.35, box };
};

const touchDown = async (page: Page, at: { x: number; y: number }) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at] });
  return {
    move: (to: { x: number; y: number }) => cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [to] }),
    up: async () => {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await cdp.detach();
    },
  };
};
const touchHold = async (page: Page, at: { x: number; y: number }, ms: number) => {
  const t = await touchDown(page, at);
  await page.waitForTimeout(ms);
  await t.up();
};

const centreOf = async (page: Page, selector: string) => {
  const b = (await page.locator(selector).first().boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

// Mobile is the primary width; the keyboard block runs on desktop.
test.describe("touch", () => {
  test.beforeEach(async ({ page, isMobile }) => {
    test.skip(!isMobile, "touch only");
    await page.addInitScript(RECORDER);
  });

  test("CARD-33: early release drops the wash, says Keep holding, sends nothing", async ({ page, isMobile }) => {
    const srv = await serve(page, []);
    await openPlay(page, isMobile);
    await expect(card(page, "QA Hold Join")).toBeVisible();
    const at = await settledCentre(page, "QA Hold Join");
    await startLog(page, "QA Hold Join");
    await touchHold(page, at, 450);
    await page.waitForTimeout(2200);
    const log = await getLog(page);
    dump("join early release", log);
    const peak = Math.max(...log.map((e) => (String(e.hold).startsWith("join:") ? parseFloat(String(e.hold).slice(5)) : 0)));
    expect.soft(peak, "wash rose during the hold").toBeGreaterThan(0.15);
    expect.soft(log.some((e) => e.line === "Keep holding…")).toBe(true);
    expect.soft(log.at(-1).hold).toBe("join:0.00");
    expect.soft(log.at(-1).line).toBe("Hold to join");
    expect(srv.calls.filter((c) => c.startsWith("join"))).toEqual([]);
  });

  test("CARD-33: approval room, full hold, slow server: wash stays full with Joining… until Awaiting approval", async ({ page, isMobile }, info) => {
    const srv = await serve(page, []);
    srv.delay.join = 2000;
    await openPlay(page, isMobile);
    await scrollDeckToCard(page, "QA Hold Approval");
    const at = await settledCentre(page, "QA Hold Approval");
    await startLog(page, "QA Hold Approval");
    const t = await touchDown(page, at);
    await page.waitForTimeout(1300);
    await page.screenshot({ path: info.outputPath("join-inflight-finger-down.png") });
    await t.up();
    await page.waitForTimeout(700);
    await page.screenshot({ path: info.outputPath("join-inflight.png") });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: info.outputPath("join-awaiting.png") });
    const log = await getLog(page);
    dump("approval join", log);
    const inflight = log.filter((e) => e.line === "Joining…");
    expect.soft(inflight.length).toBeGreaterThan(0);
    // From the moment the hold completes until Awaiting approval, the wash is full.
    const first = log.findIndex((e) => e.line === "Joining…");
    const end = log.findIndex((e) => e.line === "Awaiting approval");
    expect.soft(end).toBeGreaterThan(first);
    for (const e of log.slice(first + 1, end)) expect.soft(e.hold, `t=${e.t}`).toBe("join:1.00");
    for (const e of log.slice(end)) {
      expect.soft(e.hold, `no wash after result t=${e.t}`).toBe("-");
      expect.soft(e.seatWash, `pending gets no seat wash t=${e.t}`).toBe(false);
    }
    expect.soft(log.slice(first).every((e) => e.price === false || e.line === "Awaiting approval")).toBe(true);
    expect(srv.calls.filter((c) => c.startsWith("join"))).toEqual(["join 96020"]);
  });

  for (const order of ["playable-first", "joined-first"] as const) {
    test(`CARD-33: confirmed join hands over to the hub with the wash full throughout (${order})`, async ({ page, isMobile }, info) => {
      const srv = await serve(page, []);
      srv.delay.join = 600;
      await openPlay(page, isMobile);
      await expect(card(page, "QA Hold Join")).toBeVisible();
      const at = await settledCentre(page, "QA Hold Join");
      if (order === "playable-first") { srv.delay.playable = 50; srv.delay.joined = 900; }
      else { srv.delay.playable = 900; srv.delay.joined = 50; }
      await startLog(page, "QA Hold Join");
      await touchHold(page, at, 1150);
      await expect(page.locator(".hub-card")).toBeVisible({ timeout: 5000 });
      await page.waitForTimeout(600);
      await page.screenshot({ path: info.outputPath("hub.png") });
      const log = await getLog(page);
      dump(`confirmed join ${order}`, log);
      const first = log.findIndex((e) => e.line === "Joining…");
      expect.soft(first).toBeGreaterThanOrEqual(0);
      const before = log.slice(first + 1).filter((e) => e.deck && e.tile && !e.hub);
      const bad = before.filter((e) => e.hold !== "join:1.00" || e.line !== "Joining…" || e.marker !== "-" || e.pill);
      expect.soft(bad, "deck frames between commit and hub that show anything but the full wash + Joining…").toEqual([]);
    });
  }

  test("CARD-34: leave on a tile: early release, full hold, in flight, result with no old face", async ({ page, isMobile }, info) => {
    const srv = await serve(page, [96030]);
    srv.delay.leave = 1500;
    await openPlay(page, isMobile);
    await expect(page.locator(".hub-card")).toBeVisible();
    await page.touchscreen.tap(...(Object.values(await centreOf(page, ".hub-card button:has-text('More')")) as [number, number]));
    await expect(page.locator(".deck-scroll")).toBeVisible();
    await scrollDeckToCard(page, "QA Hold Seat");
    const at = await settledCentre(page, "QA Hold Seat");
    await startLog(page, "QA Hold Seat");
    // Early release.
    await touchHold(page, at, 400);
    await page.waitForTimeout(2000);
    const early = await getLog(page);
    dump("leave early release", early);
    const peak = Math.max(...early.map((e) => (String(e.hold).startsWith("leave:") ? parseFloat(String(e.hold).slice(6)) : 0)));
    expect.soft(peak, "veil showed during an early hold").toBeGreaterThan(0.3);
    expect.soft(early.some((e) => e.line === "Keep holding…")).toBe(true);
    expect.soft(early.at(-1).hold).toBe("leave:0.00");
    expect.soft(srv.calls.filter((c) => c.startsWith("leave"))).toEqual([]);

    // Full hold.
    await startLog(page, "QA Hold Seat");
    const t = await touchDown(page, at);
    await page.waitForTimeout(500);
    await page.screenshot({ path: info.outputPath("leave-mid-hold.png") });
    await page.waitForTimeout(700);
    await t.up();
    await page.waitForTimeout(300);
    await page.screenshot({ path: info.outputPath("leave-inflight.png") });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: info.outputPath("leave-result.png") });
    const log = await getLog(page);
    dump("leave full hold", log);
    const committed = log.findIndex((e) => e.veilText?.includes("Leaving…"));
    expect.soft(committed).toBeGreaterThanOrEqual(0);
    const after = log.slice(committed);
    const flip = after.findIndex((e) => e.line === "Hold to join");
    expect.soft(flip).toBeGreaterThan(0);
    for (const e of after.slice(0, flip)) expect.soft(e.hold, `veil full while in flight t=${e.t}`).toBe("leave:1.00");
    for (const e of after.slice(flip)) {
      expect.soft(e.marker, `no check after leave t=${e.t}`).toBe("-");
      expect.soft(e.seatWash, `no seat wash after leave t=${e.t}`).toBe(false);
      expect.soft(e.pill, `no pill after leave t=${e.t}`).toBe(false);
      expect.soft(String(e.hold), `no join wash flash t=${e.t}`).toMatch(/^(-|join:0\.00)$/);
    }
  });

  for (const cached of [true, false]) {
    test(`CARD-42/35: leaving the last game from the hub never shows the old seat on the deck (deck ${cached ? "cached" : "never opened"})`, async ({ page, isMobile }, info) => {
      const srv = await serve(page, [96030]);
      srv.delay.leave = 1200;
      await openPlay(page, isMobile);
      await expect(page.locator(".hub-card")).toBeVisible();
      if (cached) {
        await page.touchscreen.tap(...(Object.values(await centreOf(page, ".hub-card button:has-text('More')")) as [number, number]));
        await expect(card(page, "QA Hold Seat")).toBeVisible();
        await page.touchscreen.tap(...(Object.values(await centreOf(page, "[data-my-games]")) as [number, number]));
        await expect(page.locator(".hub-card")).toBeVisible();
        await page.waitForTimeout(600);
      }
      srv.delay.playable = 1500; // the deck's own refetch is slow
      srv.delay.joined = 100;
      await startLog(page, "QA Hold Seat");
      const at = await centreOf(page, '[aria-label="Leave game"]');
      const t = await touchDown(page, at);
      await page.waitForTimeout(500);
      await page.screenshot({ path: info.outputPath("hub-mid-hold.png") });
      await page.waitForTimeout(700);
      await t.up();
      await page.waitForTimeout(400);
      await page.screenshot({ path: info.outputPath("hub-inflight.png") });
      await expect(page.locator(".deck-scroll")).toBeVisible({ timeout: 6000 });
      await scrollDeckToCard(page, "QA Hold Seat").catch(() => {});
      await page.waitForTimeout(2500);
      await page.screenshot({ path: info.outputPath("deck-after.png") });
      const log = await getLog(page);
      dump(`hub leave last game cached=${cached}`, log);
      const hubCommitted = log.findIndex((e) => e.hubVeilText?.includes("Leaving…"));
      expect.soft(hubCommitted).toBeGreaterThanOrEqual(0);
      const hubFrames = log.slice(hubCommitted).filter((e) => e.hub);
      for (const e of hubFrames) expect.soft(e.hubVeil, `hub stays faded t=${e.t}`).toBe("1.00");
      const deckFrames = log.filter((e) => !e.hub && e.pill !== undefined);
      expect.soft(deckFrames.length).toBeGreaterThan(0);
      for (const e of deckFrames) {
        expect.soft(e.pill, `pill t=${e.t}`).toBe(false);
        expect.soft(e.washes, `seat wash t=${e.t}`).toBe(0);
        expect.soft(e.checks, `check t=${e.t}`).toBe(0);
      }
      expect.soft(log.some((e) => !e.hub && !e.deck), "a frame with neither hub nor deck").toBe(false);
    });
  }

  test("CARD-35: leaving one of two games moves the hub to the next game, veil up until then", async ({ page, isMobile }, info) => {
    const srv = await serve(page, [96030, 96040]);
    srv.delay.leave = 1000;
    srv.delay.joined = 800;
    await openPlay(page, isMobile);
    await expect(page.locator(".hub-card")).toBeVisible();
    await startLog(page, "none");
    const before = await page.locator(".hub-card h2").textContent();
    const at = await centreOf(page, '[aria-label="Leave game"]');
    await touchHold(page, at, 1150);
    await page.waitForTimeout(3500);
    await page.screenshot({ path: info.outputPath("hub-next-game.png") });
    const log = await getLog(page);
    dump("hub leave one of two", log);
    const after = await page.locator(".hub-card h2").textContent();
    expect.soft(after).not.toBe(before);
    const committed = log.findIndex((e) => e.hubVeilText?.includes("Leaving…"));
    const moved = log.findIndex((e) => e.hubGame !== before?.trim());
    for (const e of log.slice(committed, moved)) expect.soft(e.hubVeil, `faded until moved t=${e.t}`).toBe("1.00");
    // The next game must not appear under a veil that says "(Keep holding)".
    const stale = log.slice(moved).filter((e) => parseFloat(e.hubVeil) > 0.05 && /Keep holding/.test(e.hubVeilText));
    expect.soft(stale, "Leaving game (Keep holding) shown over the next game").toEqual([]);
    expect.soft(log.at(-1).hubBtn).toBe("enabled");
    expect.soft(log.at(-1).hubVeil).toBe("0.00");
  });

  for (const how of ["abort", 409] as const) {
    test(`CARD-33/34/35: a failed join/leave (${how}) drops the wash/veil and the control works again`, async ({ page, isMobile }, info) => {
      const srv = await serve(page, [96030]);
      srv.fail.join = how; srv.fail.leave = how;
      srv.delay.join = 800; srv.delay.leave = 800;
      await openPlay(page, isMobile);
      await expect(page.locator(".hub-card")).toBeVisible();
      // Hub leave fails.
      await startLog(page, "QA Hold Join");
      await touchHold(page, await centreOf(page, '[aria-label="Leave game"]'), 1150);
      await page.waitForTimeout(2000);
      const hubLog = await getLog(page);
      dump(`hub leave fail ${how}`, hubLog);
      await page.screenshot({ path: info.outputPath("hub-after-fail.png") });
      expect.soft(hubLog.at(-1).hubVeil).toBe("0.00");
      expect.soft(hubLog.at(-1).hubBtn).toBe("enabled");
      // And it works again.
      srv.fail.leave = undefined;
      srv.delay.joined = 50;
      // Go browse instead, to fail a tile join.
      await page.touchscreen.tap(...(Object.values(await centreOf(page, ".hub-card button:has-text('More')")) as [number, number]));
      await expect(card(page, "QA Hold Join")).toBeVisible();
      const at = await settledCentre(page, "QA Hold Join");
      await startLog(page, "QA Hold Join");
      await touchHold(page, at, 1150);
      await page.waitForTimeout(2500);
      const joinLog = await getLog(page);
      dump(`tile join fail ${how}`, joinLog);
      await page.screenshot({ path: info.outputPath("tile-after-fail.png") });
      expect.soft(joinLog.at(-1).hold).toBe("join:0.00");
      expect.soft(joinLog.at(-1).line).toBe("Hold to join");
      // Retry succeeds.
      srv.fail.join = undefined;
      await touchHold(page, at, 1150);
      await page.waitForTimeout(1500);
      expect.soft(srv.calls.filter((c) => c.startsWith("join")).length).toBe(2);
      // Tile leave failure.
      srv.fail.leave = how;
      if (await page.locator(".hub-card").isVisible()) {
        await page.touchscreen.tap(...(Object.values(await centreOf(page, ".hub-card button:has-text('More')")) as [number, number]));
      }
      await scrollDeckToCard(page, "QA Hold Seat");
      const at2 = await settledCentre(page, "QA Hold Seat");
      await startLog(page, "QA Hold Seat");
      await touchHold(page, at2, 1150);
      await page.waitForTimeout(2500);
      const leaveLog = await getLog(page);
      dump(`tile leave fail ${how}`, leaveLog);
      expect.soft(leaveLog.at(-1).hold).toBe("leave:0.00");
      expect.soft(leaveLog.at(-1).line).toBe("Hold to leave");
      expect.soft(leaveLog.at(-1).marker).toBe("joined");
    });
  }

  test("CARD-33: a slot that fills between refetch and hold: 409, wash drops, line shows the closed state", async ({ page, isMobile }) => {
    const srv = await serve(page, []);
    await openPlay(page, isMobile);
    await expect(card(page, "QA Hold Join")).toBeVisible();
    const at = await settledCentre(page, "QA Hold Join");
    // Server-side: the slot fills up; the client still shows it joinable.
    findSlot(srv, 96010).s.players.push(...many(6, 300));
    srv.fail.join = 409;
    await startLog(page, "QA Hold Join");
    await touchHold(page, at, 1150);
    await page.waitForTimeout(2000);
    const log = await getLog(page);
    dump("filled in between", log);
    expect.soft(log.at(-1).line).toBe("Game is full");
    expect.soft(log.at(-1).hold).toBe("-");
  });

  test("CARD-33: sideways swipe >8px cancels, a 6px nudge does not; vertical drag mid-hold", async ({ page, isMobile }) => {
    const srv = await serve(page, []);
    await openPlay(page, isMobile);
    await expect(card(page, "QA Hold Join")).toBeVisible();
    let at = await settledCentre(page, "QA Hold Join");
    // 6px nudge: still joins.
    srv.delay.join = 5000; // keep it in flight; we only count requests
    let t = await touchDown(page, at);
    await page.waitForTimeout(200);
    await t.move({ x: at.x + 6, y: at.y });
    await page.waitForTimeout(1000);
    await t.up();
    await page.waitForTimeout(300);
    expect.soft(srv.calls.filter((c) => c.startsWith("join")), "6px nudge still joins").toEqual(["join 96010"]);
    await page.waitForTimeout(5000);
    srv.rooms = makeRooms([]);
    srv.delay.join = 300;
    // Reload to reset (a reload lands on the default view, so pick Play again).
    await openPlay(page, isMobile);
    await expect(card(page, "QA Hold Join")).toBeVisible();
    at = await settledCentre(page, "QA Hold Join");
    srv.calls.length = 0;
    await startLog(page, "QA Hold Join");
    t = await touchDown(page, at);
    await page.waitForTimeout(200);
    for (let i = 1; i <= 6; i++) { await t.move({ x: at.x - i * 3, y: at.y }); await page.waitForTimeout(16); }
    await page.waitForTimeout(1000);
    await t.up();
    await page.waitForTimeout(800);
    const log = await getLog(page);
    dump("18px swipe", log);
    expect.soft(srv.calls.filter((c) => c.startsWith("join")), "18px swipe cancels").toEqual([]);
    expect.soft(log.some((e) => e.line === "Keep holding…"), "a swipe-cancel isn't an early release").toBe(false);
    // Vertical drag mid-hold.
    at = await settledCentre(page, "QA Hold Join");
    t = await touchDown(page, at);
    await page.waitForTimeout(200);
    for (let i = 1; i <= 10; i++) { await t.move({ x: at.x, y: at.y - i * 8 }); await page.waitForTimeout(16); }
    await page.waitForTimeout(1000);
    await t.up();
    await page.waitForTimeout(500);
    console.log("vertical drag calls", srv.calls);
    expect.soft(srv.calls.filter((c) => c.startsWith("join")), "vertical drag (deck scroll) cancels").toEqual([]);
  });

  test("CARD-39: a join in flight blocks holds on other tiles and other cards; only its tile shows Joining…", async ({ page, isMobile }, info) => {
    const srv = await serve(page, []);
    srv.delay.join = 9000;
    await openPlay(page, isMobile);
    await expect(card(page, "QA Hold Join")).toBeVisible();
    const at = await settledCentre(page, "QA Hold Join");
    await startLog(page, "QA Hold Join");
    await touchHold(page, at, 1150);
    await page.waitForTimeout(200);
    // Swipe the strip to the next tile.
    const strip = (await card(page, "QA Hold Join").locator(".slot-strip").boundingBox())!;
    const y = strip.y + strip.height / 2;
    const d = await touchDown(page, { x: strip.x + strip.width * 0.8, y });
    for (let i = 1; i <= 12; i++) { await d.move({ x: strip.x + strip.width * 0.8 - i * 20, y }); await page.waitForTimeout(16); }
    await d.up();
    await page.waitForTimeout(700);
    await page.screenshot({ path: info.outputPath("other-tile-during-flight.png") });
    const other = await settledCentre(page, "QA Hold Join");
    await touchHold(page, other, 1150);
    await page.waitForTimeout(300);
    // Another card.
    await scrollDeckToCard(page, "QA Hold Approval");
    await touchHold(page, await settledCentre(page, "QA Hold Approval"), 1150);
    await page.waitForTimeout(300);
    console.log("calls", srv.calls);
    expect.soft(srv.calls.filter((c) => c.startsWith("join"))).toEqual(["join 96010"]);
    await scrollDeckToCard(page, "QA Hold Join");
    const log = await getLog(page);
    dump("CARD-39", log);
    const otherFrames = log.filter((e) => e.tile && e.tile !== "18:00");
    for (const e of otherFrames) expect.soft(e.line, `other tile ${e.tile} t=${e.t}`).not.toBe("Joining…");
  });

  test("CARD-04/41: seat wash on the joined tile, centred and side; none for pending; the card has no emerald", async ({ page, isMobile }, info) => {
    const srv = await serve(page, [96030]);
    findSlot(srv, 96021).s.requestStatusForCurrentUser = "pending";
    await openPlay(page, isMobile);
    await page.touchscreen.tap(...(Object.values(await centreOf(page, ".hub-card button:has-text('More')")) as [number, number]));
    await scrollDeckToCard(page, "QA Hold Seat");
    const seat = card(page, "QA Hold Seat");
    const g = await seat.evaluate((item) => {
      const tiles = [...item.querySelectorAll<HTMLElement>(".slot-tile")];
      const wash = tiles[0].querySelector<HTMLElement>("[data-wash]");
      return {
        washOn: tiles.map((t) => !!t.querySelector("[data-wash]")),
        washBg: wash && getComputedStyle(wash).backgroundImage,
        tileBg: getComputedStyle(tiles[0]).backgroundColor,
        cardBorder: getComputedStyle(item.querySelector(".room-card")!).borderTopColor,
        glow: getComputedStyle(item.querySelector(".card-glow")!).backgroundImage,
      };
    });
    console.log("seat", JSON.stringify(g));
    expect.soft(g.washOn).toEqual([true, false]);
    expect.soft(g.tileBg).toBe("rgb(255, 255, 255)");
    expect.soft(g.glow).not.toMatch(/16, 185, 129/);
    await page.screenshot({ path: info.outputPath("seat-centred.png") });
    // Side: swipe the strip so the seat tile peeks in.
    await seat.locator(".slot-strip").focus();
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(700);
    await page.screenshot({ path: info.outputPath("seat-side.png") });
    await scrollDeckToCard(page, "QA Hold Approval");
    await card(page, "QA Hold Approval").locator(".slot-strip").focus();
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(600);
    const pend = await card(page, "QA Hold Approval").evaluate((item) => item.querySelectorAll("[data-wash]").length);
    expect.soft(pend, "pending tile has no wash").toBe(0);
  });

  test("CARD-33/34: reduced motion: no travel, the full second still required", async ({ page, isMobile }, info) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const srv = await serve(page, []);
    srv.delay.join = 3000;
    await openPlay(page, isMobile);
    await expect(card(page, "QA Hold Join")).toBeVisible();
    const at = await settledCentre(page, "QA Hold Join");
    await startLog(page, "QA Hold Join");
    const t = await touchDown(page, at);
    await page.waitForTimeout(150);
    await page.screenshot({ path: info.outputPath("rm-150ms.png") });
    await page.waitForTimeout(500);
    await t.up();
    await page.waitForTimeout(400);
    expect.soft(srv.calls.filter((c) => c.startsWith("join")), "0.65s hold sends nothing").toEqual([]);
    await touchHold(page, at, 1100);
    await page.waitForTimeout(300);
    expect.soft(srv.calls.filter((c) => c.startsWith("join"))).toEqual(["join 96010"]);
    const log = await getLog(page);
    dump("reduced motion", log);
    const values = [...new Set(log.map((e) => e.hold))];
    expect.soft(values.filter((v) => /^join:0\.[1-9]/.test(String(v))), "no intermediate wash values").toEqual([]);
  });
});

test.describe("keyboard and screen reader", () => {
  test.beforeEach(async ({ page, isMobile }) => {
    test.skip(isMobile, "desktop keyboard");
    await page.addInitScript(RECORDER);
  });

  test("CARD-34: Enter/Space holds, labels, and announcements while in flight", async ({ page, isMobile }) => {
    const srv = await serve(page, [96030]);
    srv.delay.join = 1500; srv.delay.leave = 1500;
    await openPlay(page, isMobile);
    await expect(page.locator(".hub-card")).toBeVisible();
    const leaveBtn = page.getByRole("button", { name: "Leave game" });
    await expect(leaveBtn).toHaveAccessibleDescription(/Press and hold for one second to leave/);
    // Hub: Space held for 1.2 s.
    await leaveBtn.focus();
    await startLog(page, "QA Hold Seat");
    await page.keyboard.down(" ");
    await page.waitForTimeout(1200);
    await page.keyboard.up(" ");
    const liveTexts: string[] = [];
    for (let i = 0; i < 12; i++) {
      liveTexts.push(
        await page.evaluate(() =>
          [...document.querySelectorAll("[role=status],[aria-live]")].map((n) => n.textContent?.trim()).filter(Boolean).join(" | ")
        )
      );
      liveTexts.push("focus=" + (await page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.tagName)));
      await page.waitForTimeout(150);
    }
    console.log("hub keyboard in flight:\n" + [...new Set(liveTexts)].join("\n"));
    dump("hub keyboard", await getLog(page));
    await expect(page.locator(".deck-scroll")).toBeVisible({ timeout: 5000 });
    expect.soft(srv.calls).toContain("leave 96030");

    // Tile join by Enter: early release, then full.
    await expect(card(page, "QA Hold Join")).toBeVisible();
    const btn = card(page, "QA Hold Join").getByRole("button", { name: "Press and hold for one second to join" });
    await btn.focus();
    await page.waitForTimeout(400);
    await startLog(page, "QA Hold Join");
    await page.keyboard.down("Enter");
    await page.waitForTimeout(400);
    await page.keyboard.up("Enter");
    await page.waitForTimeout(200);
    expect.soft(srv.calls.filter((c) => c.startsWith("join"))).toEqual([]);
    await page.keyboard.down("Enter");
    await page.waitForTimeout(1200);
    await page.keyboard.up("Enter");
    await page.waitForTimeout(200);
    const status = await card(page, "QA Hold Join").locator(".slot-tile--current [role=status]").textContent();
    console.log("tile status in flight:", status);
    expect.soft(status?.trim()).toBe("Joining…");
    await expect(page.locator(".hub-card")).toBeVisible({ timeout: 5000 });
    dump("tile keyboard", await getLog(page));
    console.log("focus after hub takes over:", await page.evaluate(() => document.activeElement?.tagName + " " + (document.activeElement?.getAttribute("aria-label") ?? "")));
  });

  test("CARD-33: keyboard join in an approval room: where focus lands and what is announced", async ({ page, isMobile }) => {
    const srv = await serve(page, []);
    srv.delay.join = 1200;
    await openPlay(page, isMobile);
    await scrollDeckToCard(page, "QA Hold Approval");
    const btn = card(page, "QA Hold Approval").getByRole("button", { name: "Press and hold for one second to join" });
    await btn.focus();
    await page.waitForTimeout(400);
    await page.keyboard.down("Enter");
    await page.waitForTimeout(1200);
    await page.keyboard.up("Enter");
    await page.waitForTimeout(2500);
    const after = await page.evaluate(() => ({
      focus: document.activeElement?.tagName + " " + (document.activeElement?.getAttribute("aria-label") ?? ""),
      status: [...document.querySelectorAll(".slot-tile--current [role=status]")].map((n) => n.textContent?.trim()),
    }));
    console.log("after approval join:", JSON.stringify(after));
    expect.soft(srv.calls).toContain("join 96020");
  });
});

// ---- Edge-to-edge bottom on phones (e008ff5; no criterion id) --------------
test.describe("edge to edge", () => {
  const contentArea = (page: Page) =>
    page.evaluate(() => {
      const el = document.querySelector<HTMLElement>("#app .flex-1.overflow-y-auto, .h-\\[100dvh\\].overflow-y-auto");
      const cs = el ? getComputedStyle(el) : null;
      return { pb: cs?.paddingBottom, pt: cs?.paddingTop, bottom: el?.getBoundingClientRect().bottom, vh: innerHeight };
    });

  test("browse deck: no strip under the peeking card; desktop keeps 16px", async ({ page, isMobile }, info) => {
    await serve(page, []);
    await openPlay(page, isMobile);
    await expect(card(page, "QA Hold Join")).toBeVisible();
    await page.waitForTimeout(600);
    const area = await contentArea(page);
    const g = await page.locator(".deck-scroll").evaluate((deck) => {
      const r = deck.getBoundingClientRect();
      const items = [...deck.querySelectorAll<HTMLElement>(".deck-item")].map((i) => i.getBoundingClientRect());
      return { deckBottom: r.bottom, vh: innerHeight, firstBottom: items[0].bottom, secondTop: items[1]?.top,
        docScroll: document.documentElement.scrollHeight - innerHeight };
    });
    console.log(info.project.name, "browse", JSON.stringify({ area, g }));
    await page.screenshot({ path: info.outputPath("browse-bottom.png") });
    if (isMobile) {
      expect.soft(area.pb).toBe("0px");
      expect.soft(Math.abs(g.deckBottom - g.vh), "deck reaches the bottom edge").toBeLessThanOrEqual(1);
    } else {
      expect.soft(area.pb).toBe("16px");
      expect.soft(Math.abs(g.vh - 16 - g.deckBottom)).toBeLessThanOrEqual(1);
    }
    expect.soft(g.docScroll, "page itself never scrolls").toBeLessThanOrEqual(0);
    // Scroll to the last card: does it still snap and end sensibly at the edge?
    await page.locator(".deck-scroll").evaluate((d) => d.scrollTo({ top: d.scrollHeight }));
    await page.waitForTimeout(700);
    await page.screenshot({ path: info.outputPath("browse-last-card.png") });
    const last = await page.locator(".deck-scroll").evaluate((deck) => {
      const items = [...deck.querySelectorAll<HTMLElement>(".deck-item")];
      const r = items.at(-1)!.getBoundingClientRect();
      return { lastTop: r.top, lastBottom: r.bottom, deckTop: deck.getBoundingClientRect().top, deckBottom: deck.getBoundingClientRect().bottom };
    });
    console.log(info.project.name, "browse last", JSON.stringify(last));
    expect.soft(last.lastBottom, "last card isn't cut by the edge").toBeLessThanOrEqual(last.deckBottom + 1);
  });

  test("hosted deck: no strip under the last visible card on phones", async ({ page, isMobile }, info) => {
    await page.route(/localhost:3000\/user$/, async (r) => {
      if (r.request().method() !== "POST") return r.fallback();
      const res = await r.fetch();
      const body = await res.json().catch(() => ({}));
      await r.fulfill({ response: res, json: { ...body, terms_accepted_at: new Date().toISOString() } });
    });
    await page.goto("/");
    if (isMobile) {
      const open = page.getByRole("button", { name: "Open menu" });
      const close = page.getByRole("button", { name: "Close menu" });
      await expect(open.or(close)).toBeVisible();
      if (await open.isVisible()) await open.click();
    }
    await page.getByText("Host", { exact: true }).click();
    if (isMobile) await page.getByRole("button", { name: "Close menu" }).click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(2500);
    const area = await contentArea(page);
    const g = await page.evaluate(() => {
      const sc = [...document.querySelectorAll<HTMLElement>("main .overflow-y-auto")].at(-1);
      const r = sc?.getBoundingClientRect();
      return { found: !!sc, bottom: r?.bottom, vh: innerHeight, scrollH: sc?.scrollHeight, clientH: sc?.clientHeight };
    });
    console.log(info.project.name, "hosted", JSON.stringify({ area, g }));
    await page.screenshot({ path: info.outputPath("hosted-bottom.png") });
    if (isMobile) expect.soft(Math.abs((g.bottom ?? 0) - g.vh)).toBeLessThanOrEqual(1);
    else expect.soft(area.pb).toBe("16px");
  });

  test("profile: the last row clears the bottom edge on phones", async ({ page, isMobile }, info) => {
    await page.route(/localhost:3000\/user$/, async (r) => {
      if (r.request().method() !== "POST") return r.fallback();
      const res = await r.fetch();
      const body = await res.json().catch(() => ({}));
      await r.fulfill({ response: res, json: { ...body, terms_accepted_at: new Date().toISOString() } });
    });
    for (const size of isMobile ? [{ width: 412, height: 839 }, { width: 360, height: 640 }, { width: 320, height: 568 }, { width: 375, height: 380 }] : [{ width: 1280, height: 720 }]) {
      await page.setViewportSize(size);
      await page.goto("/profile");
      await page.waitForTimeout(2500);
      const g = await page.evaluate(() => {
        const sc = document.querySelector<HTMLElement>(".h-\\[100dvh\\].overflow-y-auto")!;
        sc.scrollTo({ top: sc.scrollHeight });
        const root = sc.firstElementChild as HTMLElement;
        // Deepest last visible element in the profile column.
        const all = [...root.querySelectorAll<HTMLElement>("*")].filter((e) => e.offsetParent && e.getBoundingClientRect().height > 0);
        const lowest = Math.max(...all.map((e) => e.getBoundingClientRect().bottom));
        return { lowest, vh: innerHeight, pb: getComputedStyle(sc).paddingBottom, rootPb: getComputedStyle(root).paddingBottom, scrollable: sc.scrollHeight > sc.clientHeight };
      });
      await page.waitForTimeout(300);
      await page.screenshot({ path: info.outputPath(`profile-${size.width}.png`) });
      console.log(info.project.name, "profile", size.width, JSON.stringify(g));
      expect.soft(g.vh - g.lowest, `gap under last row at ${size.width}`).toBeGreaterThanOrEqual(isMobile ? 16 : 16);
    }
  });
});

test.describe("extra", () => {
  test("CARD-39/41: the in-flight wash while its tile is swiped away and back", async ({ page, isMobile }, info) => {
    test.skip(!isMobile, "touch only");
    const srv = await serve(page, []);
    srv.delay.join = 15000;
    await openPlay(page, isMobile);
    await expect(card(page, "QA Hold Join")).toBeVisible();
    const at = await settledCentre(page, "QA Hold Join");
    await touchHold(page, at, 1150);
    const sample = () =>
      card(page, "QA Hold Join").evaluate((item) => {
        const t = item.querySelectorAll<HTMLElement>(".slot-tile")[0];
        const hw = t.querySelector<HTMLElement>("[data-hold-wash]");
        return {
          x: Math.round(t.getBoundingClientRect().left),
          centred: t.classList.contains("slot-tile--current"),
          wash: hw ? getComputedStyle(hw).transform : "none-el",
          line: t.querySelector(".slot-hint")?.textContent?.trim(),
        };
      });
    const strip = (await card(page, "QA Hold Join").locator(".slot-strip").boundingBox())!;
    const y = strip.y + strip.height / 2;
    const out: unknown[] = [];
    const drag = async (from: number, to: number) => {
      const d = await touchDown(page, { x: from, y });
      for (let i = 1; i <= 20; i++) {
        await d.move({ x: from + ((to - from) * i) / 20, y });
        out.push(await sample());
      }
      await d.up();
      for (let i = 0; i < 8; i++) { await page.waitForTimeout(60); out.push(await sample()); }
    };
    await drag(strip.x + strip.width * 0.85, strip.x + strip.width * 0.15);
    await page.screenshot({ path: info.outputPath("away.png") });
    await drag(strip.x + strip.width * 0.15, strip.x + strip.width * 0.85);
    await page.screenshot({ path: info.outputPath("back.png") });
    console.log("swipe away/back:\n" + out.map((o) => JSON.stringify(o)).join("\n"));
  });

  test("real latency of the two refetches (read-only GETs)", async ({ page, isMobile }) => {
    test.skip(isMobile, "once");
    await page.route(/localhost:3000\/user$/, async (r) => {
      if (r.request().method() !== "POST") return r.fallback();
      const res = await r.fetch();
      const body = await res.json().catch(() => ({}));
      await r.fulfill({ response: res, json: { ...body, terms_accepted_at: new Date().toISOString() } });
    });
    const times: string[] = [];
    page.on("requestfinished", (req) => {
      const u = req.url();
      if (/rooms\/playable|timeslots\/joined/.test(u)) {
        const t = req.timing();
        times.push(`${u.replace(/.*3000/, "")} ${Math.round(t.responseEnd - t.requestStart)}ms`);
      }
    });
    for (let i = 0; i < 4; i++) {
      await openPlay(page, false);
      // Both load together on a fresh page, as they refetch together after a join.
      await page.waitForTimeout(2500);
    }
    console.log("latencies:\n" + times.join("\n"));
  });
});

// ---- Re-verify F's fixes (handingOver freeze, keyed hub veil) --------------
test.describe("reverify", () => {
  test.beforeEach(async ({ page, isMobile }) => {
    test.skip(!isMobile, "touch only");
    await page.addInitScript(RECORDER);
  });

  const tapMore = async (page: Page) =>
    page.touchscreen.tap(...(Object.values(await centreOf(page, ".hub-card button:has-text('More')")) as [number, number]));
  const tapMyGames = async (page: Page) =>
    page.touchscreen.tap(...(Object.values(await centreOf(page, "[data-my-games]")) as [number, number]));
  const tileLabels = (page: Page, name: string) =>
    card(page, name).evaluate((item) =>
      [...item.querySelectorAll(".slot-tile")].map((t) => t.getAttribute("aria-label")?.split(", features")[0])
    );
  const switchDay = async (page: Page, short: string) => {
    await page.touchscreen.tap(...(Object.values(await centreOf(page, `[data-days] button >> text=/^\\s*${short}\\s*$/`)) as [number, number]));
    await page.waitForTimeout(1200);
  };

  test("CARD-33 fix: More after a confirmed join shows fresh data with the new seat", async ({ page, isMobile }) => {
    const srv = await serve(page, []);
    await openPlay(page, isMobile);
    await expect(card(page, "QA Hold Join")).toBeVisible();
    await touchHold(page, await settledCentre(page, "QA Hold Join"), 1150);
    await expect(page.locator(".hub-card")).toBeVisible({ timeout: 5000 });
    // Someone else joins 19:00 while we're in the hub.
    findSlot(srv, 96011).s.players.push(...many(3, 400));
    await page.waitForTimeout(600);
    await tapMore(page);
    await expect(card(page, "QA Hold Join")).toBeVisible();
    await page.waitForTimeout(1500);
    const labels = await tileLabels(page, "QA Hold Join");
    console.log("after More:", JSON.stringify(labels));
    expect.soft(labels[0]).toMatch(/18:00, 5 of 10 players, you're in/);
    // 19:00 stays at 2: the global staleTime is 1 h, so returning to the deck never refetches (pre-existing).
    expect.soft(labels[1]).toMatch(/19:00, 2 of 10/);
  });

  test("REGRESSION? join -> hub -> leave last game: the deck follows the rooms query again", async ({ page, isMobile }, info) => {
    const srv = await serve(page, []);
    await openPlay(page, isMobile);
    await expect(card(page, "QA Hold Join")).toBeVisible();
    await touchHold(page, await settledCentre(page, "QA Hold Join"), 1150);
    await expect(page.locator(".hub-card")).toBeVisible({ timeout: 5000 });
    await page.waitForTimeout(600);
    await startLog(page, "QA Hold Join");
    await touchHold(page, await centreOf(page, '[aria-label="Leave game"]'), 1150);
    await expect(page.locator(".deck-scroll")).toBeVisible({ timeout: 6000 });
    await page.waitForTimeout(1500);
    dump("join->hub->leave last", await getLog(page));
    const first = await tileLabels(page, "QA Hold Join");
    console.log("deck after hub leave:", JSON.stringify(first));
    expect.soft(first[0], "seat gone (CARD-42)").toMatch(/18:00, 4 of 10 players$/);
    // Server changes; a day switch refetches with a new key.
    findSlot(srv, 96011).s.players.push(...many(3, 400));
    const before = srv.calls.filter((c) => c === "GET playable").length;
    await switchDay(page, "Th");
    const fetched = srv.calls.filter((c) => c === "GET playable").length - before;
    const after = await tileLabels(page, "QA Hold Join").catch(() => ["(card gone)"]);
    await page.screenshot({ path: info.outputPath("after-day-switch.png") });
    console.log("after day switch:", fetched, "fetches;", JSON.stringify(after));
    expect.soft(fetched).toBeGreaterThan(0);
    expect.soft(after[1], "deck draws the refetched rooms").toMatch(/19:00, 5 of 10/);
  });

  test("REGRESSION? deck -> My games -> leave last game: the deck follows the rooms query again", async ({ page, isMobile }) => {
    const srv = await serve(page, [96030]);
    await openPlay(page, isMobile);
    await expect(page.locator(".hub-card")).toBeVisible();
    await tapMore(page);
    await expect(card(page, "QA Hold Join")).toBeVisible();
    await startLog(page, "QA Hold Join");
    await tapMyGames(page);
    await expect(page.locator(".hub-card")).toBeVisible({ timeout: 5000 });
    const leaving = await getLog(page);
    dump("My games tap (deck leaving)", leaving.slice(0, 6));
    await page.waitForTimeout(600);
    await touchHold(page, await centreOf(page, '[aria-label="Leave game"]'), 1150);
    await expect(page.locator(".deck-scroll")).toBeVisible({ timeout: 6000 });
    await page.waitForTimeout(1200);
    findSlot(srv, 96011).s.players.push(...many(3, 400));
    await switchDay(page, "Th");
    const after = await tileLabels(page, "QA Hold Join").catch(() => ["(card gone)"]);
    console.log("My games path, after day switch:", JSON.stringify(after));
    expect.soft(after[1], "deck draws the refetched rooms").toMatch(/19:00, 5 of 10/);
  });

  test("pill with the owner's !pt-4 removal: hub status pill not clipped (CARD-37, informational)", async ({ page, isMobile }, info) => {
    await serve(page, [96030, 96040]);
    await openPlay(page, isMobile);
    await expect(page.locator(".hub-card")).toBeVisible();
    for (const size of [{ width: 412, height: 839 }, { width: 360, height: 560 }, { width: 320, height: 480 }]) {
      await page.setViewportSize(size);
      await page.waitForTimeout(600);
      const g = await page.evaluate(() => {
        const pill = [...document.querySelectorAll<HTMLElement>("span")].find((s) => s.textContent?.trim() === "You're in")!;
        const r = pill.getBoundingClientRect();
        let clip: Element | null = pill.parentElement;
        const clips: string[] = [];
        while (clip) {
          const cs = getComputedStyle(clip);
          if (cs.overflow !== "visible" || cs.overflowY !== "visible") {
            const cr = clip.getBoundingClientRect();
            if (r.top < cr.top - 0.5) clips.push(`${clip.className.toString().slice(0, 40)} top ${Math.round(cr.top)}`);
          }
          clip = clip.parentElement;
        }
        const hit = document.elementFromPoint((r.left + r.right) / 2, r.top + 2);
        return { pillTop: Math.round(r.top), pillBottom: Math.round(r.bottom), clippedBy: clips, topEdgeHitsPill: !!hit && pill.contains(hit) };
      });
      await page.screenshot({ path: info.outputPath(`hub-pill-${size.width}.png`) });
      console.log("pill", size.width, size.height, JSON.stringify(g));
    }
  });
});

test.describe("reverify controls", () => {
  test("control: no hand-over this session, a day switch redraws the deck", async ({ page, isMobile }) => {
    test.skip(!isMobile, "touch only");
    const srv = await serve(page, []);
    await openPlay(page, isMobile);
    await expect(card(page, "QA Hold Join")).toBeVisible();
    findSlot(srv, 96011).s.players.push(...many(3, 400));
    const before = srv.calls.filter((c) => c === "GET playable").length;
    await page.touchscreen.tap(...(Object.values(await centreOf(page, `[data-days] button >> text=/^\\s*Th\\s*$/`)) as [number, number]));
    await page.waitForTimeout(1200);
    const labels = await card(page, "QA Hold Join").evaluate((item) =>
      [...item.querySelectorAll(".slot-tile")].map((t) => t.getAttribute("aria-label")?.split(", features")[0]));
    console.log("control:", srv.calls.filter((c) => c === "GET playable").length - before, "fetches;", JSON.stringify(labels));
    expect.soft(labels[1]).toMatch(/19:00, 5 of 10/);
  });

  test("More after a confirmed join: does the deck refetch on the way back?", async ({ page, isMobile }) => {
    test.skip(!isMobile, "touch only");
    const srv = await serve(page, []);
    await openPlay(page, isMobile);
    await expect(card(page, "QA Hold Join")).toBeVisible();
    await touchHold(page, await settledCentre(page, "QA Hold Join"), 1150);
    await expect(page.locator(".hub-card")).toBeVisible({ timeout: 5000 });
    await page.waitForTimeout(800);
    findSlot(srv, 96011).s.players.push(...many(3, 400));
    const mark = srv.calls.length;
    await page.touchscreen.tap(...(Object.values(await centreOf(page, ".hub-card button:has-text('More')")) as [number, number]));
    await expect(card(page, "QA Hold Join")).toBeVisible();
    await page.waitForTimeout(1500);
    console.log("calls after More:", JSON.stringify(srv.calls.slice(mark)));
  });
});

test.describe("reverify corner", () => {
  test.beforeEach(async ({ page }) => page.addInitScript(RECORDER));
  test("confirmed join whose joined-slots refetch fails: the hub never mounts; does the deck still follow its query?", async ({ page, isMobile }) => {
    test.skip(!isMobile, "touch only");
    const srv = await serve(page, []);
    await openPlay(page, isMobile);
    await expect(card(page, "QA Hold Join")).toBeVisible();
    let failJoined = false;
    await page.route(/localhost:3000\/timeslots\/joined/, (r) => (failJoined ? r.abort("connectionrefused") : r.fallback()));
    failJoined = true;
    await startLog(page, "QA Hold Join");
    await touchHold(page, await settledCentre(page, "QA Hold Join"), 1150);
    await page.waitForTimeout(2500);
    const log = await getLog(page);
    dump("joined refetch fails", log.filter((e, i) => i === 0 || e.line !== log[i - 1].line || e.hub !== log[i - 1].hub));
    const hubShown = await page.locator(".hub-card").count();
    findSlot(srv, 96011).s.players.push(...many(3, 400));
    await page.touchscreen.tap(...(Object.values(await centreOf(page, `[data-days] button >> text=/^\\s*Th\\s*$/`)) as [number, number]));
    await page.waitForTimeout(1500);
    const labels = await card(page, "QA Hold Join").evaluate((item) =>
      [...item.querySelectorAll(".slot-tile")].map((t) => t.getAttribute("aria-label")?.split(", features")[0])).catch(() => ["(no card)"]);
    console.log("hub shown:", hubShown, "labels after day switch:", JSON.stringify(labels));
    expect.soft(labels[1], "deck follows its query").toMatch(/19:00, 5 of 10/);
  });
});
