# Changelog

## 1.0.0 - 2026-11-29

### Features
- First release: a **Bluetooth Card** and a **Bluetooth Mini Card** (`custom:bluetooth-card`, `custom:bluetooth-mini-card`) for Home Assistant's Bluetooth integration.
- Animated 90 px banner: a Bluetooth scanner and its range rings linked to six devices, packets on the links and on a blue radio strip; connected, weak and lost links drawn apart; day and night, or `illustration: false` for a classic header.
- Overview tab: an alert when a proxy goes offline (its devices on fallback), four counters (scanners up, devices heard, connection slots, advertisements a minute), one tile per adapter or proxy (kind, scanning mode, connection slots, 30 min activity curve) and the Bluetooth devices of the registry with their signal, best scanner, connection, fallback and « not heard » state; filters All, Connected, Weak and Not heard.
- Range tab: the devices a scanner heard lately on a radar by signal strength, and the detail of a device with **Heard by** (every scanner that heard it lately) and a link to its device page.
- Mini card with chips and a detail button that unfolds the full card.
- Options `sort`, `default_tab`, `columns`, `max_devices`, `weak_rssi`, `show_range`, `show_unregistered`, `exclude`, `exclude_scanners`, `show_title`, `show_subtitle`, `illustration`, `illustration_theme`, `zoom`, `language`; visual editors for both cards.
- 22 languages: en, fr, de, es, it, nl, pt, pl, sr, sr-Latn, ro, da, sv, bg, ru, uk, hu, sk, cs, sl, lv, el.
