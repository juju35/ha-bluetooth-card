// ---------------------------------------------------------------------------
// The mini card: the status of Bluetooth beside its badge; its detail button unfolds the full card
// ---------------------------------------------------------------------------
import { ICONS } from "./core.js";
import { esc, svgIcon } from "./helpers.js";
import { store } from "./bt-data.js";
import { inDialog, watchOutside } from "./shadow-dom-patching.js";
import { BANNER_STYLE, COMMON_STYLE, MINI_BANNER_STYLE, MINI_STYLE, PILL_STYLE, ZOOM_STYLE } from "./styles.js";
import { BluetoothCard } from "./full-card.js";

export class BluetoothMiniCard extends BluetoothCard {
  constructor() {
    super();
    this._zoomed = false;
    this._onFold = (ev) => {
      if (this._zoomed && !inDialog(ev)) this._setZoom(false);
    };
  }

  static getConfigElement() {
    return document.createElement("bluetooth-mini-card-editor");
  }

  connectedCallback() {
    super.connectedCallback();
    (this._foldWatch ??= watchOutside(this, (ev) => this._onFold(ev))).on();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._foldWatch?.off();
    this._zoomed = false;
  }

  getCardSize() {
    return this._zoomed ? super.getCardSize() : this._config?.illustration === false ? 2 : 3;
  }

  getGridOptions() {
    return this._zoomed ? super.getGridOptions() : { columns: 6, min_columns: 6 };
  }

  _setZoom(zoomed) {
    this._zoomed = zoomed;
    if (!zoomed) {
      this._tab = null;
      this._dev = null;
      this._showAll = false;
    }
    this._update(this._sig);
  }

  _click(ev) {
    if (ev.composedPath().some((n) => n.classList?.contains("zoom"))) {
      ev.stopPropagation();
      this._setZoom(!this._zoomed);
      if (ev.detail === 0) this.shadowRoot.querySelector(".zoom")?.focus({ preventScroll: true });
      return;
    }
    super._click(ev);
  }

  _extraStyle() {
    return this._zoomed ? ZOOM_STYLE : "";
  }

  _zoomButton(cls = "") {
    if (this._config.zoom === false) return "";
    const z = this._zoomed;
    const label = esc(this._t(z ? "zoom_out" : "zoom_in"));
    return `<button class="zoom ${cls}" title="${label}" aria-label="${label}" aria-expanded="${z}">${svgIcon(z ? ICONS.collapse : ICONS.expand)}</button>`;
  }

  _miniChip(icon, text, cls = "") {
    return `<span class="r${cls ? ` pill ${cls}` : ""}">${svgIcon(icon)}<span>${esc(text)}</span></span>`;
  }

  _render() {
    if (this._zoomed) return super._render();
    if (store.denied) return this._warning(this._t("admin_required"));
    const s = this._summary;
    const chips = [];
    if (s.scanners) chips.push(this._miniChip(ICONS.bluetooth, this._t("count_scanners", { n: this._num(s.up), total: this._num(s.scanners) })));
    // "9/10 devices": the devices heard of the registered ones, as "4/5 scanners".
    const devices = this._p("devices", s.devices);
    chips.push(this._miniChip(ICONS.radar, s.heard === s.devices ? devices : `${this._num(s.heard)}/${devices}`));
    if (s.offline) chips.push(this._miniChip(ICONS.offline, this._p("scanners_offline", s.offline), "alert"));
    if (s.missing) chips.push(this._miniChip(ICONS.signal_off, this._p("not_heard_n", s.missing), "alert"));
    if (s.recent) chips.push(this._miniChip(ICONS.signal_off, this._t("recently_offline", { n: this._num(s.recent) }), "warn"));
    if (s.full) chips.push(this._miniChip(ICONS.chip, this._t("slots_full"), "warn"));
    const title = esc(this._config.title || this._t("bluetooth"));
    if (this._config.illustration === false)
      return `<style>${COMMON_STYLE}${PILL_STYLE}${MINI_STYLE}</style>
      <ha-card>
        <div class="mini s-${this._level()}">
          ${this._badgeHtml()}
          <div class="body">
            <div class="mhead">
              <span class="title">${title}</span>${this._pill()}
              ${this._zoomButton()}
            </div>
            <div class="rs">${chips.join("")}</div>
          </div>
        </div>
      </ha-card>`;
    // The illustrated mini card: the full card's banner, its status pill after the title, the chips below.
    return `<style>${COMMON_STYLE}${BANNER_STYLE}${MINI_BANNER_STYLE}${ZOOM_STYLE}</style>
      <ha-card>
        <div class="mini">
          ${this._bannerOpen()}
            <div class="head">${this._badgeHtml()}<div class="titles"><div class="trow"><div class="name">${title}</div>${this._pill()}</div></div></div>
            ${this._zoomButton(this._night() ? "on-night" : "")}
          </div>
          <div class="rs">${chips.join("")}</div>
        </div>
      </ha-card>`;
  }
}
