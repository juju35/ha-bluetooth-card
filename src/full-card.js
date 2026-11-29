// ---------------------------------------------------------------------------
// The full card: the banner, then two tabs — Overview (counters, scanners, devices) and Range (the devices around a
// scanner, by signal, and the detail of one device)
// ---------------------------------------------------------------------------
import { ICONS } from "./core.js";
import { btLogo, esc, fmtLang, navigate, num, plural, svgIcon, t } from "./helpers.js";
import { BUCKETS, devicesOf, scannersOf, store, subscribe, summaryOf, unsubscribe } from "./bt-data.js";
import { morph, sceneSvg } from "./shadow-dom-patching.js";
import { BANNER_STYLE, COMMON_STYLE, FULL_STYLE, textWidth } from "./styles.js";

export const FILTERS = ["all", "connected", "weak", "missing"];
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
    const scanners = scannersOf(h, c, now);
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
    this._summary = summaryOf(scanners, devices, now);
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

  // The banner's status pill, measured after each render and on a new width: beside the title when both fit whole,
  // else on its own line under the subtitle (the subtitle kept to one line), else its dot alone.
  _fitPill() {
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
    if (this._config.show_range === false) return "overview";
    return this._tab || (this._config.default_tab === "range" ? "range" : "overview");
  }

  _tabs() {
    if (this._config.show_range === false) return "";
    const cur = this._curTab();
    return `<div class="tabs" role="tablist">${["overview", "range"]
      .map((k) => `<button class="tab" role="tab" data-act="tab" data-v="${k}" aria-selected="${cur === k}">${esc(this._t(`tab_${k}`))}</button>`)
      .join("")}</div>`;
  }

  // The first scanner offline, and how many devices it heard lately that another scanner now hears.
  _alert() {
    const off = this._scanners.find((s) => !s.online);
    if (!off) return "";
    const n = this._devices.filter((d) => d.fallback && d.heard.some((h) => h.source === off.source)).length;
    const since = off.since ? this._t("for_dur", { d: this._duration(this._now() - off.since) }) : "";
    const tail = n ? ` — ${esc(this._p("fallback_devices", n))}` : "";
    const go = this._config.show_range === false ? "" : `<button class="btn" data-act="scanner" data-v="${esc(off.source)}">${esc(this._t("see_devices"))}</button>`;
    return `<div class="alertbar" role="status"><span class="msg"><b>${esc(off.name)}</b> ${esc(this._t("unavailable_l"))}${since ? ` ${esc(since)}` : ""}${tail}</span>${go}</div>`;
  }

  _counters() {
    const s = this._summary;
    const cell = (v, k, small = "") => `<div class="counter"><div class="v">${esc(v)}${small ? `<small>/${esc(small)}</small>` : ""}</div><div class="k">${esc(this._t(k))}</div></div>`;
    return `<div class="counters">
      ${cell(this._num(s.up), "c_scanners", this._num(s.scanners))}
      ${cell(this._num(s.heard), "c_devices", s.heard !== s.devices ? this._num(s.devices) : "")}
      ${cell(this._num(s.slotsUsed), "c_slots", this._num(s.slotsTotal))}
      ${cell(s.perMin === null ? "—" : this._num(s.perMin), "c_rate")}
    </div>`;
  }

  _spark(counts) {
    const max = Math.max(1, ...counts);
    const pts = counts.map((v, i) => `${((i * 100) / (BUCKETS - 1)).toFixed(1)},${(20 - (v / max) * 17).toFixed(1)}`).join(" ");
    return `<svg class="spark" viewBox="0 0 100 22" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}"/></svg>`;
  }

  _scannerState(s) {
    if (!s.online) return [this._t("unavailable"), s.since ? this._duration(this._now() - s.since) : ""].filter(Boolean).join(" · ");
    if (s.full) return this._t("online_full");
    return this._t("online");
  }

  _scannerTile(s) {
    const kind = this._t(`kind_${s.kind}`);
    const mode = s.mode ? this._t(`mode_${s.mode}`) : "";
    const slots = s.slots.total
      ? `<span class="slots" role="img" aria-label="${esc(this._t("slots_of", { n: this._num(s.slots.used), total: this._num(s.slots.total) }))}">${Array.from(
          { length: Math.min(8, s.slots.total) },
          (_, i) => `<i class="${i < s.slots.used ? "on" : ""}"></i>`,
        ).join("")}</span>`
      : "";
    const state = this._scannerState(s);
    const label = [s.name, state, kind, mode].filter(Boolean).join(", ");
    return `<div class="tile lvl-${s.level}" role="button" tabindex="0" data-key="s-${esc(s.source)}" data-act="scanner" data-v="${esc(s.source)}" aria-label="${esc(label)}">
      <span class="trowx"><span class="ic">${svgIcon(ICONS[KIND_ICONS[s.kind]] || ICONS.chip)}</span>
        <span class="txt"><span class="tname" title="${esc(s.name)}">${esc(s.name)}</span><span class="tstate">${esc(state)}</span></span></span>
      <span class="tmeta"><span>${esc([kind, mode].filter(Boolean).join(" · "))}</span>${slots}</span>
      ${this._spark(s.rate)}
      <span class="sdot2"></span>
    </div>`;
  }

  _filtered() {
    const f = this._filter;
    return this._devices.filter((d) => f === "all" || (f === "connected" && d.connected) || (f === "weak" && d.weak) || (f === "missing" && d.stale));
  }

  _deviceMeta(d) {
    if (d.stale) return [d.model, d.lastSeen ? this._t("not_heard_for", { d: this._duration(this._now() - d.lastSeen) }) : this._t("not_heard")].filter(Boolean).join(" · ");
    const via = d.sourceName ? `${d.sourceName}${d.fallback ? ` (${this._t("fallback")})` : ""}` : "";
    return [d.model, d.connected ? this._t("connected") : "", via, d.lastSeen ? this._ago(d.lastSeen) : ""].filter(Boolean).join(" · ");
  }

  _deviceRow(d) {
    const meta = this._deviceMeta(d);
    const rssi = d.rssi !== null ? this._dbm(d.rssi) : "—";
    const go = this._config.show_range === false ? "" : ` role="button" tabindex="0" data-act="device" data-v="${esc(d.address)}"`;
    return `<div class="row lvl-${d.level}${d.connected ? " conn" : ""}" data-key="d-${esc(d.address)}"${go} aria-label="${esc([d.name, meta, rssi].join(", "))}">
      <span class="rd"></span>
      <span class="txt"><span class="tname" title="${esc(d.name)}">${esc(d.name)}</span><span class="rmeta">${esc(meta)}</span></span>
      ${this._bars(d.rssi)}<span class="rssi">${esc(rssi)}</span>
    </div>`;
  }

  _overview() {
    const max = Math.max(1, Math.round(num(this._config.max_devices) ?? 8));
    const list = this._filtered();
    const shown = this._showAll ? list : list.slice(0, max);
    const filters = FILTERS.map((f) => `<button class="fbtn" data-act="filter" data-v="${f}" aria-pressed="${this._filter === f}">${esc(this._t(`f_${f}`))}</button>`).join("");
    const more =
      list.length > max
        ? `<button class="more" data-act="more">${esc(this._showAll ? this._t("show_less") : this._t("show_all", { n: this._num(list.length) }))}</button>`
        : "";
    return `<div class="section">${esc(this._t("scanners"))}</div>
      ${this._scanners.length ? `<div class="grid">${this._scanners.map((s) => this._scannerTile(s)).join("")}</div>` : `<div class="empty">${esc(this._t("no_scanners_long"))}</div>`}
      <div class="section"><span>${esc(this._t("devices_h"))}</span><span class="grow"></span><span class="filters">${filters}</span></div>
      ${shown.length ? `<div class="rows">${shown.map((d) => this._deviceRow(d)).join("")}</div>` : `<div class="empty">${esc(this._t("no_devices_filter"))}</div>`}
      ${more}`;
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
    const meta = [d.model, d.connected ? this._t("connected_via", { name: this._scanners.find((s) => s.source === d.via)?.name || d.via }) : d.stale ? "" : this._t("advertising"), d.lastSeen ? this._t("last_seen", { d: this._ago(d.lastSeen) }) : this._t("not_heard")]
      .filter(Boolean)
      .join(" · ");
    const heard = d.heard.length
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
        <div class="content">
          ${this._alert()}
          ${this._counters()}
          ${tab === "range" ? this._range() : this._overview()}
        </div>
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
