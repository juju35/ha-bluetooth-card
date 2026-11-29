import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { mockHass, NOW } from "../scripts/screenshots/mock.mjs";
import { load, timers } from "./load.mjs";

const bt = load([
  "normMac",
  "macIn",
  "store",
  "subscribe",
  "unsubscribe",
  "onAdvertisements",
  "subscribeAdvertisements",
  "REFRESH_MS",
  "onScannerDetails",
  "onAllocations",
  "onEntries",
  "scannersOf",
  "devicesOf",
  "summaryOf",
  "scannerKind",
  "quality",
  "radarRadius",
  "sceneSvg",
  "plural",
  "STRINGS",
  "BluetoothCard",
  "BluetoothMiniCard",
  "BluetoothCardEditor",
  "BluetoothMiniCardEditor",
  "history",
]);

const settle = () => new Promise((r) => setTimeout(r, 0));
// A fresh store, filled with the mock's websocket answers as if a card had subscribed.
const withData = async (opts = {}) => {
  const s = bt.store;
  for (const m of [s.ads, s.scanners, s.alloc, s.mode, s.entries]) m.clear();
  s.unsubs = [];
  s.subs = 0;
  s.pending = false;
  s.denied = false;
  s.cards.clear();
  const hass = mockHass(opts);
  bt.subscribe(hass);
  for (let i = 0; i < 10; i++) await settle();
  // Still subscribed (as a card on screen would be): closing would clear the scanners.
  bt.store.subs = 0;
  bt.store.unsubs = [];
  return hass;
};
const card = (Cls, config = {}, hass) => {
  const el = new Cls();
  el._now = () => NOW;
  el._config = { type: "custom:x", ...config };
  el._hass = hass;
  el._update = () => {};
  return el;
};
const render = (el) => {
  el._collect();
  return el._render();
};
const text = (html) => html.replace(/<style>[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const click = (el, act, v) => el._click({ composedPath: () => [{ dataset: { act, v } }] });

test("MAC addresses are normalised, and found in a config entry title", () => {
  assert.equal(bt.normMac("a8:42:e3:5c:10:4e"), "A8:42:E3:5C:10:4E");
  assert.equal(bt.normMac("a8-42-e3-5c-10-4e"), "A8:42:E3:5C:10:4E");
  assert.equal(bt.macIn("Living room proxy (a8:42:e3:5c:10:4e)"), "A8:42:E3:5C:10:4E");
  assert.equal(bt.macIn("hci0"), null);
});

test("the scanners: online ones from their details, offline ones from their config entries; kind, mode and slots", async () => {
  const hass = await withData();
  const list = bt.scannersOf(hass, {});
  assert.equal(list.length, 5);
  const by = Object.fromEntries(list.map((s) => [s.name, s]));
  assert.equal(by.hci0.kind, "local");
  assert.equal(by["Living room proxy"].kind, "esphome");
  assert.equal(by["Kitchen Plus Plug"].kind, "shelly");
  assert.equal(by["Garden proxy"].online, false);
  assert.equal(by["Garden proxy"].level, "alert");
  assert.deepEqual({ ...by["Living room proxy"].slots }, { used: 3, total: 3 });
  assert.equal(by["Living room proxy"].level, "warn");
  assert.equal(by["Kitchen Plus Plug"].mode, "passive");
  assert.equal(bt.scannersOf(hass, { exclude_scanners: ["Garden proxy"] }).length, 4);
});

test("the devices: registered ones heard or not, their best scanner, connection, Heard by and fallback", async () => {
  const hass = await withData();
  const scanners = bt.scannersOf(hass, {});
  const list = bt.devicesOf(hass, {}, scanners, NOW);
  assert.equal(list.length, 10);
  const by = Object.fromEntries(list.map((d) => [d.name, d]));
  const lock = by["Front door lock"];
  assert.equal(lock.connected, true);
  assert.equal(lock.rssi, -64);
  assert.equal(lock.sourceName, "Living room proxy");
  assert.equal(JSON.stringify(lock.heard.map((h) => h.name)), '["Living room proxy","Garage proxy"]');
  assert.equal(by["Garage door sensor"].stale, true);
  assert.equal(by["Garage door sensor"].level, "alert");
  assert.equal(by["Plant sensor"].fallback, true);
  assert.equal(by["Plant sensor"].sourceName, "hci0");
  assert.equal(by["Car key tag"].weak, true);
  // Unregistered addresses on request only.
  assert.ok(bt.devicesOf(hass, { show_unregistered: true }, scanners, NOW).length > 10);
  assert.equal(bt.devicesOf(hass, { exclude: ["Toothbrush"] }, scanners, NOW).length, 9);
});

test("a device sending the same data stays heard until Home Assistant says it is gone (#4)", async () => {
  const hass = await withData({ healthy: true });
  const scanners = bt.scannersOf(hass, {});
  const addr = "A4:C1:38:5D:2E:91";
  const name = "Bedroom thermometer";
  const of = (now) => bt.devicesOf(hass, {}, scanners, now).find((d) => d.name === name);
  // No new advertisement for an hour (same reading): still heard.
  assert.equal(of(NOW + 3600 * 1000).stale, false);
  // Gone for Home Assistant: not heard, with the time it was last heard.
  bt.onAdvertisements({ remove: [{ address: addr.toLowerCase() }] }, NOW);
  const gone = of(NOW);
  assert.equal(gone.stale, true);
  assert.equal(gone.level, "alert");
  assert.ok(gone.lastSeen);
  // Off the range: no scanner hears it lately.
  assert.equal(gone.heard.length, 0);
  // An unregistered address gone for Home Assistant is forgotten.
  bt.onAdvertisements({ remove: [{ address: "7F:12:9A:3B:44:01" }] }, NOW);
  assert.ok(!bt.devicesOf(hass, { show_unregistered: true }, scanners, NOW).some((d) => d.address === "7F:12:9A:3B:44:01"));
  assert.equal(bt.store.ads.has("7F:12:9A:3B:44:01"), false);
  // Heard again.
  bt.onAdvertisements({ add: [{ address: addr, source: "hci0", rssi: -70, time: NOW / 1000 }] }, NOW);
  assert.equal(of(NOW).stale, false);
  // A new subscription's first answer is Home Assistant's whole history: an address left out is gone.
  bt.onAdvertisements({ add: [] }, NOW, true);
  assert.equal(of(NOW).stale, true);
});

test("the advertisements are subscribed to again, the first answer of each subscription read as a snapshot", async () => {
  const calls = [];
  const conn = {
    subscribeMessage: async (cb, msg) => {
      const sub = { cb, msg, closed: false };
      calls.push(sub);
      return () => {
        sub.closed = true;
      };
    },
  };
  bt.store.ads.clear();
  const close = await bt.subscribeAdvertisements(conn);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].msg.type, "bluetooth/subscribe_advertisements");
  calls[0].cb({ add: [{ address: "11:22:33:44:55:66", source: "hci0", rssi: -60, time: NOW / 1000 }] });
  // Not the first answer any more: an add without the address does not make it gone.
  calls[0].cb({ add: [] });
  assert.equal(bt.store.ads.get("11:22:33:44:55:66").gone, false);
  close();
  assert.equal(calls[0].closed, true);
});

test("every REFRESH_MS a new advertisement subscription opens, then the previous one closes; none after closing", async () => {
  mock.timers.enable({ apis: ["setInterval"] });
  const saved = { ...timers };
  timers.setInterval = (...a) => setInterval(...a);
  timers.clearInterval = (t) => clearInterval(t);
  try {
    const calls = [];
    const conn = {
      subscribeMessage: async (cb) => {
        const sub = { cb, closed: false };
        calls.push(sub);
        return () => {
          sub.closed = true;
        };
      },
    };
    bt.store.ads.clear();
    const close = await bt.subscribeAdvertisements(conn);
    calls[0].cb({ add: [{ address: "11:22:33:44:55:66", source: "hci0", rssi: -60, time: NOW / 1000 }] });
    mock.timers.tick(bt.REFRESH_MS);
    for (let i = 0; i < 5; i++) await settle();
    assert.equal(calls.length, 2);
    assert.equal(calls[0].closed, true);
    assert.equal(calls[1].closed, false);
    // The new subscription's first answer is a snapshot: the address it leaves out is gone.
    calls[1].cb({ add: [] });
    assert.equal(bt.store.ads.get("11:22:33:44:55:66").gone, true);
    close();
    assert.equal(calls[1].closed, true);
    mock.timers.tick(bt.REFRESH_MS * 3);
    for (let i = 0; i < 5; i++) await settle();
    assert.equal(calls.length, 2);
  } finally {
    Object.assign(timers, saved);
    mock.timers.reset();
  }
});

test("the summary: scanners up, slots, issues (a scanner offline, a device not heard)", async () => {
  const hass = await withData();
  const scanners = bt.scannersOf(hass, {});
  const s = bt.summaryOf(scanners, bt.devicesOf(hass, {}, scanners, NOW));
  assert.equal(s.up, 4);
  assert.equal(s.scanners, 5);
  assert.equal(s.slotsUsed, 4);
  assert.equal(s.slotsTotal, 9);
  assert.equal(s.issues, 2);
  assert.equal(s.full, 1);
  const healthy = await withData({ healthy: true });
  const hs = bt.scannersOf(healthy, {});
  const h = bt.summaryOf(hs, bt.devicesOf(healthy, {}, hs, NOW));
  assert.equal(h.issues, 0);
  assert.equal(h.full, 0);
});

test("closing the last subscription forgets the scanners, slots and modes, keeps the advertisements", async () => {
  await withData();
  const s = bt.store;
  s.subs = 1;
  s.unsubs = [() => {}];
  bt.unsubscribe();
  assert.equal(s.scanners.size, 0);
  assert.equal(s.alloc.size, 0);
  assert.equal(s.mode.size, 0);
  assert.ok(s.ads.size > 0);
});

test("a scanner without a type is local only for an hciN adapter", () => {
  assert.equal(bt.scannerKind({ adapter: "hci1" }, null), "local");
  assert.equal(bt.scannerKind({ adapter: "AA:BB:CC:DD:EE:FF", name: "Attic" }, null), "proxy");
  assert.equal(bt.scannerKind({ type: "usb" }, null), "local");
  assert.equal(bt.scannerKind({ type: "remote", name: "x" }, { manufacturer: "Shelly" }), "shelly");
});

test("a scanner removed from the details goes offline; allocations accept both shapes", async () => {
  await withData();
  bt.onScannerDetails({ remove: [{ source: "a8:42:e3:5c:22:90" }] }, NOW);
  assert.equal(bt.store.scanners.get("A8:42:E3:5C:22:90").online, false);
  bt.onAllocations({ source: "A8:42:E3:5C:22:90", slots: 3, free: 3, allocated: [] });
  bt.onAllocations([{ source: "A8:42:E3:5C:22:90", slots: 3, free: 1, allocated: ["aa:bb:cc:dd:ee:ff"] }]);
  assert.equal(bt.store.alloc.get("A8:42:E3:5C:22:90").allocated.join(), "AA:BB:CC:DD:EE:FF");
});

test("signal helpers: bars and radar distance", () => {
  assert.equal(bt.quality(-55), 4);
  assert.equal(bt.quality(-65), 3);
  assert.equal(bt.quality(-75), 2);
  assert.equal(bt.quality(-90), 1);
  assert.equal(bt.quality(null), 0);
  assert.ok(bt.radarRadius(-50) < bt.radarRadius(-70));
  assert.equal(bt.radarRadius(-120), 132);
});

test("the scene: a lost device in red, a weak link amber, a connected link thick", () => {
  const svg = bt.sceneSvg({ lost: true, weak: true, connected: true });
  assert.match(svg, /class="lost"/);
  assert.match(svg, /class="weak"/);
  assert.match(svg, /class="conn"/);
  assert.match(svg, /alarm blink/);
  assert.doesNotMatch(bt.sceneSvg({}), /lost|weak|conn/);
});

test("the full card: banner, status chips, sub-tabs with counts, scanner and device tiles", async () => {
  const hass = await withData();
  const html = render(card(bt.BluetoothCard, {}, hass));
  const t = text(html);
  assert.match(t, /Bluetooth 2 issues/);
  assert.match(t, /1 adapter 4 proxies 10 devices/);
  assert.match(t, /Devices Range/);
  assert.match(t, /4 \/ 5 online 1 scanner offline 1 not heard Slots full/);
  assert.match(t, /All · 15 Scanners · 5 Devices · 10 Attention · 7/);
  // Issues first: the offline proxy and the silent device lead.
  assert.match(t, /Garden proxy Unavailable Garage door sensor not heard for 3 h Living room proxy 3 \/ 3 slots/);
  assert.match(t, /Car key tag Weak signal · −88 dBm/);
  assert.match(t, /Front door lock Connected · −64 dBm/);
  assert.match(t, /Show all · 15/);
  assert.match(html, /class="badge s-alert"/);
});

test("sub-tabs, show all, and a device opening the Range tab with its detail", async () => {
  const hass = await withData();
  const el = card(bt.BluetoothCard, {}, hass);
  render(el);
  click(el, "filter", "scanners");
  let t = text(render(el));
  assert.match(t, /hci0/);
  assert.doesNotMatch(t, /Toothbrush/);
  click(el, "filter", "attention");
  t = text(render(el));
  assert.match(t, /Garden proxy/);
  assert.doesNotMatch(t, /Bedroom thermometer/);
  click(el, "filter", "all");
  click(el, "more");
  assert.match(text(render(el)), /Show less/);
  click(el, "device", "54:D2:72:A1:0C:3F");
  const html = render(el);
  t = text(html);
  assert.match(html, /class="radar"/);
  assert.match(t, /Heard by Living room proxy .*−64 dBm Garage proxy .*−77 dBm/);
  assert.match(t, /connected via Living room proxy/);
  assert.match(html, /data-nav="\/config\/devices\/device\/dev_lock"/);
});

test("Heard by only with two scanners or more; the scanner otherwise in the detail line", async () => {
  const hass = await withData();
  const el = card(bt.BluetoothCard, {}, hass);
  render(el);
  click(el, "device", "60:4B:5A:2C:11:08");
  const t = text(render(el));
  assert.doesNotMatch(t, /Heard by/);
  assert.match(t, /advertising · hci0/);
});

test("the offline scanner's range shows the devices it heard, in red", async () => {
  const hass = await withData();
  const el = card(bt.BluetoothCard, {}, hass);
  render(el);
  click(el, "scanner", "A8:42:E3:5C:31:07");
  const html = render(el);
  assert.match(html, /class="radar off"/);
  assert.equal((html.match(/class="pt lost/g) || []).length, 3);
});

test("show_range: false leaves the tabs out; the healthy pill", async () => {
  const hass = await withData({ healthy: true });
  const html = render(card(bt.BluetoothCard, { show_range: false }, hass));
  assert.doesNotMatch(html, /class="tabs"/);
  assert.match(html, /class="subtabs"/);
  assert.match(text(html), /Bluetooth Healthy/);
});

test("a non-admin user gets a notice (the websocket API is admin only)", async () => {
  const s = bt.store;
  s.unsubs = [];
  s.subs = 0;
  s.pending = false;
  const hass = mockHass({ admin: false });
  bt.subscribe(hass);
  bt.unsubscribe();
  assert.equal(s.denied, true);
  assert.match(text(render(card(bt.BluetoothCard, {}, hass))), /only available to administrators/);
  s.denied = false;
});

test("the mini card: chips, then the full card behind its detail button", async () => {
  const hass = await withData();
  const el = card(bt.BluetoothMiniCard, {}, hass);
  const t = text(render(el));
  assert.match(t, /4\/5 scanners/);
  assert.match(t, /9\/10 devices/);
  assert.match(t, /1 scanner offline/);
  assert.match(t, /1 not heard/);
  assert.match(t, /Slots full/);
  el._zoomed = true;
  assert.match(text(render(el)), /All · 15/);
});

test("every language has every English key, with the plural forms of its language", () => {
  const en = Object.keys(bt.STRINGS.en);
  for (const [lang, table] of Object.entries(bt.STRINGS)) {
    for (const k of en) {
      const base = k.replace(/_(one|other)$/, "");
      if (base !== k) assert.ok(`${base}_other` in table, `${lang}: ${base}_other`);
      else assert.ok(k in table, `${lang}: ${k}`);
    }
  }
  const hass = { language: "ru", locale: { language: "ru" } };
  assert.equal(bt.plural(hass, {}, "devices", 3), "3 устройства");
  assert.equal(bt.plural(hass, {}, "devices", 5), "5 устройств");
});

test("the editors keep the YAML minimal", () => {
  const ed = new bt.BluetoothCardEditor();
  ed.setConfig({});
  const schema = ed._schema.call({ _hass: { language: "en" }, _config: {}, constructor: bt.BluetoothCardEditor });
  const names = JSON.stringify(schema);
  for (const k of ["sort", "default_tab", "max_devices", "weak_rssi", "show_range", "show_unregistered"]) assert.ok(names.includes(`"${k}"`), k);
  const mini = bt.BluetoothMiniCardEditor.prototype._schema.call({ _hass: { language: "en" }, _config: {}, constructor: bt.BluetoothMiniCardEditor });
  assert.ok(JSON.stringify(mini).includes('"zoom"'));
});
