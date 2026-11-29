// ---------------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------------
import { pickerDefine } from "./card-picker.js";
import { VERSION } from "./core.js";
import { BluetoothCard } from "./full-card.js";
import { BluetoothMiniCard } from "./mini-card.js";
import { BluetoothCardEditor, BluetoothMiniCardEditor } from "./visual-editors.js";

export const define = (name, cls) => {
  if (!customElements.get(name)) pickerDefine(name, cls);
};
define("bluetooth-card", BluetoothCard);
define("bluetooth-mini-card", BluetoothMiniCard);
define("bluetooth-card-editor", BluetoothCardEditor);
define("bluetooth-mini-card-editor", BluetoothMiniCardEditor);

window.customCards = window.customCards || [];
for (const card of [
  {
    type: "bluetooth-card",
    name: "Bluetooth Card",
    description: "The Bluetooth adapters and proxies of Home Assistant, their connection slots, every device heard with its signal and a range view, under an animated banner.",
  },
  {
    type: "bluetooth-mini-card",
    name: "Bluetooth Mini Card",
    description: "The health of Home Assistant's Bluetooth at a glance, with a detail button to the full card.",
  },
]) {
  if (!window.customCards.some((c) => c.type === card.type))
    window.customCards.push({ ...card, preview: true, documentationURL: "https://github.com/juju35/ha-bluetooth-card" });
}

console.info(
  `%c BLUETOOTH-CARD %c v${VERSION} `,
  "color: white; background: #1a6fd1; font-weight: 700;",
  "color: #1a6fd1; background: white; font-weight: 700;",
);
