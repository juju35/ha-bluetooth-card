// ---------------------------------------------------------------------------
// Shadow DOM patching (kept nodes keep their focus, hover and running animations)
// ---------------------------------------------------------------------------
import { ICONS } from "./core.js";

export const patchAttrs = (cur, next) => {
  for (const { name } of [...cur.attributes]) if (!next.hasAttribute(name)) cur.removeAttribute(name);
  for (const { name, value } of next.attributes) if (cur.getAttribute(name) !== value) cur.setAttribute(name, value);
};
export const keyOf = (n) => (n.nodeType === 1 ? n.getAttribute("data-key") : null);
export const sameNode = (a, b) => !!a && a.nodeType === b.nodeType && a.nodeName === b.nodeName;
export const patchChildren = (cur, next) => {
  const old = [...cur.childNodes];
  const fresh = [...next.childNodes];
  const byKey = new Map();
  for (const o of old) {
    const k = keyOf(o);
    if (k !== null && !byKey.has(k)) byKey.set(k, o);
  }
  const used = new Set();
  fresh.forEach((n, i) => {
    const k = keyOf(n);
    let o = k !== null ? byKey.get(k) : old[i];
    if (!sameNode(o, n) || used.has(o) || (k === null && keyOf(o) !== null)) o = null;
    const ref = cur.childNodes[i] ?? null;
    if (!o) {
      cur.insertBefore(n, ref);
      return;
    }
    used.add(o);
    if (o !== ref) cur.insertBefore(o, ref);
    if (n.nodeType === 1) {
      patchAttrs(o, n);
      patchChildren(o, n);
    } else if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue;
  });
  while (cur.childNodes.length > fresh.length) cur.removeChild(cur.lastChild);
};
export const morph = (root, html) => {
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  patchChildren(root, tpl.content);
};

// A click inside a dialog (more-info opened from the card) is not a click outside the card.
export const inDialog = (ev) => ev.composedPath().some((n) => ["ha-more-info-dialog", "ha-dialog", "dialog"].includes(n.localName));

// "A click elsewhere" is caught on the pointer, not only on the click event: on iOS (Safari and the companion app)
// a tap on something that is not clickable sends no click to the page. The handler runs when the press and the
// release are both outside the card; keyboard clicks (no click count) still go through the click event.
export const watchOutside = (card, handler) => {
  let downOutside = false;
  const outside = (ev) => !ev.composedPath().includes(card);
  const onDown = (ev) => {
    downOutside = outside(ev);
  };
  const onUp = (ev) => {
    if (downOutside && outside(ev)) handler(ev);
    downOutside = false;
  };
  const onClick = (ev) => {
    if (ev.detail === 0 && outside(ev)) handler(ev);
  };
  return {
    on() {
      document.addEventListener("pointerdown", onDown, true);
      document.addEventListener("pointerup", onUp, true);
      document.addEventListener("click", onClick, true);
    },
    off() {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("pointerup", onUp, true);
      document.removeEventListener("click", onClick, true);
    },
    tap(ev) {
      onDown(ev);
      onUp(ev);
    },
  };
};

// ---------------------------------------------------------------------------
// The banner's scene: a house section, a Bluetooth scanner at its centre with its range rings, six devices linked
// to it; packets travel the links. A connected device has a thicker link, a weak one an amber dashed link, a lost one
// (a scanner offline or a device not heard) a red dashed link and a blinking alarm dot.
// ---------------------------------------------------------------------------

// Every animation of the banner lasts a divisor of 6 s (packets 1.5 / 2 / 3 s, ping 2 s, blink 1.5 s, strip 2 s):
// a 6 s recording loops. The scene is drawn in the 116 × 80 window (x 84 → 200) of a 200 × 80 box whose bottom
// edge stands on the ground strip; the house's walls go down to it. No SVG ids: several cards share a page safely.
export const SCENE_HUB = [146, 46];
export const SCENE_DEVICES = [
  [114, 36, "temperature"],
  [146, 21, "watch"],
  [178, 36, "light"],
  [110, 65, "key"],
  [184, 65, "lock"],
  [146, 70.5, "door"],
];
export const SCENE_WEAK = 3;
export const SCENE_CONN = 4;
export const SCENE_LOST = 5;
export const SCENE_SPEEDS = [1.5, 2, 3, 1.5, 2, 3];
// `state`: { lost, weak, connected } booleans.
export const sceneSvg = (state = {}) => {
  const [hx, hy] = SCENE_HUB;
  const kind = (i) => (i === SCENE_LOST && state.lost ? "lost" : i === SCENE_WEAK && state.weak ? "weak" : i === SCENE_CONN && state.connected ? "conn" : "up");
  const links = SCENE_DEVICES.map(([x, y], i) => {
    const k = kind(i);
    const line = `<line class="${k}" x1="${hx}" y1="${hy}" x2="${x}" y2="${y}"/>`;
    if (k === "lost") return line;
    return `${line}<circle class="pkt" r="1.6" style="offset-path:path('M${hx} ${hy} L${x} ${y}');animation-duration:${SCENE_SPEEDS[i]}s;animation-delay:-${i * 0.5}s"/>`;
  }).join("");
  const devices = SCENE_DEVICES.map(([x, y, icon], i) => {
    const k = kind(i);
    return `<g class="dev ${k}" transform="translate(${x} ${y})"><circle r="9.5"/><path transform="translate(-6.5 -6.5) scale(0.5417)" d="${ICONS[icon]}"/>${
      k === "lost" ? '<circle class="alarm blink" cx="7" cy="-7" r="2.6"/>' : ""
    }</g>`;
  }).join("");
  return `<svg class="scene" viewBox="84 0 116 80" preserveAspectRatio="xMaxYMax meet" aria-hidden="true" focusable="false">
    <path class="house" d="M92 80 V31 L146 4 L198 31 V80"/><line class="floor" x1="92" y1="${hy}" x2="198" y2="${hy}"/>
    <circle class="ring" cx="${hx}" cy="${hy}" r="22"/><circle class="ring far" cx="${hx}" cy="${hy}" r="34"/>
    <g class="links">${links}</g>${devices}
    <g transform="translate(${hx} ${hy})"><circle class="ping" r="11"/><circle class="hub" r="11"/><path class="hub-logo" transform="translate(-7.5 -7.5) scale(0.625)" d="${ICONS.bluetooth}"/></g>
  </svg>`;
};
