// ---------------------------------------------------------------------------
// Bluetooth data: the scanners, their connection slots and activity, and the devices they hear
// ---------------------------------------------------------------------------
import { ICONS } from "./core.js";
import { num } from "./helpers.js";

// Home Assistant passes on an advertisement only when its content changes: a device that keeps sending the same
// data (a battery sensor whose reading holds) is still heard, but no new advertisement reaches the card. A device is
// therefore "not heard" only once Home Assistant says it disappeared (its own delay, learnt from the device's
// advertising interval, 15 minutes at most for a device that only advertises), and the advertisements are subscribed
// to again every REFRESH_MS: the first answer of a subscription is Home Assistant's whole history, with the time each
// device was last heard and the scanner that hears it best (so a scanner taking over a device sending the same data
// shows up under Heard by).
// Home Assistant's Bluetooth stack forgetting an address is not the device being unavailable: a sleepy battery device
// (Shelly BLU, BTHome) advertises only on an event or every few minutes, so the stack drops it between two
// advertisements (proxies keep an address 195 s, and the interval it learns is the gap within a burst), while its
// integration keeps its entities available with their last values — BTHome never marks a sleepy device's entities
// unavailable. A registered device the stack no longer hears is therefore quiet (fine, off the range, with the time
// it was last heard) while its radio entities are not all unavailable AND it was last heard within `sleepy_timeout`
// hours; past that, or with all of them unavailable (or none), it is "not heard".
// With `offline_grace_hours`, a registered device not heard for less than that is in `grace`: amber, not an issue.
export const REFRESH_MS = 60 * 1000;
// The default delay (hours) a quiet device may go unheard before it is "not heard".
export const SLEEPY_TIMEOUT_H = 24;
// A scanner that heard a device within this delay is listed under "Heard by".
export const HEARD_MS = 5 * 60 * 1000;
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
  // address → { address, name, rssi, source, connectable, time, txPower, gone, seen: Map(source → { rssi, time }) }
  ads: new Map(),
  // source → { source, name, adapter, connectable, type, online, since, first }
  scanners: new Map(),
  // source → { slots, free, allocated: [addresses] }
  alloc: new Map(),
  // source → { current, requested }
  mode: new Map(),
  // source → { title, entry_id, state }
  entries: new Map(),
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

// `snapshot`: the first answer of a subscription, every address Home Assistant knows — the ones left out are gone.
export const onAdvertisements = (msg, now = Date.now(), snapshot = false) => {
  if (snapshot) {
    const known = new Set((msg?.add || []).filter((ad) => ad?.address).map((ad) => normMac(ad.address)));
    for (const [address, d] of store.ads) if (!known.has(address)) d.gone = true;
  }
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
    d.gone = false;
    if (d.rssi !== null) d.seen.set(source, { rssi: d.rssi, time });
  }
  // Gone (Home Assistant no longer hears it): kept, with the time it was last heard.
  for (const r of msg?.remove || []) {
    const d = r?.address ? store.ads.get(normMac(r.address)) : null;
    if (d) d.gone = true;
  }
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
    subscribeAdvertisements(conn),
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

// The advertisements, subscribed to again every REFRESH_MS (the new subscription first, then the old one closed).
export const subscribeAdvertisements = (conn) => {
  let current = null;
  let closed = false;
  const open = () =>
    Promise.resolve()
      .then(() => {
        let first = true;
        return conn.subscribeMessage(
          (m) => {
            onAdvertisements(m, Date.now(), first);
            first = false;
          },
          { type: "bluetooth/subscribe_advertisements" },
        );
      })
      .then((u) => {
        if (closed) {
          Promise.resolve()
            .then(() => u())
            .catch(() => {});
          return null;
        }
        const old = current;
        current = u;
        if (old)
          Promise.resolve()
            .then(() => old())
            .catch(() => {});
        return u;
      });
  return open().then(
    (u) => {
      if (!u) return null;
      const timer = setInterval(() => open().catch(() => {}), REFRESH_MS);
      timer?.unref?.();
      return () => {
        closed = true;
        clearInterval(timer);
        const u2 = current;
        current = null;
        return u2?.();
      };
    },
    () => null,
  );
};

export const unsubscribe = (force = false) => {
  if (!force) store.subs = Math.max(0, store.subs - 1);
  if (store.subs > 0 || !store.unsubs.length) return;
  const list = store.unsubs;
  store.unsubs = [];
  // The scanners, their slots and modes come back whole with the next subscription: kept, a scanner that went
  // offline meanwhile would stay online. The advertisements stay (a device not heard keeps the time it was last heard).
  store.scanners.clear();
  store.alloc.clear();
  store.mode.clear();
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

// Entities that say nothing of whether the device is heard: events, buttons and updates stay available whatever the
// radio does (a BTHome event entity never goes unavailable).
export const NON_RADIO_DOMAINS = ["event", "button", "update", "scene", "script", "automation", "image", "notify", "tts"];
// The entities of a device that reflect its radio: those of the domains above left out, and only those of its own
// integration — the platform named in its identifiers (bthome, shelly, xiaomi_ble…), else the platform most of its
// entities come from — so that an entity another integration attaches to it (Battery Notes, a template) does not
// keep it available.
export const radioEntities = (hass, device) => {
  const list = (entitiesByDevice(hass).get(device?.id) || []).filter((e) => !NON_RADIO_DOMAINS.includes(String(e.entity_id).split(".")[0]));
  const platformOf = (e) => hass?.entities?.[e.entity_id]?.platform ?? e.platform ?? null;
  const own = new Set((device?.identifiers || []).map((i) => (Array.isArray(i) ? i[0] : null)).filter(Boolean));
  const mine = list.filter((e) => own.has(platformOf(e)));
  if (mine.length) return mine;
  const count = new Map();
  for (const e of list) count.set(platformOf(e), (count.get(platformOf(e)) || 0) + 1);
  const top = [...count.entries()].sort((x, y) => y[1] - x[1])[0]?.[0];
  return list.filter((e) => platformOf(e) === top);
};

// Whether Home Assistant keeps a device available, from its radio entities: true when one of them is not
// "unavailable", false when all are, null when it has none with a state. `last`: the latest time one of them was
// updated (the frontend's states carry last_changed and last_updated only, not last_reported).
// `lostAt`: the latest time one of them turned unavailable.
export const deviceAvailability = (hass, device) => {
  const states = hass?.states || {};
  let available = null;
  let last = null;
  let lostAt = null;
  for (const e of radioEntities(hass, device)) {
    const st = states[e.entity_id];
    if (!st) continue;
    if (st.state === "unavailable") {
      available ??= false;
      const at = Date.parse(st.last_changed || "");
      if (Number.isFinite(at) && (lostAt === null || at > lostAt)) lostAt = at;
      continue;
    }
    available = true;
    const t = Date.parse(st.last_updated || "");
    if (Number.isFinite(t) && (last === null || t > last)) last = t;
  }
  return { available, last, lostAt };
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
  // Local: a USB or UART adapter, or an `hciN` adapter when the type is not given; any other scanner is a proxy.
  const local = t === "usb" || t === "uart" || (!t && /^hci\d+$/i.test(String(scanner?.adapter || "")));
  if (local) return "local";
  const maker = `${device?.manufacturer || ""} ${device?.model || ""} ${scanner?.name || ""}`.toLowerCase();
  if (/shelly/.test(maker)) return "shelly";
  if (/esphome|espressif|esp32/.test(maker)) return "esphome";
  return "proxy";
};

// Every scanner: those that report details, and the Bluetooth config entries of the ones that do not (offline).
// `level`: alert when offline, warn when every connection slot is taken, else ok.
export const scannersOf = (hass, config = {}) => {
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
    out.push({
      source,
      name,
      device,
      entryId: entry?.entry_id ?? null,
      adapter: s?.adapter ?? null,
      kind: scannerKind(s || { name, adapter: /^hci\d+$/i.test(name) ? name : null }, device),
      connectable: s ? s.connectable : true,
      online,
      since: online ? null : (s?.since ?? null),
      mode: mode === "active" || mode === "passive" ? mode : null,
      slots: { used, total },
      full: online && total > 0 && used >= total,
      level: !online ? "alert" : total > 0 && used >= total ? "warn" : "ok",
    });
  }
  const exclude = new Set((Array.isArray(config.exclude_scanners) ? config.exclude_scanners : []).map((x) => normMac(x)));
  return out.filter((s) => !exclude.has(s.source) && !exclude.has(String(s.name).toUpperCase()));
};

// A scanner's own device: Home Assistant's Bluetooth integration registers each local adapter (a USB dongle, a
// built-in radio) as a device with its address as a Bluetooth connection, and ESPHome (and Shelly) add a proxy's
// Bluetooth address to its device's connections — so the scanner would be listed again among the devices it hears,
// never advertising, hence "not heard" (#12). Left out only when the registry entry is the scanner itself: holding
// the address a scanner hears with (its own radio address, a scanner or a Bluetooth config entry), or created by a
// Bluetooth config entry (an adapter whose address changed). Not by a `["bluetooth", address]` identifier: every
// passive device of a Bluetooth integration (BTHome and Shelly BLU, Govee, Xiaomi, Inkbird…) carries one, as Home
// Assistant's passive update processor names them after the Bluetooth domain (#14, #15); the adapter has none.
export const isScannerDevice = (address, device) => {
  if (!device) return false;
  if (store.scanners.has(address) || store.entries.has(address)) return true;
  const own = device.config_entries || [];
  if (!own.length) return false;
  for (const e of store.entries.values()) if (e.entry_id && own.includes(e.entry_id)) return true;
  return false;
};

// Every device the card lists: the devices of the registry with a Bluetooth address (heard or not), and, with
// `show_unregistered`, every other address heard. `level`: alert when a registered device is not heard (never
// heard since the card opened, or gone for Home Assistant) and is not quiet (see above), warn when its signal is
// weaker than `weak_rssi`, else ok.
export const devicesOf = (hass, config = {}, scanners = [], now = Date.now()) => {
  const { bt } = btRegistry(hass);
  const weak = num(config.weak_rssi) ?? -85;
  const sleepyMs = (num(config.sleepy_timeout) ?? SLEEPY_TIMEOUT_H) * 3600 * 1000;
  const graceMs = (num(config.offline_grace_hours) ?? 0) * 3600 * 1000;
  const byScanner = new Map(scanners.map((s) => [s.source, s]));
  const connected = new Map();
  for (const [source, a] of store.alloc) for (const addr of a.allocated) connected.set(addr, source);
  const exclude = new Set((Array.isArray(config.exclude) ? config.exclude : []).map((x) => String(x).toUpperCase()));
  const addrs = new Set(bt.keys());
  if (config.show_unregistered === true) for (const a of store.ads.keys()) addrs.add(a);
  const out = [];
  for (const address of addrs) {
    const device = bt.get(address) || null;
    if (isScannerDevice(address, device)) continue;
    const ad = store.ads.get(address) || null;
    // An address outside the registry that Home Assistant no longer hears (a phone's rotating address…): forgotten.
    if (!device && ad?.gone) {
      store.ads.delete(address);
      continue;
    }
    const name = device?.name_by_user || device?.name || ad?.name || address;
    if (exclude.has(address) || exclude.has(String(name).toUpperCase()) || (device && exclude.has(String(device.id).toUpperCase()))) continue;
    const main = device ? mainEntity(hass, device.id) : null;
    const lost = !ad || !!ad.gone;
    // Not heard by Home Assistant's Bluetooth stack lately, but available for its integration and heard within
    // `sleepy_timeout` (a sleepy device): quiet. The last time heard: the last advertisement (one after the stack
    // forgot the address comes back as a new one), else the last update of its radio entities.
    const avail = lost && device ? deviceAvailability(hass, device) : null;
    const last = Math.max(ad?.time ?? 0, avail?.last ?? 0) || null;
    const quiet = !!avail?.available && last !== null && now - last <= sleepyMs;
    const stale = lost && !quiet;
    // Home Assistant's history leaves out an address it forgot: without a last time heard, when its entities turned
    // unavailable tells.
    const lostAt = last ?? avail?.lostAt ?? null;
    const grace = stale && !!device && lostAt !== null && now - lostAt < graceMs;
    const time = lost && device ? last : (ad?.time ?? null);
    const via = connected.get(address) || null;
    const heard = !lost
      ? [...ad.seen.entries()]
          .filter(([, v]) => now - v.time <= HEARD_MS || v === ad.seen.get(ad.source))
          .map(([source, v]) => ({ source, rssi: v.rssi, time: v.time, name: byScanner.get(source)?.name || source, online: byScanner.get(source)?.online ?? true }))
          .sort((a, b) => b.rssi - a.rssi)
      : [];
    // Fallback: heard lately by a scanner now offline, and now by another one.
    const fallback = !lost && heard.some((h) => !h.online) && byScanner.get(ad.source)?.online !== false;
    const rssi = lost ? null : ad.rssi;
    out.push({
      id: address,
      address,
      device,
      name,
      model: device ? [device.manufacturer, device.model].filter(Boolean).join(" ") : "",
      main,
      icon: iconOf(hass, main),
      source: lost ? null : ad.source,
      sourceName: lost ? null : byScanner.get(ad.source)?.name || ad.source,
      rssi,
      connectable: !!ad?.connectable,
      connected: !!via,
      via,
      lastSeen: time,
      heard,
      fallback,
      registered: !!device,
      stale,
      quiet,
      grace,
      weak: !lost && rssi !== null && rssi < weak,
      level: grace ? "warn" : stale ? (device ? "alert" : "na") : rssi !== null && rssi < weak ? "warn" : "ok",
    });
  }
  return out;
};

// Network-wide counts.
export const summaryOf = (scanners, devices) => {
  const up = scanners.filter((s) => s.online);
  const offline = scanners.length - up.length;
  const slotsTotal = up.reduce((n, s) => n + s.slots.total, 0);
  const slotsUsed = up.reduce((n, s) => n + s.slots.used, 0);
  const missing = devices.filter((d) => d.registered && d.stale && !d.grace).length;
  const recent = devices.filter((d) => d.grace).length;
  const weak = devices.filter((d) => d.weak).length;
  const connected = devices.filter((d) => d.connected).length;
  const full = up.filter((s) => s.full).length;
  return {
    scanners: scanners.length,
    up: up.length,
    offline,
    local: scanners.filter((s) => s.kind === "local").length,
    proxies: scanners.filter((s) => s.kind !== "local").length,
    devices: devices.length,
    heard: devices.filter((d) => !d.stale).length,
    all: [...store.ads.values()].filter((d) => !d.gone).length,
    missing,
    recent,
    weak,
    connected,
    full,
    slotsTotal,
    slotsUsed,
    issues: offline + missing,
  };
};
