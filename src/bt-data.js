// ---------------------------------------------------------------------------
// Bluetooth data: the scanners, their connection slots and activity, and the devices they hear
// ---------------------------------------------------------------------------
import { ICONS } from "./core.js";
import { num } from "./helpers.js";

// A device not heard for this long is "not heard" (Home Assistant's own delay before a non-connectable device goes
// unavailable is 15 minutes).
export const STALE_MS = 15 * 60 * 1000;
// A scanner that heard a device within this delay is listed under "Heard by".
export const HEARD_MS = 5 * 60 * 1000;
// The activity curve of a scanner tile: one bucket a minute, the last 30 minutes.
export const BUCKETS = 30;
export const BUCKET_MS = 60 * 1000;

// "aa:bb:cc:dd:ee:ff" → "AA:BB:CC:DD:EE:FF"; anything else as it is.
export const normMac = (v) => {
  const s = String(v ?? "").trim();
  const hex = s.replace(/[^0-9a-f]/gi, "");
  return hex.length === 12 && /^[0-9a-f:-]+$/i.test(s) ? hex.toUpperCase().match(/../g).join(":") : s.toUpperCase();
};
// The first MAC address written in a text ("Living room proxy (AA:BB:CC:DD:EE:FF)").
export const macIn = (text) => {
  const m = /([0-9a-f]{2}(?::[0-9a-f]{2}){5})/i.exec(String(text ?? ""));
  return m ? normMac(m[1]) : null;
};
// A timestamp in ms from Home Assistant's seconds (or ms).
export const toMs = (v) => {
  const n = num(v);
  if (n === null) return null;
  return n > 1e12 ? n : n * 1000;
};

// ---------------------------------------------------------------------------
// The shared store: one set of subscriptions for the page, whatever the number of cards
// ---------------------------------------------------------------------------
export const store = {
  rev: 0,
  cards: new Set(),
  subs: 0,
  pending: false,
  unsubs: [],
  denied: false,
  failed: false,
  // address → { address, name, rssi, source, connectable, time, txPower, seen: Map(source → { rssi, time }) }
  ads: new Map(),
  // source → { source, name, adapter, connectable, type, online, since, first }
  scanners: new Map(),
  // source → { slots, free, allocated: [addresses] }
  alloc: new Map(),
  // source → { current, requested }
  mode: new Map(),
  // source → { title, entry_id, state }
  entries: new Map(),
  // source → { at (start of the newest minute), counts: [BUCKETS] }; "*" for every scanner together.
  rate: new Map(),
  bumpTimer: null,
};

// Redraws every card, at most once every 2 s (advertisements arrive many times a second).
export const bump = (now = false) => {
  const run = () => {
    store.bumpTimer = null;
    store.rev++;
    for (const c of store.cards) c._dataChanged();
  };
  if (now) {
    if (store.bumpTimer) clearTimeout(store.bumpTimer);
    run();
    return;
  }
  if (!store.bumpTimer) store.bumpTimer = setTimeout(run, 2000);
};

// One advertisement counted in its scanner's minute bucket (and in the total), by its own time: an advertisement
// older than the newest minute goes to its own minute, one older than the window is dropped.
export const countAd = (source, at) => {
  const minute = Math.floor(at / BUCKET_MS) * BUCKET_MS;
  for (const key of [source, "*"]) {
    let r = store.rate.get(key);
    if (!r) store.rate.set(key, (r = { at: minute, counts: new Array(BUCKETS).fill(0), since: at }));
    if (minute > r.at) {
      const shift = Math.min(BUCKETS, Math.round((minute - r.at) / BUCKET_MS));
      r.counts = r.counts.slice(shift).concat(new Array(shift).fill(0));
      r.at = minute;
    }
    const idx = BUCKETS - 1 - Math.round((r.at - minute) / BUCKET_MS);
    if (idx < 0) continue;
    r.counts[idx]++;
    if (at < r.since) r.since = at;
  }
};

// The buckets of a scanner as of `now` (the minutes without advertisements count 0).
export const rateOf = (source, now) => {
  const r = store.rate.get(source);
  if (!r) return { counts: new Array(BUCKETS).fill(0), perMin: null };
  const minute = Math.floor(now / BUCKET_MS) * BUCKET_MS;
  const shift = Math.max(0, Math.min(BUCKETS, Math.round((minute - r.at) / BUCKET_MS)));
  const counts = r.counts.slice(shift).concat(new Array(shift).fill(0));
  // Advertisements a minute: the last full minute once one has passed, else the current one scaled.
  const full = now - r.since >= BUCKET_MS;
  const perMin = full ? counts[BUCKETS - 2] : Math.round(counts[BUCKETS - 1] * (BUCKET_MS / Math.max(5000, now - r.since)));
  return { counts, perMin };
};

export const onAdvertisements = (msg, now = Date.now()) => {
  for (const ad of msg?.add || []) {
    if (!ad?.address) continue;
    const address = normMac(ad.address);
    const source = normMac(ad.source);
    const time = toMs(ad.time) ?? now;
    let d = store.ads.get(address);
    if (!d) store.ads.set(address, (d = { address, seen: new Map() }));
    d.name = ad.name && ad.name !== address && ad.name.replace(/[-:]/g, "") !== address.replace(/:/g, "") ? ad.name : d.name;
    d.rssi = num(ad.rssi);
    d.source = source;
    d.connectable = !!ad.connectable;
    d.time = time;
    d.txPower = num(ad.tx_power);
    if (d.rssi !== null) d.seen.set(source, { rssi: d.rssi, time });
    countAd(source, Math.min(now, time));
  }
  for (const r of msg?.remove || []) if (r?.address) store.ads.delete(normMac(r.address));
  bump();
};

export const onScannerDetails = (msg, now = Date.now()) => {
  for (const s of msg?.add || []) {
    if (!s?.source) continue;
    const source = normMac(s.source);
    const old = store.scanners.get(source);
    store.scanners.set(source, {
      source,
      name: s.name || old?.name || source,
      adapter: s.adapter ?? old?.adapter ?? null,
      connectable: s.connectable !== false,
      type: s.scanner_type ?? old?.type ?? null,
      online: true,
      since: null,
      first: old?.first ?? now,
    });
  }
  for (const s of msg?.remove || []) {
    const source = normMac(s?.source);
    const old = store.scanners.get(source);
    if (old) store.scanners.set(source, { ...old, online: false, since: now });
  }
  bump(true);
};

// The first answer is one allocation object (or a list), the next ones a list of one.
export const onAllocations = (msg) => {
  for (const a of Array.isArray(msg) ? msg : [msg]) {
    if (!a?.source) continue;
    store.alloc.set(normMac(a.source), { slots: num(a.slots) ?? 0, free: num(a.free) ?? 0, allocated: (a.allocated || []).map(normMac) });
  }
  bump(true);
};

export const onScannerState = (msg) => {
  for (const s of Array.isArray(msg) ? msg : [msg]) {
    if (!s?.source) continue;
    store.mode.set(normMac(s.source), { current: s.current_mode ?? null, requested: s.requested_mode ?? null });
  }
  bump(true);
};

// The Bluetooth config entries: one per adapter and per proxy, even when it is offline (its unique id, else the MAC
// address in its title, is the scanner's source).
export const onEntries = (list) => {
  store.entries.clear();
  for (const e of Array.isArray(list) ? list : []) {
    if (e?.domain && e.domain !== "bluetooth") continue;
    const source = (e?.unique_id && macIn(e.unique_id)) || macIn(e?.title);
    if (!source) continue;
    store.entries.set(source, { title: String(e.title || source), entry_id: e.entry_id, state: e.state, disabled: !!e.disabled_by });
  }
  bump(true);
};

export const isAdmin = (hass) => !!hass?.user?.is_admin;

// The subscriptions, opened by the first card on screen and closed with the last one.
export const subscribe = (hass) => {
  store.subs++;
  if (store.unsubs.length || store.pending) return;
  if (!isAdmin(hass)) {
    store.denied = true;
    return;
  }
  const conn = hass?.connection;
  if (typeof conn?.subscribeMessage !== "function") return;
  store.denied = false;
  store.pending = true;
  const sub = (type, fn) =>
    Promise.resolve()
      .then(() => conn.subscribeMessage((m) => fn(m), { type }))
      .then(
        (u) => u,
        () => null,
      );
  Promise.all([
    sub("bluetooth/subscribe_scanner_details", onScannerDetails),
    sub("bluetooth/subscribe_scanner_state", onScannerState),
    sub("bluetooth/subscribe_connection_allocations", onAllocations),
    sub("bluetooth/subscribe_advertisements", onAdvertisements),
  ]).then((list) => {
    store.pending = false;
    store.unsubs = list.filter(Boolean);
    store.failed = !store.unsubs.length;
    if (store.subs <= 0) unsubscribe(true);
    bump(true);
  });
  if (typeof hass.callWS === "function")
    Promise.resolve()
      .then(() => hass.callWS({ type: "config_entries/get", domain: "bluetooth" }))
      .then(onEntries, () => {});
};

export const unsubscribe = (force = false) => {
  if (!force) store.subs = Math.max(0, store.subs - 1);
  if (store.subs > 0 || !store.unsubs.length) return;
  const list = store.unsubs;
  store.unsubs = [];
  for (const u of list)
    Promise.resolve()
      .then(() => u())
      .catch(() => {});
};

// ---------------------------------------------------------------------------
// Registries: the devices of Home Assistant with a Bluetooth address, and their entities
// ---------------------------------------------------------------------------

// The entities of each device, memoized on the registry objects (Home Assistant replaces them on every change).
export let _byDevice = { entities: null, map: new Map() };
export const entitiesByDevice = (hass) => {
  if (_byDevice.entities === hass?.entities) return _byDevice.map;
  const map = new Map();
  for (const e of Object.values(hass?.entities || {})) {
    if (!e?.device_id) continue;
    if (!map.has(e.device_id)) map.set(e.device_id, []);
    map.get(e.device_id).push(e);
  }
  _byDevice = { entities: hass?.entities, map };
  return map;
};

// address → device, for the devices of the registry with a Bluetooth connection; `macs` maps any MAC connection
// (a proxy's own device) too. Kept per device registry object.
export const _registry = new WeakMap();
export const btRegistry = (hass) => {
  const reg = hass?.devices;
  const hit = reg && _registry.get(reg);
  if (hit) return hit;
  const bt = new Map();
  const macs = new Map();
  for (const d of Object.values(reg || {})) {
    if (!d || d.disabled_by) continue;
    for (const c of d.connections || []) {
      if (!Array.isArray(c)) continue;
      const mac = normMac(c[1]);
      if (c[0] === "bluetooth") {
        bt.set(mac, d);
        macs.set(mac, d);
      } else if (c[0] === "mac" && !macs.has(mac)) macs.set(mac, d);
    }
  }
  const value = { bt, macs };
  if (reg) _registry.set(reg, value);
  return value;
};

// Domains a device's main entity is taken from, the first first; then the sensors (a battery last).
export const MAIN_DOMAINS = ["lock", "light", "cover", "climate", "fan", "vacuum", "humidifier", "media_player", "switch", "binary_sensor", "sensor", "event", "button"];
export const mainEntity = (hass, deviceId) => {
  const states = hass?.states || {};
  let best = null;
  for (const e of entitiesByDevice(hass).get(deviceId) || []) {
    const st = states[e.entity_id];
    if (!st || e.entity_category || e.hidden) continue;
    const domain = e.entity_id.split(".")[0];
    const dc = st.attributes?.device_class;
    let rank = MAIN_DOMAINS.indexOf(domain);
    if (rank < 0) rank = MAIN_DOMAINS.length;
    if (domain === "sensor" && ["battery", "signal_strength", "voltage"].includes(dc)) rank += 10;
    if (!best || rank < best.rank) best = { rank, id: e.entity_id };
  }
  return best?.id ?? null;
};

// The icon of a device, from its main entity, as an mdi path of ICONS (or an mdi name, for an icon of its own).
export const BINARY_ICONS = { door: "door", garage_door: "door", window: "window", opening: "door", motion: "motion", occupancy: "motion", presence: "motion", moisture: "moisture", smoke: "smoke", battery: "battery" };
export const SENSOR_ICONS = { temperature: "temperature", humidity: "humidity", moisture: "moisture", power: "power", energy: "power", battery: "battery" };
export const DOMAIN_ICONS = { light: "light", lock: "lock", climate: "thermostat", fan: "fan", vacuum: "vacuum", humidifier: "humidity", media_player: "speaker", button: "button", event: "button", cover: "blinds" };
export const iconOf = (hass, entityId) => {
  const st = entityId && hass?.states?.[entityId];
  if (!st) return { path: ICONS.bluetooth };
  const custom = hass.entities?.[entityId]?.icon || st.attributes?.icon;
  if (custom) return { mdi: custom };
  const domain = entityId.split(".")[0];
  const dc = st.attributes?.device_class;
  let key = DOMAIN_ICONS[domain];
  if (domain === "switch") key = dc === "outlet" ? "outlet" : "plug";
  if (domain === "binary_sensor") key = BINARY_ICONS[dc] || "bluetooth";
  if (domain === "sensor") key = SENSOR_ICONS[dc] || "bluetooth";
  return { path: ICONS[key] || ICONS.bluetooth };
};

// ---------------------------------------------------------------------------
// What the cards show
// ---------------------------------------------------------------------------

// The kind of a scanner: a local adapter, or a proxy named after its maker (ESPHome, Shelly…) when its device is known.
export const scannerKind = (scanner, device) => {
  const t = String(scanner?.type || "").toLowerCase();
  const local = t === "usb" || t === "uart" || /^hci\d+$/i.test(String(scanner?.adapter || "")) || (!t && !device);
  if (local && t !== "remote") return "local";
  const maker = `${device?.manufacturer || ""} ${device?.model || ""} ${scanner?.name || ""}`.toLowerCase();
  if (/shelly/.test(maker)) return "shelly";
  if (/esphome|espressif|esp32/.test(maker)) return "esphome";
  return "proxy";
};

// Every scanner: those that report details, and the Bluetooth config entries of the ones that do not (offline).
// `level`: alert when offline, warn when every connection slot is taken, else ok.
export const scannersOf = (hass, config = {}, now = Date.now()) => {
  const { macs } = btRegistry(hass);
  const sources = new Set([...store.scanners.keys(), ...[...store.entries.entries()].filter(([, e]) => !e.disabled).map(([s]) => s)]);
  const out = [];
  for (const source of sources) {
    const s = store.scanners.get(source);
    const entry = store.entries.get(source);
    const device = macs.get(source) || null;
    const online = !!s?.online;
    const alloc = store.alloc.get(source);
    const total = alloc ? alloc.slots : 0;
    const used = alloc ? Math.max(0, alloc.slots - alloc.free) : 0;
    const rawName = s?.name && s.name !== source ? s.name : entry?.title || device?.name_by_user || device?.name || source;
    const name = (device?.name_by_user || String(rawName).replace(/\s*\((?:[0-9a-f]{2}:){5}[0-9a-f]{2}\)\s*$/i, "")).trim() || source;
    const mode = store.mode.get(source)?.current || null;
    const r = rateOf(source, now);
    out.push({
      source,
      name,
      device,
      entryId: entry?.entry_id ?? null,
      adapter: s?.adapter ?? null,
      kind: scannerKind(s || { name }, device),
      connectable: s ? s.connectable : true,
      online,
      since: online ? null : (s?.since ?? null),
      mode: mode === "active" || mode === "passive" ? mode : null,
      slots: { used, total },
      full: online && total > 0 && used >= total,
      rate: r.counts,
      perMin: online ? r.perMin : null,
      level: !online ? "alert" : total > 0 && used >= total ? "warn" : "ok",
    });
  }
  const exclude = new Set((Array.isArray(config.exclude_scanners) ? config.exclude_scanners : []).map((x) => normMac(x)));
  return out.filter((s) => !exclude.has(s.source) && !exclude.has(String(s.name).toUpperCase()));
};

// Every device the card lists: the devices of the registry with a Bluetooth address (heard or not), and, with
// `show_unregistered`, every other address heard. `level`: alert when a registered device has not been heard for
// STALE_MS, warn when its signal is weaker than `weak_rssi`, else ok.
export const devicesOf = (hass, config = {}, scanners = [], now = Date.now()) => {
  const { bt } = btRegistry(hass);
  const weak = num(config.weak_rssi) ?? -85;
  const byScanner = new Map(scanners.map((s) => [s.source, s]));
  const connected = new Map();
  for (const [source, a] of store.alloc) for (const addr of a.allocated) connected.set(addr, source);
  const exclude = new Set((Array.isArray(config.exclude) ? config.exclude : []).map((x) => String(x).toUpperCase()));
  const addrs = new Set(bt.keys());
  if (config.show_unregistered === true) for (const a of store.ads.keys()) addrs.add(a);
  const out = [];
  for (const address of addrs) {
    const device = bt.get(address) || null;
    const ad = store.ads.get(address) || null;
    const name = device?.name_by_user || device?.name || ad?.name || address;
    if (exclude.has(address) || exclude.has(String(name).toUpperCase()) || (device && exclude.has(String(device.id).toUpperCase()))) continue;
    const main = device ? mainEntity(hass, device.id) : null;
    const time = ad?.time ?? null;
    const stale = !ad || time === null || now - time > STALE_MS;
    const via = connected.get(address) || null;
    const heard = ad
      ? [...ad.seen.entries()]
          .filter(([, v]) => now - v.time <= HEARD_MS || v === ad.seen.get(ad.source))
          .map(([source, v]) => ({ source, rssi: v.rssi, time: v.time, name: byScanner.get(source)?.name || source, online: byScanner.get(source)?.online ?? true }))
          .sort((a, b) => b.rssi - a.rssi)
      : [];
    // Fallback: heard lately by a scanner now offline, and now by another one.
    const fallback = !stale && heard.some((h) => !h.online) && byScanner.get(ad.source)?.online !== false;
    const rssi = stale ? null : ad.rssi;
    out.push({
      id: address,
      address,
      device,
      name,
      model: device ? [device.manufacturer, device.model].filter(Boolean).join(" ") : "",
      main,
      icon: iconOf(hass, main),
      source: stale ? null : ad.source,
      sourceName: stale ? null : byScanner.get(ad.source)?.name || ad.source,
      rssi,
      connectable: !!ad?.connectable,
      connected: !!via,
      via,
      lastSeen: time,
      heard,
      fallback,
      registered: !!device,
      stale,
      weak: !stale && rssi !== null && rssi < weak,
      level: stale ? (device ? "alert" : "na") : rssi !== null && rssi < weak ? "warn" : "ok",
    });
  }
  return out;
};

// Network-wide counts.
export const summaryOf = (scanners, devices, now = Date.now()) => {
  const up = scanners.filter((s) => s.online);
  const offline = scanners.length - up.length;
  const slotsTotal = up.reduce((n, s) => n + s.slots.total, 0);
  const slotsUsed = up.reduce((n, s) => n + s.slots.used, 0);
  const missing = devices.filter((d) => d.registered && d.stale).length;
  const weak = devices.filter((d) => d.weak).length;
  const connected = devices.filter((d) => d.connected).length;
  const full = up.filter((s) => s.full).length;
  const total = rateOf("*", now);
  return {
    scanners: scanners.length,
    up: up.length,
    offline,
    local: scanners.filter((s) => s.kind === "local").length,
    proxies: scanners.filter((s) => s.kind !== "local").length,
    devices: devices.length,
    heard: devices.filter((d) => !d.stale).length,
    all: store.ads.size,
    missing,
    weak,
    connected,
    full,
    slotsTotal,
    slotsUsed,
    perMin: up.length ? total.perMin : null,
    issues: offline + missing,
  };
};
