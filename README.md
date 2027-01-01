# ha-bluetooth-card

<!-- ha-marketplace:exclude-start -->
[![Marketplace](https://img.shields.io/badge/Marketplace-Custom-41BDF5.svg)](https://www.home-assistant.io/integrations/marketplace/)
[![HACS Validation](https://github.com/juju35/ha-bluetooth-card/actions/workflows/hacs.yml/badge.svg)](https://github.com/juju35/ha-bluetooth-card/actions/workflows/hacs.yml)
[![Validate](https://github.com/juju35/ha-bluetooth-card/actions/workflows/validate.yml/badge.svg)](https://github.com/juju35/ha-bluetooth-card/actions/workflows/validate.yml)
[![Lint](https://github.com/juju35/ha-bluetooth-card/actions/workflows/lint.yml/badge.svg)](https://github.com/juju35/ha-bluetooth-card/actions/workflows/lint.yml)
[![Release](https://img.shields.io/github/v/release/juju35/ha-bluetooth-card)](https://github.com/juju35/ha-bluetooth-card/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://github.com/juju35/ha-bluetooth-card/blob/main/LICENSE)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-FFDD00?logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/julienstep9)
<!-- ha-marketplace:exclude-end -->

<p align="center"><img src="https://raw.githubusercontent.com/juju35/ha-bluetooth-card/main/images/icon.svg" alt="Bluetooth Card" width="120"></p>

<p align="center">💛 <b>Free and open source.</b> Support my work with a coffee or a <a href="https://github.com/juju35/ha-bluetooth-card">star on GitHub ⭐</a><br>
<a href="https://buymeacoffee.com/julienstep9"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="36"></a></p>

<p align="center">
  <a href="https://www.bluetooth.com/"><img src="https://raw.githubusercontent.com/juju35/ha-bluetooth-card/main/images/bluetooth.svg" alt="Bluetooth" width="48"></a>
</p>

Your **Bluetooth** at a glance in Home Assistant: the local adapters and the Bluetooth proxies (ESPHome, Shelly…) that hear your devices, their connection slots, every device with its signal, and a **range view** that places the devices around each scanner — under an animated banner where a Bluetooth scanner talks to its devices.

The cards are built on top of Home Assistant's [Bluetooth integration](https://www.home-assistant.io/integrations/bluetooth/): add the card, and your scanners and Bluetooth devices are **found automatically**.

[![Open your Home Assistant instance and open a repository inside the Marketplace.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=juju35&repository=ha-bluetooth-card&category=plugin)

| Bluetooth Card | Bluetooth Mini Card |
|---|---|
| <picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/juju35/ha-bluetooth-card/main/screenshots/card-dark.png"><img src="https://raw.githubusercontent.com/juju35/ha-bluetooth-card/main/screenshots/card.png" alt="Bluetooth card" width="400"></picture> | <picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/juju35/ha-bluetooth-card/main/screenshots/mini-card-dark.png"><img src="https://raw.githubusercontent.com/juju35/ha-bluetooth-card/main/screenshots/mini-card.png" alt="Bluetooth mini card" width="380"></picture> |

## Features

- Two cards: a full **Bluetooth Card** and a compact **Bluetooth Mini Card**, of type `custom:bluetooth-card` and `custom:bluetooth-mini-card`
- An animated 90 px banner: a house section with a Bluetooth scanner at its centre, its range rings, and six devices linked to it (thermometer, watch, bulb, key tag, lock, door sensor), packets travelling along the links on a blue radio ground strip. A connected device has a thicker link; when devices hear weakly, a link turns amber and dashed; when a scanner is offline or a device is no longer heard, a device and its link turn red and the device blinks
- The Bluetooth badge takes the colour of the status: blue when healthy, amber when every connection slot of a scanner is taken, red when a scanner is offline or a registered device is no longer heard, grey without any scanner. The status pill says the same (« Healthy », « Slots full », « 2 issues »)
- Two tabs under the banner, as on the Zigbee and Matter cards: **Devices** and **Range** (the range view takes the place of a network map)
- Status chips under the tabs: **4 / 5 online**, **1 scanner offline** and **1 not heard** (red), **Slots full** (amber)
- **Devices**: sub-tabs with their counts — **All**, **Scanners**, **Devices**, **Attention** — and one 56 px tile per scanner and per device, two per row, issues first. A scanner tile shows its connection slots (« 3 / 3 slots ») or its kind (« Shelly proxy »), « Unavailable » in red when offline; a device tile its signal (« −64 dBm », « Connected · −64 dBm »), « Weak signal · −88 dBm » in amber, « not heard for 3 h » in red, with signal bars. The first tiles, then **Show all**. A scanner opens its range, a device its detail
- **Range**: the devices a scanner heard lately, placed on a radar by their signal (closer is stronger), connected ones linked to the centre, weak ones in red; a pill per scanner switches the view, and an offline proxy shows the devices it heard, now on another scanner. A click on a device shows its detail: model, connection, last seen, and, when more than one scanner heard it lately, **Heard by** with each scanner's signal — and a button to its device page
- Mini card: the same banner with the status pill, the scanners and devices counts (« 4/5 scanners », « 9/10 devices ») and the issues as chips, and a detail button at the top right that unfolds the full card; a click anywhere outside the card folds it back
- Night banner with the dark theme of Home Assistant (a light theme keeps the day banner after sunset), or forced with `illustration_theme`; `illustration: false` for a classic header with a round icon
- Visual editor for both cards; options left at their default are kept out of the YAML
- Light and dark themes, `prefers-reduced-motion` honoured (everything stays still)
- English, French, German, Spanish, Serbian (Cyrillic and Latin), Italian, Dutch, European Portuguese, Polish, Romanian, Danish, Swedish, Bulgarian, Russian, Ukrainian, Hungarian, Slovak, Czech, Slovenian, Latvian and Greek
- Single file, no external dependency: the banner, the radar and the icons are drawn in SVG

## Supported integrations

| Integration | What the cards show |
|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-bluetooth-card/main/images/bluetooth.svg" alt="" width="20"> [Bluetooth](https://www.home-assistant.io/integrations/bluetooth/) | The scanners (`bluetooth/subscribe_scanner_details`, `bluetooth/subscribe_scanner_state`), their connection slots (`bluetooth/subscribe_connection_allocations`) and the advertisements they hear (`bluetooth/subscribe_advertisements`); the Bluetooth config entries name the scanners that are offline |
| [ESPHome](https://www.home-assistant.io/integrations/esphome/) | Its [Bluetooth proxies](https://esphome.io/components/bluetooth_proxy.html), shown as « ESPHome proxy » scanners |
| [Shelly](https://www.home-assistant.io/integrations/shelly/) | Shelly devices used as Bluetooth scanners, shown as « Shelly proxy » |

Every other remote scanner is shown as a « Bluetooth proxy »; the devices are those of any integration whose device carries a Bluetooth address (Xiaomi BLE, SwitchBot, Govee, Oral-B, Nuki…).

## Prerequisites

- Home Assistant 2025.10 or later
- The [Bluetooth integration](https://www.home-assistant.io/integrations/bluetooth/) with at least one adapter or proxy
- An **administrator** account: Home Assistant's Bluetooth websocket API is for administrators only; other users see a notice instead of the card

<!-- ha-marketplace:exclude-start -->
## Installation

### Via the Marketplace (recommended)

Click the button below to add the repository directly:

[![Add to the Marketplace](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=juju35&repository=ha-bluetooth-card&category=plugin)

Then click **Install**, and reload your browser when the Marketplace asks you to.

Or manually:

1. Open **Settings → Marketplace → Add from link** (top right; this needs a GitHub account connected)
2. Add `https://github.com/juju35/ha-bluetooth-card` — Category: **Dashboard** (Lovelace)
3. Open **Bluetooth Card** and click **Install**
4. Clear your browser cache and refresh

The Marketplace registers the dashboard resource for you (`/local/community/ha-bluetooth-card/bluetooth-card.js`); the single file provides both cards.

### Manual

1. Download `bluetooth-card.js` and the `bluetooth-card.i18n.*.js` translation files from the [latest release](https://github.com/juju35/ha-bluetooth-card/releases/latest)
2. Copy them all to `/config/www/` (without the translation files, the cards show in English)
3. Go to **Settings → Dashboards → ⋮ → Resources** → Add resource:
   - URL: `/local/bluetooth-card.js`
   - Type: **JavaScript Module**
4. Clear your browser cache and refresh
<!-- ha-marketplace:exclude-end -->

## Configuration

### Visual editor

Edit a dashboard, click **Add card** and search for **Bluetooth Card** or **Bluetooth Mini Card**. The scanners and devices are found by themselves; set the title, the sort order, the opening tab, the columns, the number of tiles shown, the weak signal threshold, the banner theme, the parts to show and the language. The preview updates live, and options left at their default are kept out of the generated YAML. The mini card's editor also has the full card's options, used by its unfolded view. Only `exclude` and `exclude_scanners`, lists, are set in YAML.

### Minimal

```yaml
type: custom:bluetooth-card
```

```yaml
type: custom:bluetooth-mini-card
```

### Full options

```yaml
type: custom:bluetooth-card
title: Bluetooth
show_title: true
show_subtitle: true
sort: status
default_tab: devices
columns: 2
max_devices: 12
weak_rssi: -85
sleepy_timeout: 24
offline_grace_hours: 48
show_range: true
show_unregistered: false
illustration: true
illustration_theme: auto
exclude:
  - Toothbrush
exclude_scanners:
  - Garage proxy
language: en
```

```yaml
type: custom:bluetooth-mini-card
title: Bluetooth
zoom: true
```

### Options reference

| Option | Card | Default | Description |
|---|---|---|---|
| `title` | both | `Bluetooth` | Card title (the banner's name; the mini card's title) |
| `show_title` | both | `true` | Show the title in the header; the status pill stays |
| `show_subtitle` | both | `true` | Show the stats line under the title (adapters, proxies, devices) |
| `sort` | both | `status` | Order of the tiles: `status` (issues first, scanners and devices together), `signal` (scanners, then the devices strongest first) or `name` |
| `default_tab` | both | `devices` | The tab the card opens on: `devices` or `range` |
| `columns` | both | `2` | Tiles per row (1 to 4); a card narrower than 390 px shows one per row |
| `max_devices` | both | `12` | Tiles shown before **Show all** |
| `weak_rssi` | both | `-85` | A device heard below this signal (dBm) is weak (amber tile, red on the radar) |
| `sleepy_timeout` | both | `24` | Hours a sleepy battery device (Shelly BLU, BTHome…) may go unheard by the Bluetooth stack, its entities still available, before it is « not heard » (see [Devices](#devices)) |
| `offline_grace_hours` | both | `0` | Hours after a device was last heard during which, once « not heard », it stays amber (« Recently offline ») and is not counted as an issue: useful for devices switched off for a while. `sleepy_timeout` comes first, for a device whose entities are still available: a grace period shorter than it changes nothing for such a device. `0` reports it at once; never applied to a scanner |
| `show_range` | both | `true` | The **Range** tab; `false` keeps the devices alone, without tabs |
| `show_unregistered` | both | `false` | Also list the addresses heard that are not in the device registry (phones, neighbours' tags…) |
| `illustration` | both | `true` | The animated banner as header; `false` for a classic header with a round icon |
| `animations` | both | `true` | The animations and the transitions: `false` stops everything that moves in this card, as the reduced motion setting of the system does for all of them |
| `illustration_theme` | both | `auto` | `auto` (follows the Home Assistant theme: night with a dark theme, day with a light theme), `day` or `night` |
| `exclude` | both | — | **YAML only.** Devices left out: a list of names, Bluetooth addresses or device ids |
| `exclude_scanners` | both | — | **YAML only.** Scanners left out: a list of names or addresses |
| `zoom` | mini | `true` | Detail button at the top right: unfolds the full card and back (`false` removes it). The full card's options above apply to the unfolded view and are also set in the mini card's visual editor |
| `language` | both | Auto | Force language: `en`, `fr`, `de`, `es`, `sr`, `sr-Latn`, `it`, `nl`, `pt`, `pl`, `ro`, `da`, `sv`, `bg`, `ru`, `uk`, `hu`, `sk`, `cs`, `sl`, `lv` or `el` (auto-detects from HA settings) |

## Screenshots

### Animations

The links from the scanner to its devices flow, the scanner pings, and the packets slide along the strip, in a 6-second loop. With `prefers-reduced-motion`, everything stays still.

Everything heard:

| Light | Dark |
|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-bluetooth-card/main/screenshots/banner.gif" alt="banner animation" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-bluetooth-card/main/screenshots/banner-dark.gif" alt="banner animation, dark theme" width="400"> |

A proxy offline and a device not heard — a device and its link turn red and blink, a weak link turns amber:

| Light | Dark |
|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-bluetooth-card/main/screenshots/banner-issues.gif" alt="banner animation with issues" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-bluetooth-card/main/screenshots/banner-issues-dark.gif" alt="banner animation with issues, dark theme" width="400"> |

### Bluetooth Card

Devices — a proxy offline, a device not heard, weak devices, every slot of a proxy taken; issues first:

| Light | Dark |
|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-bluetooth-card/main/screenshots/card.png" alt="Bluetooth card" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-bluetooth-card/main/screenshots/card-dark.png" alt="Bluetooth card, dark theme" width="400"> |

Every scanner online, every device heard:

| Light | Dark |
|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-bluetooth-card/main/screenshots/card-healthy.png" alt="healthy Bluetooth" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-bluetooth-card/main/screenshots/card-healthy-dark.png" alt="healthy Bluetooth, dark theme" width="400"> |

Range — the devices around the living room proxy, the front door lock selected (Heard by):

| Light | Dark |
|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-bluetooth-card/main/screenshots/card-range.png" alt="range tab" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-bluetooth-card/main/screenshots/card-range-dark.png" alt="range tab, dark theme" width="400"> |

Range of the offline proxy — the devices it heard, now on the local adapter:

| Light | Dark |
|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-bluetooth-card/main/screenshots/card-range-offline.png" alt="range of an offline proxy" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-bluetooth-card/main/screenshots/card-range-offline-dark.png" alt="range of an offline proxy, dark theme" width="400"> |

Classic header (`illustration: false`):

| Light | Dark |
|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-bluetooth-card/main/screenshots/card-classic.png" alt="classic header" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-bluetooth-card/main/screenshots/card-classic-dark.png" alt="classic header, dark theme" width="400"> |

### Bluetooth Mini Card

| Light | Dark |
|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-bluetooth-card/main/screenshots/mini-card.png" alt="mini card with issues" width="380"> | <img src="https://raw.githubusercontent.com/juju35/ha-bluetooth-card/main/screenshots/mini-card-dark.png" alt="mini card with issues, dark theme" width="380"> |
| <img src="https://raw.githubusercontent.com/juju35/ha-bluetooth-card/main/screenshots/mini-card-healthy.png" alt="healthy mini card" width="380"> | <img src="https://raw.githubusercontent.com/juju35/ha-bluetooth-card/main/screenshots/mini-card-healthy-dark.png" alt="healthy mini card, dark theme" width="380"> |

Unfolded with its detail button (top right; click it again or anywhere outside the card to go back):

| Light | Dark |
|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-bluetooth-card/main/screenshots/mini-card-zoom.png" alt="mini card unfolded" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-bluetooth-card/main/screenshots/mini-card-zoom-dark.png" alt="mini card unfolded, dark theme" width="400"> |

## How it works

### Scanners

The cards subscribe to the Bluetooth integration's websocket API once for the page, whatever the number of cards: the scanners that are online report their details (name, adapter, kind) and their scanning mode, the connectable ones their connection slots and the addresses they hold. The Bluetooth config entries list every scanner, so a proxy that went offline stays on the card, in red. A proxy is named « ESPHome » or « Shelly » from the maker of its own device in the registry.

### Devices

A device is a device of the registry with a Bluetooth connection (its address). Its signal and scanner are those of the last advertisement Home Assistant took for it — Home Assistant keeps the scanner that hears it best. **Heard by** lists every scanner that delivered an advertisement of the device in the last 5 minutes, strongest first. Home Assistant passes on the advertisements of the scanner that hears a device best, so a second scanner shows up when the device moves between two of them (a device between two proxies) — the card asks Home Assistant every minute which scanner hears each device best; with a single scanner, the detail names it on its line and Heard by is left out. A device is « not heard » once Home Assistant itself no longer hears it (its own delay, learnt from how often the device advertises — 15 minutes at most for a device that only advertises) **and** it is not quiet. A sleepy battery device (Shelly BLU, BTHome…) advertises only on an event or every few minutes, so Home Assistant's Bluetooth stack drops it between two advertisements while its integration keeps it available — BTHome never marks a sleepy device's entities unavailable, even when its battery is dead. Such a device is quiet while its entities are not all unavailable **and** it was last heard within `sleepy_timeout` hours (24 by default): the card shows it « last seen 12 min ago », off the range, not as an issue. Past that delay, or with all its entities unavailable (or none), it is « not heard ». The time it was last heard is its last advertisement, else the last update of its entities. Only the entities that follow the radio count: events, buttons and updates (always available) are left out, and so are the entities another integration attaches to the device (Battery Notes, a template) — only those of its own integration (BTHome, Shelly, Xiaomi BLE…) are kept. As Home Assistant passes on an advertisement only when its content changes, the card asks it again every minute when each device was last heard, so a sensor sending the same reading stays heard; one heard lately by a scanner that is now offline, and now by another, is « on fallback ». « Connected » means a scanner holds a connection to it.

### Range

The radar puts the scanner at its centre and each device it heard lately at a distance from its signal (−45 dBm near the centre, −90 dBm near the edge), at an angle of its own that stays the same from one update to the next. It shows signal strength, not a map of the home.

### Narrow cards

The full card fits down to 8 columns of a sections view (about 208 px on a phone), the mini card down to 6 columns (about 156 px). Under 390 px the tiles go one per row; under 300 px the banner keeps its sky and strip for its texts, without the scene. In a container sized by its content, the cards take a width of 400 px instead of collapsing.

## Development

```bash
npm install
npm run build        # bundles src/ into dist/bluetooth-card.js and stamps the version of package.json
npm run check        # builds and checks the bundle (run in CI)
npm test             # unit tests, and the browser layout tests (Chromium through Playwright)
npm run screenshots  # renders the cards with mock data (scripts/screenshots/mock.mjs) into screenshots/, and the animation GIFs (needs ffmpeg)
```

The source is split into ES modules under `src/` (entry `src/index.js`); `npm run build` assembles them (`scripts/bundle.mjs`) into the single file the Marketplace serves.

`dist/` is not committed: `npm run build` creates it locally, CI builds it on every push, and the release workflow attaches the built file to the release, which is where the Marketplace installs it from. The **Screenshots** workflow renders the captures again on every pull request that changes the sources and commits them to its branch.

### Releasing

A release is started by hand only (`gh workflow run release.yml`) and publishes the version of `main` when it has no tag yet: bump `version` in `package.json` (and `package-lock.json`) and add a `## <version>` section at the top of [CHANGELOG.md](https://github.com/juju35/ha-bluetooth-card/blob/main/CHANGELOG.md) in the same pull request. The **Release** workflow builds the card, creates the tag and the GitHub release with the changelog sections as notes, and attaches `bluetooth-card.js` and its translation files.

## Translations

The cards auto-detect the language from your Home Assistant settings. Currently supported:

| Language | Code |
|---|---|
| English | `en` |
| Français | `fr` |
| Deutsch | `de` |
| Español | `es` |
| Српски (Serbian, Cyrillic) | `sr` |
| Srpski (Serbian, Latin) | `sr-Latn` |
| Italiano | `it` |
| Nederlands | `nl` |
| Português (Portugal) | `pt` |
| Polski | `pl` |
| Română | `ro` |
| Dansk | `da` |
| Svenska | `sv` |
| Български | `bg` |
| Русский | `ru` |
| Українська | `uk` |
| Magyar | `hu` |
| Slovenčina | `sk` |
| Čeština | `cs` |
| Slovenščina | `sl` |
| Latviešu | `lv` |
| Ελληνικά | `el` |

Contributions for additional languages are welcome!

## Contributing

Issues and pull requests are welcome: bug reports with your card configuration and a browser console extract, ideas, and translation fixes. Before opening a pull request, run `npm test` and `npm run check`; the screenshots are rendered by the CI on the pull request.

## Credits

Data from Home Assistant's [Bluetooth integration](https://www.home-assistant.io/integrations/bluetooth/) and [habluetooth](https://github.com/Bluetooth-Devices/habluetooth). The Bluetooth word mark and logos are registered trademarks of Bluetooth SIG, Inc.; this project is not affiliated with it. The devices, scanners and addresses of the screenshots are fictional.

## License

[MIT](https://github.com/juju35/ha-bluetooth-card/blob/main/LICENSE)

## Support

If you find this project useful, you can support its development:

<a href="https://buymeacoffee.com/julienstep9"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="50"></a>
