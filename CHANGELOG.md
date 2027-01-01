# Changelog

## 1.2.0 - 2027-01-01

### Features
- **`animations: false`**: stops everything that moves in one card, its animations and its transitions, and keeps its states and its buttons. In YAML and in the visual editor, for the full card and the mini card. Nothing changes without it, and the reduced motion setting of the system still stops them everywhere.

### Performance
- The JavaScript files of the release are minified: they are about a quarter smaller, so dashboards download and read them faster. Nothing else changes.

## 1.1.1 - 2026-12-27

### Fixes
- With the classic header (`illustration: false`), a page scrolled to its end no longer moves up when the card is drawn again.

## 1.1.0 - 2026-12-21

### Features
- `offline_grace_hours`: a device not heard for less than this many hours stays amber, under « Recently offline », and is not counted as an issue. `0` (the default) keeps the present behaviour; an offline scanner is always reported at once.

## 1.0.4 - 2026-12-10

### Fixes
- Passive Bluetooth devices are listed again (#14, #15): since 1.0.3, BTHome devices (Shelly BLU…), Govee, Xiaomi, Inkbird and every other device of a passive Bluetooth integration were taken for a scanner's own device and left out, because Home Assistant registers them with a `bluetooth` identifier — the one 1.0.3 relied on to recognise a local adapter. A scanner's own device is now recognised only by the address a scanner hears with (a scanner or a Bluetooth config entry) or by being created by a Bluetooth config entry, so a local adapter and a proxy are still listed once, as scanners.
- The cards switch to their language even when Home Assistant built them off the page (a masonry view, a cached view, a cold start of the app): every card configured so far is redrawn once its language file is in, not only the cards attached to the page. A language file that fails to load is fetched again (after 1, 2, 4, 8 then 16 s), and the language picked in Home Assistant is fetched at once along with the page's. The visual editor's option labels follow too.
- Buttons follow the ha-* charter: no filled face any more — Open device, Show all and the scanner pills of the Range tab have an outline on a see-through face, the scanner shown an accent outline.
## 1.0.3 - 2026-12-10

### Fixes
- A scanner is no longer listed twice (#12): Home Assistant registers a local Bluetooth adapter (a USB dongle such as the CSR8510, a built-in radio) as a device with its own address as a Bluetooth connection, and ESPHome adds a proxy's Bluetooth address to its device, so the scanner showed both as online and as a device « not heard », counted as an issue. Its registry entry is now recognised as the scanner itself — identified by the Bluetooth integration with that address, or holding the address a scanner hears with — and left out of the devices on both cards; it stays listed as a scanner, and the devices heard through it stay listed.

## 1.0.2 - 2026-11-30

### Fixes
- Sleepy battery devices (Shelly BLU, BTHome…) heard through Bluetooth proxies no longer show « not heard » between two advertisements (#6): they advertise only on an event or every few minutes, so Home Assistant's Bluetooth stack drops them in between, while their integration keeps their entities available. Such a device is now quiet — it shows when it was last heard, off the range, and is not counted as an issue — while its entities are not all unavailable **and** it was last heard within the new `sleepy_timeout` option (hours, 24 by default, in both visual editors). BTHome never marks a sleepy device's entities unavailable, so a device that stops advertising (a dead battery) is « not heard » once that delay has passed. A device with a Bluetooth connection that Home Assistant only reaches through a vendor gateway (a Shelly BLU TRV) is treated the same way.
- Only the entities that follow the radio decide whether a device is available and when it was last heard: events, buttons and updates (always available) and the entities another integration attaches to the device (Battery Notes, a template) are left out.

## 1.0.1 - 2026-11-29

### Fixes
- Battery devices no longer show « not heard » while Home Assistant still hears them (#4): Home Assistant passes on an advertisement only when its content changes, so a sensor sending the same reading looked silent after 15 minutes. A device is now « not heard » only once Home Assistant reports it gone (its own delay, learnt from the device's advertising interval), and the card asks Home Assistant again every minute when each device was last heard and which scanner hears it best, which also keeps « last seen » and **Heard by** up to date for devices sending the same data.
- A device gone for Home Assistant is off the range, and an address outside the registry that is gone is forgotten (no pile-up of rotating addresses with `show_unregistered`).

## 1.0.0 - 2026-11-29

### Features
- First release: a **Bluetooth Card** and a **Bluetooth Mini Card** (`custom:bluetooth-card`, `custom:bluetooth-mini-card`) for Home Assistant's Bluetooth integration.
- Animated 90 px banner: a Bluetooth scanner and its range rings linked to six devices, packets on the links and on a blue radio strip; connected, weak and lost links drawn apart; day and night, or `illustration: false` for a classic header.
- Devices tab, as on the Zigbee and Matter cards: status chips (scanners online, scanner offline, not heard, slots full), sub-tabs with counts (All, Scanners, Devices, Attention) and 56 px tiles for the scanners (connection slots, kind, unavailable) and the Bluetooth devices of the registry (signal, connected, weak, not heard), issues first, then Show all.
- Range tab, in place of a network map: the devices a scanner heard lately on a radar by signal strength, and the detail of a device (its scanner, and **Heard by** when more than one scanner heard it lately) with a link to its device page.
- Mini card with chips and a detail button that unfolds the full card.
- Options `sort`, `default_tab`, `columns`, `max_devices`, `weak_rssi`, `show_range`, `show_unregistered`, `exclude`, `exclude_scanners`, `show_title`, `show_subtitle`, `illustration`, `illustration_theme`, `zoom`, `language`; visual editors for both cards.
- 22 languages: en, fr, de, es, it, nl, pt, pl, sr, sr-Latn, ro, da, sv, bg, ru, uk, hu, sk, cs, sl, lv, el.
