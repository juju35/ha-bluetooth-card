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
  "isScannerDevice",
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

// Every time below comes from the mock's NOW: pass it to the helpers and override a card's `_now` (see `card`), never
// rely on the real clock (the guard test at the end shifts it and expects the same render).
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

test("a local adapter's own registry device is its scanner, not a device it hears (#12)", async () => {
  const hass = await withData({ healthy: true });
  const scanners = bt.scannersOf(hass, {});
  const devices = bt.devicesOf(hass, {}, scanners, NOW);
  const hci = "00:1A:7D:DA:71:13";
  // Still a scanner, online, named after its adapter; not listed again as a device, nor counted as one not heard.
  assert.equal(scanners.find((s) => s.source === hci)?.online, true);
  assert.equal(scanners.find((s) => s.source === hci)?.name, "hci0");
  assert.equal(devices.some((d) => d.address === hci), false);
  assert.equal(devices.length, 10);
  const sum = bt.summaryOf(scanners, devices);
  assert.equal(sum.missing, 0);
  assert.equal(sum.issues, 0);
  // An ESPHome proxy listing its Bluetooth address: a scanner too, named and typed from its device, not a device.
  const lr = "A8:42:E3:5C:10:4E";
  assert.equal(devices.some((d) => d.address === lr), false);
  assert.equal(scanners.find((s) => s.source === lr)?.kind, "esphome");
  // Matched to the scanner itself only: a scanner's own address, or a device of a Bluetooth config entry.
  const adapter = hass.devices.dev_hci0;
  assert.equal(bt.isScannerDevice(hci, adapter), true);
  // A device with a Bluetooth connection of its own (heard through a scanner) stays listed.
  assert.equal(bt.isScannerDevice("A4:C1:38:5D:2E:91", hass.devices.dev_thermo), false);
  assert.equal(bt.isScannerDevice("AA:BB:CC:DD:EE:FF", { identifiers: [["bthome", "AA:BB:CC:DD:EE:FF"]], config_entries: ["bthome_aabb"] }), false);
  // Before the scanners are known: the local adapter is still recognised by its Bluetooth config entry.
  const saved = new Map(bt.store.scanners);
  bt.store.scanners.clear();
  assert.equal(bt.isScannerDevice("00:1A:7D:DA:71:99", adapter), true, "an adapter whose address changed");
  for (const [k, v] of saved) bt.store.scanners.set(k, v);
});

test("passive devices of Bluetooth integrations (BTHome, Shelly BLU, Govee) stay listed (#14, #15)", async () => {
  const hass = await withData({ healthy: true });
  // As Home Assistant's passive update processor registers them: the Bluetooth domain in their identifiers, their
  // address as a Bluetooth connection, created by their own integration's config entry; heard, not connectable,
  // through the Shelly passive scanner and the local adapter.
  const passive = [
    { id: "dev_blu_door", name: "Shelly BLU Door/Window", maker: "Shelly", model: "BLU Door/Window", address: "38:39:8F:A1:22:01", entry: "bthome_01" },
    { id: "dev_blu_button", name: "Shelly BLU Button1", maker: "Shelly", model: "BLU Button1", address: "B0:C7:DE:11:45:9A", entry: "bthome_02" },
    { id: "dev_govee", name: "Govee H5179", maker: "Govee", model: "H5179", address: "A4:C1:38:7B:90:3C", entry: "govee_ble_01" },
  ];
  const devices = { ...hass.devices };
  for (const p of passive)
    devices[p.id] = {
      id: p.id, name: p.name, name_by_user: null, manufacturer: p.maker, model: p.model, sw_version: null,
      connections: [["bluetooth", p.address]], identifiers: [["bluetooth", p.address]], config_entries: [p.entry], via_device_id: null, area_id: null, disabled_by: null,
    };
  const h = { ...hass, devices };
  const t = NOW / 1000 - 5;
  bt.onAdvertisements(
    { add: passive.map((p) => ({ address: p.address, name: p.name, rssi: -70, source: "34:94:54:7A:0B:D2", connectable: false, time: t })) },
    NOW,
  );
  const scanners = bt.scannersOf(h, {});
  const list = bt.devicesOf(h, {}, scanners, NOW);
  for (const p of passive) {
    assert.equal(bt.isScannerDevice(p.address, devices[p.id]), false, p.name);
    const d = list.find((x) => x.address === p.address);
    assert.ok(d, `${p.name} listed`);
    assert.equal(d.registered, true);
    assert.equal(d.stale, false);
    assert.equal(d.connectable, false);
    assert.equal(d.sourceName, "Kitchen Plus Plug");
  }
  // The mock's own passive devices (Xiaomi, Inkbird, Govee) too, and the local adapter still left out.
  for (const a of ["A4:C1:38:5D:2E:91", "49:42:08:00:66:1D", "A4:C1:38:0F:72:44"]) assert.ok(list.some((x) => x.address === a), a);
  assert.equal(list.some((x) => x.address === "00:1A:7D:DA:71:13"), false);
  assert.equal(list.length, 13);
  // Nothing known yet (no scanner, no config entry): a passive device is never taken for a scanner.
  const saved = [new Map(bt.store.scanners), new Map(bt.store.entries)];
  bt.store.scanners.clear();
  bt.store.entries.clear();
  for (const p of passive) assert.equal(bt.isScannerDevice(p.address, devices[p.id]), false, p.name);
  for (const [k, v] of saved[0]) bt.store.scanners.set(k, v);
  for (const [k, v] of saved[1]) bt.store.entries.set(k, v);
});

test("a device sending the same data stays heard until Home Assistant says it is gone (#4)", async () => {
  const hass = await withData({ healthy: true });
  const scanners = bt.scannersOf(hass, {});
  const addr = "A4:C1:38:5D:2E:91";
  const name = "Bedroom thermometer";
  const of = (now) => bt.devicesOf(hass, {}, scanners, now).find((d) => d.name === name);
  // No new advertisement for an hour (same reading): still heard.
  assert.equal(of(NOW + 3600 * 1000).stale, false);
  // Gone for Home Assistant, its entities unavailable: not heard, with the time it was last heard.
  bt.onAdvertisements({ remove: [{ address: addr.toLowerCase() }] }, NOW);
  hass.states["sensor.bedroom_thermometer_temperature"].state = "unavailable";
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

test("a sleepy battery device behind a proxy, dropped by the Bluetooth stack but available for its integration, is quiet, not « not heard » (#6)", async () => {
  const hass = await withData({ healthy: true });
  const scanners = bt.scannersOf(hass, {});
  const proxy = scanners.find((s) => s.name === "Living room proxy").source;
  // A Shelly BLU Door/Window of the BTHome integration (a sleepy device: its entities stay available).
  const addr = "7C:C6:B6:61:2E:A3";
  const eid = "binary_sensor.shelly_blu_door_window_opening";
  hass.devices = { ...hass.devices, dev_blu: { id: "dev_blu", name: "Shelly BLU Door/Window", name_by_user: null, manufacturer: "Shelly", model: "BLU Door/Window", connections: [["bluetooth", addr]], identifiers: [["bthome", addr]], disabled_by: null } };
  hass.states[eid] = { entity_id: eid, state: "off", attributes: { device_class: "opening" }, last_changed: new Date(NOW - 3600000).toISOString(), last_updated: new Date(NOW - 3600000).toISOString() };
  hass.entities = { ...hass.entities, [eid]: { entity_id: eid, device_id: "dev_blu", platform: "bthome", labels: [] } };
  const of = () => bt.devicesOf(hass, {}, scanners, NOW).find((d) => d.address === addr);
  // Heard through the proxy four minutes ago (a burst on an event), then dropped by Home Assistant's Bluetooth stack.
  bt.onAdvertisements({ add: [{ address: addr, source: proxy.toLowerCase(), rssi: -76, time: (NOW - 240000) / 1000, name: "SBDW-002C" }] }, NOW);
  assert.equal(of().stale, false);
  bt.onAdvertisements({ remove: [{ address: addr }] }, NOW);
  // Left out of the next snapshot as well (the other devices still in it).
  const others = [...bt.store.ads.values()].filter((a) => a.address !== addr).map((a) => ({ address: a.address, source: a.source, rssi: a.rssi, time: a.time / 1000 }));
  bt.onAdvertisements({ add: others }, NOW, true);
  const quiet = of();
  assert.equal(quiet.stale, false);
  assert.equal(quiet.quiet, true);
  assert.equal(quiet.level, "ok");
  assert.equal(quiet.lastSeen, NOW - 240000);
  // Off the range: no signal, no scanner.
  assert.equal(quiet.rssi, null);
  assert.equal(quiet.source, null);
  assert.equal(quiet.heard.length, 0);
  // Not counted as an issue.
  assert.equal(bt.summaryOf(scanners, bt.devicesOf(hass, {}, scanners, NOW)).missing, 0);
  // The tile: when it was last heard, not « not heard »; no issue in the status chips.
  const el = card(bt.BluetoothCard, {}, hass);
  const html = text(render(el));
  assert.equal(el._deviceState(quiet), "last seen 4 min ago");
  assert.match(html, /Healthy/);
  assert.doesNotMatch(html, /not heard/);
  // A dead Shelly BLU: BTHome keeps a sleepy device's entities available for ever, so the time it was last heard
  // decides. Last heard 25 h ago (past the default `sleepy_timeout` of 24 h): not heard, an issue.
  const at = (h, config = {}) => bt.devicesOf(hass, config, scanners, NOW - 240000 + h * 3600000).find((d) => d.address === addr);
  const dead = at(25);
  assert.equal(hass.states[eid].state, "off");
  assert.equal(dead.quiet, false);
  assert.equal(dead.stale, true);
  assert.equal(dead.level, "alert");
  assert.equal(dead.lastSeen, NOW - 240000);
  assert.equal(bt.summaryOf(scanners, bt.devicesOf(hass, {}, scanners, NOW - 240000 + 25 * 3600000)).missing, 1);
  const deadCard = card(bt.BluetoothCard, {}, hass);
  deadCard._now = () => NOW - 240000 + 25 * 3600000;
  assert.match(text(render(deadCard)), /1 not heard/);
  // Last heard 2 h ago: quiet.
  assert.equal(at(2).quiet, true);
  assert.equal(at(2).stale, false);
  // A longer `sleepy_timeout`: still quiet after 25 h.
  assert.equal(at(25, { sleepy_timeout: 48 }).quiet, true);
  // Its entities updated since (a reading came in with the stack not holding the address): last seen then.
  hass.states[eid] = { ...hass.states[eid], last_updated: new Date(NOW + 20 * 3600000).toISOString() };
  assert.equal(at(25).quiet, true);
  assert.equal(at(25).lastSeen, NOW + 20 * 3600000);
  // Heard again.
  bt.onAdvertisements({ add: [{ address: addr, source: proxy, rssi: -74, time: NOW / 1000 }] }, NOW);
  assert.equal(of().stale, false);
  assert.equal(of().quiet, false);
  assert.equal(of().rssi, -74);
});

test("a registered device Home Assistant's Bluetooth stack never heard is quiet while its entities are available", async () => {
  const hass = await withData({ healthy: true });
  const scanners = bt.scannersOf(hass, {});
  // A Shelly BLU TRV, reached through its Shelly gateway: a Bluetooth connection, its entities from the Shelly integration.
  const addr = "F8:44:77:1C:9E:02";
  const eid = "climate.shelly_blu_trv";
  hass.devices = { ...hass.devices, dev_trv: { id: "dev_trv", name: "Shelly BLU TRV", name_by_user: null, manufacturer: "Shelly", model: "BLU TRV", connections: [["bluetooth", addr.toLowerCase()]], identifiers: [], disabled_by: null } };
  hass.states[eid] = { entity_id: eid, state: "heat", attributes: {}, last_changed: new Date(NOW - 7200000).toISOString(), last_updated: new Date(NOW - 120000).toISOString() };
  hass.entities = { ...hass.entities, [eid]: { entity_id: eid, device_id: "dev_trv", platform: "shelly", labels: [] } };
  const d = bt.devicesOf(hass, {}, scanners, NOW).find((x) => x.address === addr);
  assert.equal(d.quiet, true);
  assert.equal(d.level, "ok");
  assert.equal(d.lastSeen, NOW - 120000);
  // A device with no entity state: not heard.
  delete hass.states[eid];
  hass.entities = { ...hass.entities };
  assert.equal(bt.devicesOf(hass, {}, scanners, NOW).find((x) => x.address === addr).stale, true);
});

test("entities that do not follow the radio (events, buttons, other integrations) do not keep a device available", async () => {
  const hass = await withData({ healthy: true });
  const scanners = bt.scannersOf(hass, {});
  const addr = "3C:2E:F5:B0:11:7A";
  const dev = { id: "dev_btn", name: "Shelly BLU Button", name_by_user: null, manufacturer: "Shelly", model: "BLU Button1", connections: [["bluetooth", addr]], identifiers: [["bthome", addr]], disabled_by: null };
  hass.devices = { ...hass.devices, dev_btn: dev };
  const upd = new Date(NOW - 3600000).toISOString();
  const add = (eid, state, platform) => {
    hass.states[eid] = { entity_id: eid, state, attributes: {}, last_changed: upd, last_updated: upd };
    hass.entities = { ...hass.entities, [eid]: { entity_id: eid, device_id: "dev_btn", platform, labels: [] } };
  };
  // Its BTHome battery unavailable, its BTHome event entity (never unavailable), a Battery Notes entity and a
  // template attached to the device.
  add("sensor.shelly_blu_button_battery", "unavailable", "bthome");
  add("event.shelly_blu_button_button", "unknown", "bthome");
  add("sensor.shelly_blu_button_battery_type", "CR2032", "battery_notes");
  add("binary_sensor.shelly_blu_button_low", "off", "template");
  const d = bt.devicesOf(hass, {}, scanners, NOW).find((x) => x.address === addr);
  assert.equal(d.quiet, false);
  assert.equal(d.stale, true);
  assert.equal(d.level, "alert");
  // The battery back: quiet, last seen when it was updated.
  hass.states["sensor.shelly_blu_button_battery"] = { ...hass.states["sensor.shelly_blu_button_battery"], state: "87" };
  const back = bt.devicesOf(hass, {}, scanners, NOW).find((x) => x.address === addr);
  assert.equal(back.quiet, true);
  assert.equal(back.lastSeen, NOW - 3600000);
  // Without identifiers, the platform most of its entities come from is the radio's.
  hass.devices = { ...hass.devices, dev_btn: { ...dev, identifiers: [] } };
  add("sensor.shelly_blu_button_signal", "unavailable", "bthome");
  hass.states["sensor.shelly_blu_button_battery"] = { ...hass.states["sensor.shelly_blu_button_battery"], state: "unavailable" };
  assert.equal(bt.devicesOf(hass, {}, scanners, NOW).find((x) => x.address === addr).stale, true);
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
  for (const k of ["sort", "default_tab", "max_devices", "weak_rssi", "sleepy_timeout", "show_range", "show_unregistered"]) assert.ok(names.includes(`"${k}"`), k);
  const mini = bt.BluetoothMiniCardEditor.prototype._schema.call({ _hass: { language: "en" }, _config: {}, constructor: bt.BluetoothMiniCardEditor });
  assert.ok(JSON.stringify(mini).includes('"zoom"'));
  // The mini card's editor sets the unfolded view's sleepy_timeout too.
  assert.ok(JSON.stringify(mini).includes('"sleepy_timeout"'));
});

// A Date whose clock (Date.now() and new Date()) runs `offset` ms ahead of the real one; dates given explicitly stay.
const shiftedDate = (offset) =>
  class extends Date {
    constructor(...args) {
      super(...(args.length ? args : [Date.now() + offset]));
    }
    static now() {
      return Date.now() + offset;
    }
  };

test("the cards render the same whatever the real clock says: every time comes from NOW and _now", async () => {
  // A fresh bundle per clock: its store, subscriptions and cards only ever see that Date.
  const renders = async (offset) => {
    const m = load(["store", "subscribe", "BluetoothCard", "BluetoothMiniCard"], { clock: shiftedDate(offset) });
    const hass = mockHass();
    m.subscribe(hass);
    for (let i = 0; i < 10; i++) await settle();
    const out = [];
    for (const [Cls, config, act] of [
      [m.BluetoothCard, {}],
      [m.BluetoothCard, {}, ["device", "54:D2:72:A1:0C:3F"]],
      [m.BluetoothCard, {}, ["scanner", "A8:42:E3:5C:31:07"]],
      [m.BluetoothMiniCard, {}],
      [m.BluetoothMiniCard, { zoom: true }],
    ]) {
      const el = card(Cls, config, hass);
      out.push(render(el));
      if (act) {
        click(el, ...act);
        out.push(render(el));
      }
    }
    return out;
  };
  const now = await renders(0);
  assert.ok(now.every((html) => html.length > 0));
  assert.deepEqual(await renders(2 * 24 * 3600 * 1000), now);
});

test("offline_grace_hours: a device not heard for less than that is amber and no issue, red past it; scanners never wait", async () => {
  const hass = await withData();
  const scanners = bt.scannersOf(hass, {});
  const of = (hours, now = NOW) => bt.devicesOf(hass, { offline_grace_hours: hours }, scanners, now).find((d) => d.name === "Garage door sensor");
  // Last heard 3 h ago.
  assert.equal(of(0).level, "alert");
  assert.equal(of(3).level, "alert");
  assert.equal(of(4).level, "warn");
  assert.equal(of(4).stale, true);
  assert.equal(of(4, NOW + 3600 * 1000).level, "alert");
  const s = bt.summaryOf(scanners, bt.devicesOf(hass, { offline_grace_hours: 4 }, scanners, NOW));
  assert.deepEqual([s.missing, s.recent, s.offline, s.issues], [0, 1, 1, 1]);
  const t = text(render(card(bt.BluetoothCard, { offline_grace_hours: 4 }, hass)));
  assert.match(t, /1 scanner offline Recently offline: 1/);
  assert.match(t, /not heard for 3 h/);
  assert.match(text(render(card(bt.BluetoothMiniCard, { offline_grace_hours: 4 }, hass))), /Recently offline: 1/);
  // Never heard since the card opened: when its entities turned unavailable tells.
  const addr = "A4:C1:38:5D:2E:91";
  bt.store.ads.delete(addr);
  const id = "sensor.bedroom_thermometer_temperature";
  for (const [k, st] of Object.entries(hass.states)) if (hass.entities[k]?.device_id === hass.entities[id].device_id) hass.states[k] = { ...st, state: "unavailable", last_changed: new Date(NOW - 3600 * 1000).toISOString() };
  const lone = (hours) => bt.devicesOf(hass, { offline_grace_hours: hours }, scanners, NOW).find((d) => d.address === addr);
  assert.equal(lone(1).level, "alert");
  assert.equal(lone(2).level, "warn");
  assert.equal(lone(2).lastSeen, null);
});
