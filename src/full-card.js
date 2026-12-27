// ---------------------------------------------------------------------------
// The full card: the banner, then two tabs — Overview (counters, scanners, devices) and Range (the devices around a
// scanner, by signal, and the detail of one device)
// ---------------------------------------------------------------------------
import { ICONS } from "./core.js";
import { btLogo, esc, fmtLang, navigate, num, plural, svgIcon, t } from "./helpers.js";
import { devicesOf, scannersOf, store, subscribe, summaryOf, unsubscribe } from "./bt-data.js";
import { morph, sceneSvg } from "./shadow-dom-patching.js";
import { BANNER_STYLE, COMMON_STYLE, FULL_STYLE, textWidth } from "./styles.js";

export const FILTERS = ["all", "scanners", "devices", "attention"];
export const KIND_ICONS = { local: "usb", esphome: "chip", shelly: "chip", proxy: "chip" };
// A signal in 1 to 4 bars: −60, −70 and −82 dBm.
export const quality = (rssi) => (rssi === null || rssi === undefined ? 0 : rssi > -60 ? 4 : rssi > -70 ? 3 : rssi > -82 ? 2 : 1);
// The distance from the radar's centre (radius 140): 30 at −45 dBm, 2.1 more each dBm below, 132 at most.
export const radarRadius = (rssi) => Math.min(132, Math.max(30, Math.round(30 + (-45 - rssi) * 2.1)));
// A stable angle for an address, so that a device keeps its place on the radar from one render to the next.
export const angleOf = (address) => {
  let h = 0;
  for (const c of String(address)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return ((h % 3600) / 3600) * Math.PI * 2;
};

export class BluetoothCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._html = "";
    this._tab = null;
    this._sel = null;
    this._dev = null;
    this._filter = "all";
    this._showAll = false;
    this.shadowRoot.addEventListener("click", (ev) => this._click(ev));
    this.shadowRoot.addEventListener("keydown", (ev) => {
      if ((ev.key === "Enter" || ev.key === " ") && ev.target.getAttribute?.("role") === "button") {
        ev.preventDefault();
        ev.target.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }));
      }
    });
  }

  static getConfigElement() {
    return document.createElement("bluetooth-card-editor");
  }

  static getStubConfig() {
    return {};
  }

  getCardSize() {
    return 6 + Math.ceil((this._scanners?.length ?? 4) / this._cols()) * 2;
  }

  // 8 columns: 208 px on a phone.
  getGridOptions() {
    return { columns: 12, min_columns: 8 };
  }

  setConfig(config) {
    if (!config) throw new Error("Invalid configuration");
    this._config = { ...config };
    this.toggleAttribute?.("hide-title", config.show_title === false);
    this.toggleAttribute?.("hide-subtitle", config.show_subtitle === false);
    this._html = "";
    this._update();
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._config) return;
    if (this.isConnected && !this._subscribed) this._subscribe();
    const sig = this._signature();
    if (this._sig && sig.length === this._sig.length && sig.every((v, i) => v === this._sig[i])) return;
    this._update(sig);
  }

  get hass() {
    return this._hass;
  }

  _subscribe() {
    if (!this._hass || this._subscribed) return;
    this._subscribed = true;
    subscribe(this._hass);
  }

  connectedCallback() {
    store.cards.add(this);
    this._subscribe();
    // Durations and the activity curves follow the clock: checked every minute.
    clearInterval(this._timer);
    this._timer = setInterval(() => this._hass && this._config && (this.hass = this._hass), 60000);
    if (!this._fitObserver && typeof ResizeObserver === "function") this._fitObserver = new ResizeObserver(() => this._fitPill());
    this._fitObserver?.observe(this);
    document.fonts?.ready?.then(() => this._fitPill());
    this._update();
  }

  disconnectedCallback() {
    store.cards.delete(this);
    this._fitObserver?.disconnect();
    clearInterval(this._timer);
    if (this._subscribed) {
      this._subscribed = false;
      unsubscribe();
    }
    // Left (another view, a conditional card hidden): back to its first view, nothing else done.
    this._tab = null;
    this._dev = null;
    this._showAll = false;
  }

  // New websocket data: drawn again.
  _dataChanged() {
    if (this._hass && this._config) this._update();
  }

  _t(key, vars) {
    return t(this._hass, this._config, key, vars);
  }

  _p(key, n) {
    return plural(this._hass, this._config, key, this._num(n));
  }

  _loc() {
    return fmtLang(this._hass, this._config);
  }

  _num(n) {
    try {
      return new Intl.NumberFormat(this._loc()).format(n);
    } catch (_e) {
      return String(n);
    }
  }

  _now() {
    return Date.now();
  }

  _cols() {
    return Math.max(1, Math.min(4, Math.round(num(this._config?.columns) ?? 2)));
  }

  // What the render depends on: language, dark mode, the registries, the websocket data and the minute.
  _signature() {
    const h = this._hass;
    return [h.language, h.locale, h.themes?.darkMode, h.devices, h.entities, h.user?.is_admin, store.rev, Math.floor(this._now() / 60000)];
  }

  _update(sig) {
    if (!this._hass || !this._config) return;
    this._sig = sig ?? this._signature();
    this._collect();
    const html = this._render();
    if (html !== this._html) {
      this._html = html;
      morph(this.shadowRoot, html);
    }
    this._fitPill();
  }

  _collect() {
    const h = this._hass;
    const c = this._config;
    const now = this._now();
    const byName = (a, b) => a.name.localeCompare(b.name, this._loc(), { sensitivity: "base" });
    const scanners = scannersOf(h, c);
    const kindRank = (s) => (s.kind === "local" ? 0 : 1);
    scanners.sort((a, b) => kindRank(a) - kindRank(b) || byName(a, b));
    const devices = devicesOf(h, c, scanners, now);
    const rank = { alert: 0, warn: 1, ok: 2, na: 3 };
    const sig = (d) => (d.rssi === null ? -999 : d.rssi);
    const sorts = {
      name: byName,
      signal: (a, b) => sig(b) - sig(a) || byName(a, b),
      status: (a, b) => rank[a.level] - rank[b.level] || Number(b.connected) - Number(a.connected) || sig(b) - sig(a) || byName(a, b),
    };
    devices.sort(sorts[c.sort] || sorts.status);
    this._scanners = scanners;
    this._devices = devices;
    this._summary = summaryOf(scanners, devices);
  }

  _night() {
    const mode = this._config.illustration_theme;
    if (mode === "night") return true;
    if (mode === "day") return false;
    return !!this._hass?.themes?.darkMode;
  }

  // "12 min", "3 h", "2 d".
  _duration(ms) {
    const m = Math.max(1, Math.round(ms / 60000));
    if (m < 60) return this._t("dur_min", { n: this._num(m) });
    const h = Math.round(m / 60);
    if (h < 48) return this._t("dur_h", { n: this._num(h) });
    return this._t("dur_d", { n: this._num(Math.round(h / 24)) });
  }

  // "8 s", "4 min", "2 h": how long ago a device was last heard.
  _ago(ms) {
    const s = Math.max(0, Math.round((this._now() - ms) / 1000));
    if (s < 60) return this._t("dur_s", { n: this._num(s) });
    return this._duration(s * 1000);
  }

  _dbm(v) {
    return `${this._num(v).replace(/^-/, "−")} dBm`;
  }

  _iconHtml(icon) {
    return icon.mdi ? `<ha-icon icon="${esc(icon.mdi)}"></ha-icon>` : svgIcon(icon.path);
  }

  _chip(cls, text) {
    return `<span class="chip ${cls}"><span class="dot"></span><span class="txt">${esc(text)}</span></span>`;
  }

  _bars(rssi) {
    return `<span class="bars q${quality(rssi)}" aria-hidden="true"><i></i><i></i><i></i><i></i></span>`;
  }

  _statsText() {
    const s = this._summary;
    const parts = [];
    if (s.local) parts.push(this._p("adapters", s.local));
    if (s.proxies) parts.push(this._p("proxies", s.proxies));
    parts.push(this._p("devices", s.devices));
    return parts;
  }

  // The network's status, the colour of the Bluetooth badge: a scanner offline or a device not heard, then every
  // connection slot of a scanner taken.
  _level() {
    const s = this._summary;
    if (store.denied || !s.scanners) return "na";
    return s.issues ? "alert" : s.full ? "warn" : "ok";
  }

  _pillText() {
    const s = this._summary;
    if (store.denied) return this._t("admin_only");
    if (!s.scanners) return this._t("no_scanners");
    if (s.issues) return this._p("issues", s.issues);
    if (s.full) return this._t("slots_full");
    return this._t("healthy");
  }

  _pill() {
    const text = this._pillText();
    return `<span class="chip bst s-${this._level()}" role="img" title="${esc(text)}" aria-label="${esc(text)}"><span class="dot"></span><span class="txt">${esc(text)}</span></span>`;
  }

  // A pill on a line of its own leaves it for a moment to be measured: the card keeps the height it had before the
  // drawing meanwhile, or a page scrolled to its end would move up.
  _fitPill() {
    const { style } = this;
    if (style) style.minHeight = `${this._fitHeight || 0}px`;
    this._measurePill();
    if (!style) return;
    style.minHeight = "";
    this._fitHeight = this.offsetHeight;
  }

  // The banner's status pill, measured after each render and on a new width: beside the title when both fit whole,
  // else on its own line under the subtitle (the subtitle kept to one line), else its dot alone.
  _measurePill() {
    for (const tl of this.shadowRoot?.querySelectorAll?.(".head .titles, .header .titles, .mhead") || []) {
      const row = tl.matches(".mhead") ? tl : tl.querySelector(".trow");
      const chips = row ? [...row.querySelectorAll(":scope > .bst")] : [];
      if (!chips[0]?.getBoundingClientRect) continue;
      tl.classList.remove("below", "dot-only");
      const name = row.querySelector(".name, .title");
      const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
      const outer = (c) => c.getBoundingClientRect().width + (parseFloat(getComputedStyle(c).marginLeft) || 0) + (parseFloat(getComputedStyle(c).marginRight) || 0);
      const others = [...row.children].filter((c) => c !== name && !chips.includes(c) && c.getClientRects().length);
      const room = row.getBoundingClientRect().width - others.reduce((w, c) => w + outer(c) + gap, 0);
      const title = name && getComputedStyle(name).display !== "none" ? textWidth(name) + gap : 0;
      const pills = () => chips.reduce((w, c) => w + c.getBoundingClientRect().width, gap * (chips.length - 1));
      if (title + pills() <= room) continue;
      tl.classList.add("below");
      const banner = tl.closest(".banner") || tl;
      const ground = banner.querySelector(".strip");
      const floor = ground ? ground.getBoundingClientRect().top : banner.getBoundingClientRect().bottom;
      const box = tl.getBoundingClientRect();
      const whole = chips.every((c) => {
        const tx = c.querySelector(".txt");
        return !tx || tx.scrollWidth <= tx.clientWidth + 0.5;
      });
      if (whole && box.bottom <= floor + 0.5 && box.top >= banner.getBoundingClientRect().top - 0.5) continue;
      tl.classList.add("dot-only");
      if (title + pills() <= room) tl.classList.remove("below");
    }
  }

  _badgeHtml() {
    return `<div class="badge s-${this._level()}">${btLogo()}</div>`;
  }

  _sceneState() {
    const s = this._summary;
    return { lost: s.issues > 0, weak: s.weak > 0, connected: s.connected > 0 };
  }

  _bannerOpen() {
    return `<div class="banner${this._night() ? " night" : ""}">
      ${sceneSvg(this._sceneState())}
      <div class="strip"></div>`;
  }

  _titleBlock() {
    const stats = this._statsText();
    return `${this._badgeHtml()}
      <div class="titles">
        <div class="trow"><div class="name">${esc(this._config.title || this._t("title"))}</div>${this._pill()}</div>
        <div class="stats" title="${esc(stats.join(" · "))}">${stats.map((s) => `<span>${esc(s)}</span>`).join("")}</div>
      </div>`;
  }

  _header() {
    if (this._config.illustration === false) return `<div class="header">${this._titleBlock()}${this._zoomButton("plain")}</div>`;
    return `${this._bannerOpen()}
      <div class="head">${this._titleBlock()}</div>${this._zoomButton(this._night() ? "on-night" : "")}
    </div>`;
  }

  _curTab() {
    if (this._config.show_range === false) return "devices";
    return this._tab || (this._config.default_tab === "range" ? "range" : "devices");
  }

  _tabs() {
    if (this._config.show_range === false) return "";
    const cur = this._curTab();
    return `<div class="tabs" role="tablist">${["devices", "range"]
      .map((k) => `<button class="tab" role="tab" data-act="tab" data-v="${k}" aria-controls="bt-panel" aria-selected="${cur === k}">${esc(this._t(`tab_${k}`))}</button>`)
      .join("")}</div>`;
  }

  // Status chips under the tabs, as on the Zigbee and Matter cards: scanners online, then the issues.
  _statusRow() {
    const s = this._summary;
    if (!s.scanners) return "";
    const chips = [this._chip("ok", this._t("scanners_online", { n: this._num(s.up), total: this._num(s.scanners) }))];
    if (s.offline) chips.push(this._chip("alert", this._p("scanners_offline", s.offline)));
    if (s.missing) chips.push(this._chip("alert", this._p("not_heard_n", s.missing)));
    if (s.recent) chips.push(this._chip("warn", this._t("recently_offline", { n: this._num(s.recent) })));
    if (s.full) chips.push(this._chip("warn", this._t("slots_full")));
    return `<div class="status">${chips.join("")}</div>`;
  }

  _scannerState(s) {
    if (!s.online) return [this._t("unavailable"), s.since ? this._duration(this._now() - s.since) : ""].filter(Boolean).join(" · ");
    if (s.slots.total) return this._t("slots_state", { n: this._num(s.slots.used), total: this._num(s.slots.total) });
    return this._t(`kind_${s.kind}`);
  }

  // A device's state line, short as on the Zigbee card: what is wrong, else its signal (and the connection).
  _deviceState(d) {
    if (d.stale) return d.lastSeen ? this._t("not_heard_for", { d: this._duration(this._now() - d.lastSeen) }) : this._t("not_heard");
    if (d.quiet) return d.lastSeen ? this._t("last_seen", { d: this._ago(d.lastSeen) }) : this._t("healthy");
    const sig = d.rssi !== null ? this._dbm(d.rssi) : "";
    if (d.weak) return [this._t("weak_signal"), sig].filter(Boolean).join(" · ");
    return [d.connected ? this._t("connected_c") : "", sig].filter(Boolean).join(" · ");
  }

  // One 56 px tile, the look of the Matter / Zigbee / Z-Wave cards: icon with its status dot, name, state line,
  // signal bars.
  _tile(item) {
    const scanner = item.type === "scanner";
    const lvl = item.level === "na" ? "alert" : item.level;
    const state = scanner ? this._scannerState(item) : this._deviceState(item);
    const icon = scanner ? { path: ICONS[KIND_ICONS[item.kind]] || ICONS.chip } : item.icon;
    const act = scanner ? ` data-act="scanner" data-v="${esc(item.source)}"` : this._config.show_range === false ? "" : ` data-act="device" data-v="${esc(item.address)}"`;
    const rssi = !scanner && item.rssi !== null ? this._dbm(item.rssi) : "";
    const label = [item.name, state, rssi].filter(Boolean).join(", ");
    return `<div class="tile lvl-${lvl}"${act ? ` role="button" tabindex="0"${act}` : ""} data-key="${scanner ? "s" : "d"}-${esc(scanner ? item.source : item.address)}" aria-label="${esc(label)}">
      <span class="ic">${this._iconHtml(icon)}<span class="sdot"></span></span>
      <span class="txt"><span class="tname" title="${esc(item.name)}">${esc(item.name)}</span><span class="tstate">${esc(state)}</span></span>
      ${scanner ? "" : this._bars(item.rssi)}
    </div>`;
  }

  // Every tile, scanners first, then the devices; with sort: status, the issues first whatever their kind.
  _items() {
    const sc = this._scanners.map((x) => ({ ...x, type: "scanner" }));
    const dv = this._devices.map((x) => ({ ...x, type: "device" }));
    if ((this._config.sort || "status") !== "status") return [...sc, ...dv];
    const rank = { alert: 0, na: 0, warn: 1, ok: 2 };
    return [...sc, ...dv].map((x, i) => ({ x, i })).sort((a, b) => rank[a.x.level] - rank[b.x.level] || a.i - b.i).map(({ x }) => x);
  }

  _devicesTab() {
    const max = Math.max(1, Math.round(num(this._config.max_devices) ?? 12));
    const items = this._items();
    const of = { all: items, scanners: items.filter((x) => x.type === "scanner"), devices: items.filter((x) => x.type === "device"), attention: items.filter((x) => x.level !== "ok" && !x.grace) };
    const f = of[this._filter] ? this._filter : "all";
    const list = of[f];
    const shown = this._showAll ? list : list.slice(0, max);
    const tabs = FILTERS.map(
      (k) => `<button class="stab" role="tab" data-act="filter" data-v="${k}" aria-controls="bt-tiles" aria-selected="${f === k}">${esc(this._t(`f_${k}`))} · ${esc(this._num(of[k].length))}</button>`,
    ).join("");
    const more =
      list.length > max
        ? `<button class="more" data-act="more">${svgIcon(this._showAll ? ICONS.collapse : ICONS.expand)}<span>${esc(this._showAll ? this._t("show_less") : this._t("show_all", { n: this._num(list.length) }))}</span></button>`
        : "";
    return `<div class="subtabs" role="tablist">${tabs}</div>
      <div class="content" id="bt-tiles" role="tabpanel">
        ${shown.length ? `<div class="grid">${shown.map((x) => this._tile(x)).join("")}</div>` : `<div class="empty">${esc(this._t(this._scanners.length ? "no_devices_filter" : "no_scanners_long"))}</div>`}
        ${more}
      </div>`;
  }

  // The scanner the range shows: the one chosen, else the online scanner hearing the most devices.
  _rangeScanner() {
    const chosen = this._scanners.find((s) => s.source === this._sel);
    if (chosen) return chosen;
    const count = (s) => this._devices.filter((d) => d.source === s.source).length;
    return [...this._scanners].filter((s) => s.online).sort((a, b) => count(b) - count(a))[0] || this._scanners[0] || null;
  }

  // The devices a scanner heard lately, with the signal it heard them at.
  _around(s) {
    if (!s) return [];
    return this._devices
      .map((d) => {
        const h = d.heard.find((x) => x.source === s.source);
        return h ? { d, rssi: h.rssi } : null;
      })
      .filter(Boolean);
  }

  _radar(s, around, cur) {
    const labels = around.length <= 10;
    const pts = around.map(({ d, rssi }) => {
      const r = radarRadius(rssi);
      const a = angleOf(d.address);
      const x = Math.round(190 + r * Math.cos(a));
      const y = Math.round(150 + r * Math.sin(a) * 0.98);
      const conn = d.connected && d.via === s.source;
      const cls = [!s.online ? "lost" : conn ? "conn" : rssi < (num(this._config.weak_rssi) ?? -85) ? "weak" : "", d.address === cur?.address ? "cur" : ""].filter(Boolean).join(" ");
      const label = labels || conn || d.address === cur?.address ? `<text x="${x < 190 ? x - 10 : x + 10}" y="${y + 4}"${x < 190 ? ' text-anchor="end"' : ""}>${esc(d.name)}</text>` : "";
      return {
        conn,
        x,
        y,
        html: `<g class="pt ${cls}" role="button" tabindex="0" data-act="pick" data-v="${esc(d.address)}" aria-label="${esc(`${d.name}, ${this._dbm(rssi)}`)}">${
          d.address === cur?.address ? `<circle class="sel" cx="${x}" cy="${y}" r="11"/>` : ""
        }<circle class="d" cx="${x}" cy="${y}" r="${conn ? 7 : 5}"/>${label}</g>`,
      };
    });
    const links = pts.filter((p) => p.conn).map((p) => `<line class="link" x1="190" y1="150" x2="${p.x}" y2="${p.y}"/>`).join("");
    return `<div class="radar-box"><svg class="radar${s.online ? "" : " off"}" viewBox="0 0 380 300" role="img" aria-label="${esc(this._t("radar_label", { name: s.name }))}">
      <circle class="disc" cx="190" cy="150" r="140"/>${[-60, -75, -90]
        .map((v) => {
          const r = radarRadius(v);
          return `<circle class="rg" cx="190" cy="150" r="${r}"/><text class="lbl" x="196" y="${150 - r - 3}">${v === -90 ? "−90 dBm" : `−${-v}`}</text>`;
        })
        .join("")}
      ${links}<circle class="core" cx="190" cy="150" r="16"/><path class="core-mark" transform="translate(180 140) scale(.85)" d="${ICONS.bluetooth}"/>
      ${pts.map((p) => p.html).join("")}
    </svg></div>`;
  }

  _detail(d) {
    if (!d) return "";
    const via = d.connected ? this._t("connected_via", { name: this._scanners.find((s) => s.source === d.via)?.name || d.via }) : d.stale || d.quiet ? "" : [this._t("advertising"), d.sourceName].filter(Boolean).join(" · ");
    const meta = [d.model, via, d.lastSeen ? this._t("last_seen", { d: this._ago(d.lastSeen) }) : this._t("not_heard")]
      .filter(Boolean)
      .join(" · ");
    // Home Assistant passes on the advertisements of the scanner that hears a device best: a second scanner shows
    // up when the device moves between two of them. With one scanner, the line above already names it.
    const heard =
      d.heard.length > 1
        ? `<div class="dl">${esc(this._t("heard_by"))}</div><div class="heard">${d.heard
          .map(
            (h, i) =>
              `<span class="hn${i === 0 ? " best" : ""}${h.online ? "" : " off"}" title="${esc(h.name)}">${esc(h.name)}</span><span class="hb"><i class="q${quality(h.rssi)}" style="width:${Math.max(6, Math.min(100, Math.round((h.rssi + 100) * 2.2)))}%"></i></span><span class="hv">${esc(this._dbm(h.rssi))}</span>`,
          )
          .join("")}</div>`
      : "";
    const open = d.device ? `<div class="actions"><button class="btn" data-nav="/config/devices/device/${esc(d.device.id)}">${svgIcon(ICONS.open)}<span>${esc(this._t("open_device"))}</span></button></div>` : "";
    return `<div class="detail" data-key="detail">
      <div class="dhead"><span class="ic lvl-${d.level}" style="--t:var(--bt-${d.level === "warn" ? "warn" : d.level === "alert" ? "alert" : "ok"})">${this._iconHtml(d.icon)}</span>
        <span class="dname">${esc(d.name)}</span>${d.rssi !== null ? `${this._bars(d.rssi)}<span class="rssi">${esc(this._dbm(d.rssi))}</span>` : ""}</div>
      <div class="dsub">${esc(meta)}</div>
      ${heard}${open}
    </div>`;
  }

  _range() {
    const s = this._rangeScanner();
    if (!s) return `<div class="empty">${esc(this._t("no_scanners_long"))}</div>`;
    const around = this._around(s);
    const cur = this._devices.find((d) => d.address === this._dev) || around.slice().sort((a, b) => b.rssi - a.rssi)[0]?.d || null;
    const pills = this._scanners
      .map(
        (x) =>
          `<button class="pill" data-act="scanner" data-v="${esc(x.source)}" aria-pressed="${x.source === s.source}"><span class="pd${x.online ? "" : " off"}"></span>${esc(x.name)}</button>`,
      )
      .join("");
    return `<div class="pills">${pills}</div>
      ${this._radar(s, around, cur)}
      <div class="legend"><span><i class="c"></i>${esc(this._t("connected_c"))}</span><span><i></i>${esc(this._t("advertising_c"))}</span><span><i class="w"></i>${esc(this._t("weak_legend", { n: this._num(num(this._config.weak_rssi) ?? -85).replace(/^-/, "−") }))}</span></div>
      ${around.length ? "" : `<div class="empty">${esc(this._t("nothing_heard"))}</div>`}
      ${this._detail(cur)}`;
  }

  _warning(text) {
    return `<style>${COMMON_STYLE}</style><ha-card><div class="warning">${esc(text)}</div></ha-card>`;
  }

  _render() {
    if (store.denied) return this._warning(this._t("admin_required"));
    const tab = this._curTab();
    return `<style>${COMMON_STYLE}${BANNER_STYLE}${FULL_STYLE}${this._extraStyle()}</style>
      <ha-card style="--cols:${this._cols()}">
        ${this._header()}
        ${this._tabs()}
        ${this._statusRow()}
        <div id="bt-panel" role="tabpanel">${tab === "range" ? `<div class="content">${this._range()}</div>` : this._devicesTab()}</div>
      </ha-card>`;
  }

  _extraStyle() {
    return "";
  }

  // The full card has no detail button.
  _zoomButton() {
    return "";
  }

  _click(ev) {
    const path = ev.composedPath();
    const nav = path.find((n) => n.dataset?.nav);
    if (nav) {
      navigate(nav.dataset.nav);
      return;
    }
    const el = path.find((n) => n.dataset?.act);
    if (!el) return;
    const v = el.dataset.v;
    switch (el.dataset.act) {
      case "tab":
        this._tab = v;
        break;
      case "scanner":
        this._tab = "range";
        if (this._sel !== v) this._dev = null;
        this._sel = v;
        break;
      case "device": {
        const d = this._devices.find((x) => x.address === v);
        this._tab = "range";
        this._dev = v;
        if (d?.source) this._sel = d.source;
        else if (d?.heard[0]) this._sel = d.heard[0].source;
        break;
      }
      case "pick":
        this._dev = v;
        break;
      case "filter":
        this._filter = v;
        this._showAll = false;
        break;
      case "more":
        this._showAll = !this._showAll;
        break;
      default:
        return;
    }
    this._update(this._sig);
  }
}
