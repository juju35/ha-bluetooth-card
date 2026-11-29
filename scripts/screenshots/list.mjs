// Every capture of screenshots/: the stills (stills.mjs) and the GIFs (animations.mjs), each with its dark twin. The
// screenshots test reads it to flag a file of screenshots/ that no script produces any more.
// A light shot and its dark twin, both in English.
const pair = (file, extra = {}) => [
  { file, theme: "light", ...extra },
  { file: `${file}-dark`, theme: "dark", ...extra },
];

export const FULL = 480;
export const MINI = 400;
export const SHOTS = [
  // The full card, Devices tab: a proxy offline, a device not heard, devices on fallback, every slot of a proxy taken.
  ...pair("card", { tag: "bluetooth-card", config: {} }),
  // Every scanner online, every device heard.
  ...pair("card-healthy", { tag: "bluetooth-card", config: {}, hass: { healthy: true } }),
  // The Range tab: the devices around the living room proxy, the front door lock selected (Heard by).
  ...pair("card-range", { tag: "bluetooth-card", config: {}, clicks: ['.tile[data-key="d-54:D2:72:A1:0C:3F"]'] }),
  // The Range tab of the offline garden proxy: the devices it heard, now on the local adapter.
  ...pair("card-range-offline", { tag: "bluetooth-card", config: {}, clicks: ['.tile[data-key="s-A8:42:E3:5C:31:07"]'] }),
  // Without the illustration.
  ...pair("card-classic", { tag: "bluetooth-card", config: { illustration: false } }),
  // The mini card, with issues and healthy, and the same card unfolded by its detail button.
  ...pair("mini-card", { tag: "bluetooth-mini-card", config: {}, width: MINI }),
  ...pair("mini-card-healthy", { tag: "bluetooth-mini-card", config: {}, hass: { healthy: true }, width: MINI }),
  ...pair("mini-card-zoom", { tag: "bluetooth-mini-card", config: {}, clicks: [".zoom"] }),
];

export const GIFS = [
  // The banner of a healthy Bluetooth: the scanner and its devices, packets flowing along the links and the strip.
  { name: "banner", tag: "bluetooth-card", width: 480, banner: true, config: {}, hass: { healthy: true } },
  // A proxy offline and a device not heard: a device and its link turn red and blink; a weak link turns amber.
  { name: "banner-issues", tag: "bluetooth-card", width: 480, banner: true, config: {} },
];
