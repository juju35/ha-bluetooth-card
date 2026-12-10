// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

export const COMMON_STYLE = `
  :host([hide-title]) .titles .name, :host([hide-title]) .mhead > .title, :host([hide-subtitle]) .titles > .stats { display: none; }
  :host { --bt-accent: #1a6fd1; --bt-ok: var(--success-color, #43a047); --bt-warn: var(--warning-color, #ffa600);
          --bt-alert: var(--error-color, #db4437); --bt-idle: var(--secondary-text-color, #9e9e9e); --bt-na: var(--disabled-color, #9e9e9e); display: block; min-width: 0; }
  ha-card { overflow: hidden; position: relative; container-type: inline-size; }
  /* A size container has no width of its own content: in a parent sized by its content the card would fall to a
     few pixels. This empty grid gives it a natural width of 400 px without any minimum. */
  :host::before { content: ""; display: grid; grid-template-columns: minmax(0, 400px); height: 0; }
  .icon { width: 18px; height: 18px; fill: currentColor; flex: none; }
  [role="button"] { cursor: pointer; }
  [role="button"]:focus-visible, button:focus-visible { outline: 2px solid var(--primary-color, #03a9f4); outline-offset: 2px; }
  .ok { --c: var(--bt-ok); } .warn { --c: var(--bt-warn); } .alert { --c: var(--bt-alert); } .na { --c: var(--bt-na); }
  .warning { padding: 16px; color: color-mix(in srgb, var(--bt-warn) 40%, var(--primary-text-color, #212121)); }
`;

// The width of an element's whole text in its own font, in fractional pixels (scrollWidth is rounded).
export let textCtx;
export const textWidth = (el) => {
  const cs = getComputedStyle(el);
  textCtx ??= document.createElement("canvas").getContext?.("2d");
  if (!textCtx) return el.scrollWidth;
  textCtx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const pad = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
  return Math.max(el.scrollWidth, textCtx.measureText(el.textContent.trim()).width + pad);
};

// The status pill (a dot and its label in the badge's colour), on the banner, the classic header and the mini card.
export const PILL_STYLE = `
  .s-ok { --c: var(--bt-accent); } .s-warn { --c: var(--bt-warn); } .s-alert { --c: var(--bt-alert); } .s-na { --c: var(--bt-idle); }
  .night .bst.s-ok { --c: #8fc0ff; }
  .bst { flex: none; display: inline-flex; align-items: center; gap: 5px; padding: 1px 8px; border-radius: 12px; font-size: 11px; font-weight: 500;
         line-height: 16px; white-space: nowrap; box-sizing: border-box; max-width: 100%; overflow: hidden;
         background: color-mix(in srgb, var(--c) 15%, transparent); color: color-mix(in srgb, var(--c) 40%, var(--primary-text-color, #212121)); }
  .banner .bst { background: color-mix(in srgb, var(--c) 18%, rgba(255,255,255,.78)); color: color-mix(in srgb, var(--c) 45%, #0d2a45); }
  .banner.night .bst { background: color-mix(in srgb, var(--c) 30%, rgba(8,18,38,.55)); color: color-mix(in srgb, var(--c) 35%, #ffffff); }
  .bst .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--c); flex: none; }
  .bst .txt { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  @container (max-width: 200px) { .bst { padding: 4px; } .bst .txt { display: none; } }
`;

// The illustrated header, the same on both cards: 90 px, the title on the lavender sky at its left, the scene at its
// right, a 10 px ground strip edge to edge at its bottom (a network line with nodes, packets sliding along it).
export const BANNER_STYLE = `
  .banner { position: relative; height: 90px; overflow: hidden; --strip-h: 10px; --scene-w: 116px;
            --sky-text: #0f2a4d; --sky-muted: #3f5a7d; --mesh: #2f7fdc; --line: #1a62c2; --dev-bg: #f3f8ff; --dev-st: #b9d3f2; --wall: #c9d3e0;
            background: linear-gradient(90deg, #f5f9ff 0%, #e8f1fd 34%, #d2e3fa 70%, #bcd6f7 100%); }
  .banner.night { --sky-text: #ffffff; --sky-muted: rgba(255,255,255,.78); --line: #8fc0ff; --dev-bg: #14233b; --dev-st: #2c4a72; --wall: #3a4456;
                  background: linear-gradient(90deg, #172a47 0%, #14253f 36%, #112036 72%, #0d1a2d 100%); }
  /* With the detail button in its top-right corner, the scene stands left of it. */
  .banner:has(> .zoom) { --btn-w: 30px; }
  .banner .scene { position: absolute; right: var(--btn-w, 0px); bottom: var(--strip-h); height: calc(100% - var(--strip-h)); width: var(--scene-w); overflow: hidden; }
  /* Ground strip: the radio line, its nodes every 24 px, packets sliding along it. */
  .strip { position: absolute; left: 0; right: 0; bottom: 0; height: var(--strip-h);
           background-color: color-mix(in srgb, var(--mesh) 18%, #e9eef5);
           background-image: radial-gradient(circle, var(--mesh) 2px, transparent 2.5px), linear-gradient(var(--mesh), var(--mesh));
           background-size: 24px 100%, 100% 1px; background-repeat: repeat-x, no-repeat; background-position: 0 50%, 0 50%;
           box-shadow: inset 0 2px 0 color-mix(in srgb, var(--mesh) 50%, #fff); animation: bt-slide 2s linear infinite; }
  .night .strip { background-color: color-mix(in srgb, var(--mesh) 20%, #1a202c); box-shadow: inset 0 2px 0 color-mix(in srgb, var(--mesh) 55%, #1a202c); }
  .head { position: absolute; z-index: 1; left: 0; top: 0; bottom: var(--strip-h); box-sizing: border-box; right: calc(var(--scene-w) + var(--btn-w, 0px) + 4px);
          display: flex; align-items: center; gap: 10px; padding: 6px 6px 6px 12px; min-width: 0; color: var(--sky-text); }
  /* The Bluetooth badge: its colour is the status (healthy accent, every slot of a scanner taken amber, a scanner offline or a device not heard red,
     no scanner grey). */
  .badge { position: relative; width: 40px; height: 40px; flex: none; border-radius: 50%; display: grid; place-items: center; color: var(--bc);
           --bc: var(--bt-accent); background: rgba(255,255,255,.62); box-shadow: inset 0 0 0 1px rgba(26,98,194,.2); }
  .night .badge { --bc: #8fc0ff; background: rgba(255,255,255,.12); box-shadow: inset 0 0 0 1px rgba(255,255,255,.14); }
  .badge.s-warn, .night .badge.s-warn { --bc: var(--bt-warn); } .badge.s-alert, .night .badge.s-alert { --bc: var(--bt-alert); }
  .badge.s-na, .night .badge.s-na { --bc: var(--bt-idle); }
  .badge .icon { width: 24px; height: 24px; }
  .titles { flex: 1 1 0; min-width: 0; overflow: hidden; display: flex; flex-direction: column; }
  /* The title row: the name, then the status pill right after it, when the whole name and the pill's whole label
     fit there (measured, see _fitPill); otherwise the pill takes a line of its own under the subtitle, which keeps
     one line, and when that does not fit above the strip (or on the narrowest cards) only its dot stays. */
  .trow { display: flex; align-items: center; gap: 8px; min-width: 0; }
  .trow > .name { flex: 0 1 auto; min-width: 4.5ch; }
${PILL_STYLE}  .titles.below .trow { display: contents; }
  .titles.below .bst { order: 2; align-self: flex-start; margin-top: 2px; }
  .titles.below .stats { order: 1; max-height: 16px; }
  .titles.dot-only .bst { padding: 4px; } .titles.dot-only .bst .txt { display: none; }
  .name { font-size: 16px; font-weight: 500; line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* The statistics on two lines at most: a part that does not fit goes to a third line, clipped away; the "·" that
     starts a line sits in the negative margin, clipped too. */
  .stats { display: flex; flex-wrap: wrap; max-height: 32px; overflow: hidden; margin-left: -10px; font-size: 12px; line-height: 16px; color: var(--sky-muted); }
  .stats span { white-space: nowrap; }
  .stats span::before { content: "·"; display: inline-block; width: 10px; text-align: center; }
  /* Scene colours, day and night. */
  .scene .house { fill: rgba(255,255,255,.55); stroke: var(--wall); stroke-width: 1.6; }
  .night .scene .house { fill: rgba(255,255,255,.03); }
  .scene .floor { stroke: var(--wall); stroke-width: 1; stroke-dasharray: 3 3; }
  .scene .ring { fill: none; stroke: var(--line); stroke-opacity: .18; } .scene .ring.far { stroke-opacity: .1; }
  .scene .links line { stroke: var(--line); stroke-width: 1.3; stroke-opacity: .55; }
  .scene .links line.conn { stroke-width: 2; stroke-opacity: .9; }
  .scene .links line.weak { stroke: var(--bt-warn); stroke-opacity: .9; stroke-dasharray: 4 2; }
  .scene .links line.lost { stroke: var(--bt-alert); stroke-opacity: .85; stroke-dasharray: 2 3; }
  .scene .pkt { fill: var(--line); animation: bt-pkt 2s linear infinite; }
  .scene .dev circle { fill: var(--dev-bg); stroke: var(--dev-st); stroke-width: 1.5; }
  .scene .dev path { fill: var(--line); }
  .scene .dev.conn circle { stroke: var(--line); } .scene .dev.weak circle { stroke: var(--bt-warn); }
  .scene .dev.lost circle { stroke: var(--bt-alert); } .scene .dev.lost path { fill: var(--bt-alert); }
  .scene .dev .alarm { fill: var(--bt-alert); stroke: none; }
  .scene .hub { fill: var(--line); } .scene .hub-logo { fill: #ffffff; }
  .scene .ping { fill: none; stroke: var(--line); stroke-width: 1; transform-box: fill-box; transform-origin: center; animation: bt-ping 2s ease-out infinite; }
  /* ── Animations (each one a divisor of 6 s) ── */
  .scene .blink { animation: bt-blink 1.5s ease-in-out infinite; }
  @keyframes bt-pkt { from { offset-distance: 0%; opacity: 0; } 15% { opacity: 1; } 85% { opacity: 1; } to { offset-distance: 100%; opacity: 0; } }
  @keyframes bt-ping { from { transform: scale(1); opacity: .9; } to { transform: scale(2.6); opacity: 0; } }
  @keyframes bt-blink { 0%, 100% { opacity: 1; } 50% { opacity: .35; } }
  @keyframes bt-slide { to { background-position: 24px 50%, 0 50%; } }
  @media (prefers-reduced-motion: reduce) {
    .scene *, .strip { animation: none !important; }
    .scene .pkt, .scene .ping { display: none; }
  }
  /* A narrow card keeps the sky and the strip for its texts: no scene. */
  @container (max-width: 300px) {
    .banner .scene { display: none; }
    .head { right: var(--btn-w, 0px); }
  }

  /* ── Classic header (illustration: false) ── */
  .header { display: flex; align-items: center; gap: 10px; padding: 12px 14px 0; }
  .header .badge { background: color-mix(in srgb, var(--bc) 16%, transparent); box-shadow: none; }
  .header .stats { color: var(--secondary-text-color); }
`;

export const FULL_STYLE = `
  /* Status pill: the state colour on a tint, the text mixed with the text colour to stay readable. */
  .chip { display: inline-flex; align-items: center; gap: 4px; padding: 1px 8px; border-radius: 12px; font-size: 11px; font-weight: 500;
          line-height: 16px; white-space: nowrap; min-width: 0; max-width: 100%; box-sizing: border-box; overflow: hidden; flex: 0 1 auto;
          background: color-mix(in srgb, var(--c) 15%, transparent); color: color-mix(in srgb, var(--c) 40%, var(--primary-text-color, #212121)); }
  .chip .txt { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--c); flex: none; }
  .na { --c: var(--bt-idle); }

  /* ── Tabs under the banner: text, the active one underlined ── */
  .tabs { display: flex; gap: 20px; padding: 0 14px; border-bottom: 1px solid var(--divider-color, rgba(127,127,127,.2)); }
  .tab { all: unset; cursor: pointer; padding: 11px 0 9px; font-size: 14px; font-weight: 500; line-height: 18px; color: var(--secondary-text-color);
         border-bottom: 2px solid transparent; }
  .tab[aria-selected="true"] { color: var(--primary-text-color); border-bottom-color: var(--bt-accent); }
  .tab:focus-visible { outline: 2px solid var(--primary-color, #03a9f4); outline-offset: 2px; }

  /* ── Status chips under the tabs ── */
  .status { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 8px; padding: 10px 12px 0; min-width: 0; }
  /* ── Sub-tabs with their counts, as on the Zigbee card ── */
  .subtabs { display: flex; gap: 4px 18px; flex-wrap: wrap; padding: 6px 14px 0; border-bottom: 1px solid var(--divider-color, rgba(127,127,127,.2)); }
  .stab { all: unset; cursor: pointer; padding: 8px 0 6px; font-size: 14px; line-height: 18px; color: var(--secondary-text-color); white-space: nowrap;
          border-bottom: 2px solid transparent; }
  .stab[aria-selected="true"] { color: var(--primary-text-color); border-bottom-color: var(--bt-accent); }
  .stab:focus-visible { outline: 2px solid var(--primary-color, #03a9f4); outline-offset: 2px; }

  .content { padding: 10px 12px 12px; display: flex; flex-direction: column; gap: 8px; }

  /* ── Scanners and devices: 56 px tiles, the size of Home Assistant's Tile card ── */
  .grid { display: grid; grid-template-columns: repeat(var(--cols, 2), minmax(0, 1fr)); gap: 8px; }
  @container (max-width: 389px) { .grid { grid-template-columns: minmax(0, 1fr); } }
  .tile { all: unset; position: relative; box-sizing: border-box; min-width: 0; min-height: 56px; display: flex; align-items: center; gap: 10px;
          padding: 8px 10px 8px 8px; border-radius: 10px; --t: var(--bt-ok); background: var(--secondary-background-color, #f1f1f1); transition: background .2s; }
  .tile[role="button"] { cursor: pointer; }
  .tile.lvl-warn { --t: var(--bt-warn); } .tile.lvl-alert { --t: var(--bt-alert); }
  /* The tile stays neutral: an issue shows on its icon, its state line and its status dot only. */
  .tile:hover { background: color-mix(in srgb, var(--t) 13%, var(--secondary-background-color, #f1f1f1)); }
  .tile:focus-visible { outline: 2px solid var(--primary-color, #03a9f4); outline-offset: 2px; }
  .ic { position: relative; flex: none; width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center;
        color: var(--t); background: color-mix(in srgb, var(--t) 16%, transparent); }
  .lvl-ok .ic { color: var(--primary-text-color); background: color-mix(in srgb, var(--bt-idle) 14%, transparent); }
  .ic .icon { width: 24px; height: 24px; }
  .ic ha-icon { --mdc-icon-size: 24px; }
  .sdot { position: absolute; right: -1px; bottom: -1px; width: 10px; height: 10px; border-radius: 50%; background: var(--t);
          box-shadow: 0 0 0 2px var(--secondary-background-color, #f1f1f1); }
  .txt { flex: 1 1 auto; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  /* The name goes on to a second line rather than be cut; only a name longer than two lines ends with "…". */
  .tname { font-size: 14px; font-weight: 500; line-height: 1.25; color: var(--primary-text-color); overflow: hidden; overflow-wrap: break-word;
           display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; }
  .tstate { font-size: 12px; line-height: 1.25; color: var(--secondary-text-color); overflow: hidden; text-overflow: ellipsis; overflow-wrap: break-word; }
  .tile:not(.lvl-ok) .tstate { color: var(--t); }
  .bars { display: inline-flex; align-items: flex-end; gap: 2px; height: 14px; flex: none; }
  .bars i { width: 3px; border-radius: 1px; background: color-mix(in srgb, var(--bt-idle) 35%, transparent); }
  .bars i:nth-child(1) { height: 4px; } .bars i:nth-child(2) { height: 7px; } .bars i:nth-child(3) { height: 10px; } .bars i:nth-child(4) { height: 14px; }
  .bars.q4 i, .bars.q3 i:nth-child(-n+3) { background: var(--bt-ok); } .bars.q2 i:nth-child(-n+2) { background: var(--bt-warn); } .bars.q1 i:nth-child(1) { background: var(--bt-alert); }
  .rssi { flex: none; text-align: right; font-size: 12px; font-weight: 500; font-variant-numeric: tabular-nums; color: var(--secondary-text-color); white-space: nowrap; }
  /* No filled button (ha-* charter): an outline on a see-through face; the padding is 1 px less than before the
     outline, so the buttons keep their size. */
  .more { all: unset; cursor: pointer; align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 500;
          line-height: 16px; box-sizing: border-box; color: var(--primary-text-color); padding: 3px 9px; border-radius: 18px; background: transparent;
          border: 1px solid color-mix(in srgb, var(--primary-text-color, #212121) 18%, transparent); }
  .more .icon { width: 16px; height: 16px; }
  .more:hover { background: color-mix(in srgb, var(--bt-accent) 8%, transparent); border-color: color-mix(in srgb, var(--bt-accent) 40%, transparent); }
  .more:focus-visible { outline: 2px solid var(--primary-color, #03a9f4); outline-offset: 2px; }
  .empty { padding: 4px 2px; font-size: 13px; color: var(--secondary-text-color); }

  /* ── Range: scanner pills ── */
  .pill { all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; padding: 2px 9px; border-radius: 18px; box-sizing: border-box;
          font-size: 13px; font-weight: 500; line-height: 16px; white-space: nowrap; color: var(--primary-text-color); background: transparent;
          border: 1px solid color-mix(in srgb, var(--primary-text-color, #212121) 18%, transparent); }
  .pill:hover { background: color-mix(in srgb, var(--bt-accent) 8%, transparent); border-color: color-mix(in srgb, var(--bt-accent) 40%, transparent); }
  /* The scanner shown: an accent outline, its text in the accent mixed with the text color, never a filled face. */
  .pill[aria-pressed="true"] { border-color: color-mix(in srgb, var(--bt-accent) 60%, transparent);
          color: color-mix(in srgb, var(--bt-accent) 40%, var(--primary-text-color, #212121)); }
  .pill:focus-visible { outline: 2px solid var(--primary-color, #03a9f4); outline-offset: 2px; }
  .pill .pd { width: 6px; height: 6px; border-radius: 50%; background: var(--bt-ok); } .pill .pd.off { background: var(--bt-alert); }

  /* ── Range: the devices around a scanner, by signal ── */
  .pills { display: flex; gap: 6px; flex-wrap: wrap; }
  .radar-box { border-radius: 10px; padding: 8px; background: var(--secondary-background-color, #f1f1f1); display: flex; justify-content: center; }
  .radar { width: 100%; max-width: 380px; height: auto; display: block; overflow: visible; }
  .radar .disc { fill: var(--card-background-color, #fff); stroke: var(--divider-color, rgba(127,127,127,.3)); }
  .radar .rg { fill: none; stroke: var(--divider-color, rgba(127,127,127,.35)); stroke-dasharray: 3 4; }
  .radar .lbl { font-size: 10px; fill: var(--secondary-text-color); }
  .radar .core { fill: color-mix(in srgb, var(--bt-accent) 16%, transparent); } .radar .core-mark { fill: var(--bt-accent); }
  .radar.off .core { fill: color-mix(in srgb, var(--bt-alert) 16%, transparent); } .radar.off .core-mark { fill: var(--bt-alert); }
  .radar .link { stroke: var(--bt-accent); stroke-width: 1.5; stroke-dasharray: 4 3; stroke-opacity: .6; }
  .radar .pt { cursor: pointer; }
  .radar .pt circle.d { fill: color-mix(in srgb, var(--bt-idle) 85%, var(--primary-text-color, #212121)); stroke: var(--card-background-color, #fff); stroke-width: 2; }
  .radar .pt.conn circle.d { fill: var(--bt-accent); } .radar .pt.weak circle.d, .radar .pt.lost circle.d { fill: var(--bt-alert); }
  .radar .pt circle.sel { fill: none; stroke: var(--bt-accent); stroke-width: 2; stroke-opacity: .5; }
  .radar .pt text { font-size: 11px; font-weight: 500; fill: var(--primary-text-color); paint-order: stroke; stroke: var(--card-background-color, #fff); stroke-width: 3px; }
  .radar .pt.cur text { font-weight: 700; }
  .radar .pt:focus-visible { outline: none; } .radar .pt:focus-visible circle.d { stroke: var(--primary-color, #03a9f4); }
  .legend { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 12px; line-height: 16px; color: var(--secondary-text-color); }
  .legend span { display: inline-flex; align-items: center; gap: 6px; }
  .legend i { width: 8px; height: 8px; border-radius: 50%; background: color-mix(in srgb, var(--bt-idle) 85%, var(--primary-text-color, #212121)); }
  .legend i.c { width: 10px; height: 10px; background: var(--bt-accent); } .legend i.w { background: var(--bt-alert); }

  /* ── Device detail, under the radar ── */
  .detail { border-radius: 10px; padding: 12px; background: var(--secondary-background-color, #f1f1f1); display: flex; flex-direction: column; gap: 8px; }
  .dhead { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .dhead .ic { width: 36px; height: 36px; } .dhead .ic .icon { width: 20px; height: 20px; }
  .dname { flex: 1; min-width: 0; font-size: 15px; font-weight: 600; line-height: 20px; color: var(--primary-text-color); overflow-wrap: anywhere; }
  .dsub { font-size: 12px; line-height: 16px; color: var(--secondary-text-color); overflow-wrap: anywhere; }
  .heard { display: grid; grid-template-columns: minmax(0, 7.5em) minmax(0, 1fr) auto; align-items: center; gap: 6px 8px; font-size: 12px; line-height: 16px; }
  .heard .hn { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--primary-text-color); }
  .heard .hn.best { font-weight: 600; } .heard .hn.off { color: var(--bt-alert); }
  .heard .hb { height: 6px; border-radius: 3px; background: color-mix(in srgb, var(--bt-idle) 25%, transparent); overflow: hidden; }
  .heard .hb i { display: block; height: 100%; border-radius: 3px; background: var(--bt-ok); }
  .heard .hb i.q2 { background: var(--bt-warn); } .heard .hb i.q1 { background: var(--bt-alert); }
  .heard .hv { color: var(--secondary-text-color); font-variant-numeric: tabular-nums; text-align: right; white-space: nowrap; }
  .dl { font-size: 11px; font-weight: 500; color: var(--secondary-text-color); text-transform: uppercase; letter-spacing: .04em; }
  .actions { display: flex; justify-content: flex-end; }
  .btn { all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; border-radius: 18px; padding: 5px 11px;
         font-size: 13px; font-weight: 500; line-height: 16px; box-sizing: border-box; max-width: 100%; background: transparent;
         border: 1px solid color-mix(in srgb, var(--primary-text-color, #212121) 18%, transparent); color: var(--primary-text-color); }
  .btn:hover { background: color-mix(in srgb, var(--bt-accent) 8%, transparent); border-color: color-mix(in srgb, var(--bt-accent) 40%, transparent); }
  .btn:focus-visible { outline: 2px solid var(--primary-color, #03a9f4); outline-offset: 2px; }
  .btn .icon { width: 16px; height: 16px; }
`;

// The mini cards' chips row.
export const MINI_CHIPS_STYLE = `
  .rs { display: flex; flex-wrap: wrap; gap: 2px 4px; margin-left: -4px; }
  .rs:empty { display: none; }
  /* A chip is plain (icon and text) until it needs a look: then a tinted pill. It never runs past the card. */
  .r { display: inline-flex; align-items: center; gap: 1px; padding: 0 5px 0 4px; box-sizing: border-box; min-width: 0; max-width: 100%;
       overflow: hidden; border-radius: 999px; font-size: 12px; font-weight: 500; line-height: 18px; white-space: nowrap; --t: var(--bt-ok);
       color: var(--primary-text-color); }
  .r .icon { width: 13px; height: 13px; color: var(--t); margin-right: 2px; }
  .r > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .r.pill { color: var(--t); background: color-mix(in srgb, var(--t) 14%, transparent); }
  .r.alert { --t: var(--bt-alert); } .r.warn { --t: var(--bt-warn); }
`;

// The mini card: a 40 px badge beside the title, the status and the chips, like the other ha-* mini cards.
export const MINI_STYLE = `
  ha-card { padding: 12px; }
  .mini { display: flex; align-items: flex-start; gap: 10px; }
  .badge { flex: none; width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; --bc: var(--bt-accent);
           background: color-mix(in srgb, var(--bc) 16%, transparent); color: var(--bc); }
  .badge.s-warn { --bc: var(--bt-warn); } .badge.s-alert { --bc: var(--bt-alert); } .badge.s-na { --bc: var(--bt-idle); }
  .badge .icon { width: 24px; height: 24px; }
  /* The badge keeps the full card's size (40 px, icon 24 px): the body is at least as tall, a lone title line centred
     beside it. */
  .body { flex: 1; min-width: 0; min-height: 40px; display: flex; flex-direction: column; justify-content: center; gap: 4px; }
  .mhead { display: flex; align-items: center; gap: 8px; }
  .title { flex: 0 1 auto; min-width: 4.5ch; font-size: 16px; font-weight: 500; line-height: 1.25; color: var(--primary-text-color);
           white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .mhead > .bst { flex: none; }
  .mhead > .zoom { margin-left: auto; }
  /* The whole title and the pill's whole label do not fit on one row (measured, see _fitPill): the pill on a line of
     its own under the title. */
  .mhead.below { flex-wrap: wrap; row-gap: 4px; }
  .mhead.below > .title { flex: 1 1 calc(100% - 32px); }
  .mhead.below:not(:has(> .zoom)) > .title { flex-basis: 100%; }
  .mhead.below > .bst { order: 3; }
  .mhead.dot-only > .bst { padding: 4px; } .mhead.dot-only > .bst .txt { display: none; }
${MINI_CHIPS_STYLE}  .zoom { all: unset; flex: none; cursor: pointer; width: 24px; height: 24px; margin: -4px -4px -4px 0; border-radius: 50%;
          display: grid; place-items: center; color: var(--secondary-text-color); }
  .zoom .icon { width: 16px; height: 16px; }
  .zoom:hover { background: color-mix(in srgb, var(--bt-idle) 16%, transparent); color: var(--primary-text-color); }
  .zoom:focus-visible { outline: 2px solid var(--primary-color, #03a9f4); outline-offset: 1px; }
  /* Under 200 px the status pill is only its coloured dot (PILL_STYLE), its text kept in its title and aria-label. */
  @container (max-width: 200px) {
    /* The title keeps a few letters beside the dot and the detail button (6 columns on a phone). */
    .mhead { gap: 4px; }
    .title { min-width: 2ch; }
  }
`;

// The illustrated mini card: the banner, the status (a dot of its colour) under the title, the chips row below.
export const MINI_BANNER_STYLE = `
${MINI_CHIPS_STYLE}  .rs { padding: 8px 10px 10px 8px; margin-left: 0; }
`;

// The zoomed mini card: the full card, with the detail button over its banner.
export const ZOOM_STYLE = `
  .zoom { all: unset; position: absolute; z-index: 2; top: 5px; right: 5px; cursor: pointer; width: 24px; height: 24px; border-radius: 50%;
          display: grid; place-items: center; color: #33506b; background: rgba(255,255,255,.55); box-shadow: inset 0 0 0 1px rgba(255,255,255,.7);
          backdrop-filter: blur(4px); }
  .zoom:hover { background: rgba(255,255,255,.75); }
  .zoom.on-night { color: #ffffff; background: rgba(255,255,255,.12); box-shadow: inset 0 0 0 1px rgba(255,255,255,.2); }
  .zoom.on-night:hover { background: rgba(255,255,255,.22); }
  .zoom.plain { color: var(--secondary-text-color); background: none; box-shadow: inset 0 0 0 1px var(--divider-color, rgba(127,127,127,.3)); top: 18px; right: 12px; }
  .zoom .icon { width: 16px; height: 16px; }
  .zoom:focus-visible { outline: 2px solid var(--primary-color, #03a9f4); outline-offset: 1px; }
  .header { position: relative; padding-right: 48px; }
`;
