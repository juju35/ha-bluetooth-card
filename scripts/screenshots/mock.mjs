// Mock Bluetooth of a fictional home for the screenshots and the tests, on a fixed clock (NOW): the Bluetooth
// integration's websocket answers (scanner details and state, connection slots, advertisements), its config
// entries, and the device registry of the devices it hears.
export const NOW = Date.parse("2026-06-12T09:41:00+02:00");
const sec = (agoSec) => (NOW - agoSec * 1000) / 1000;

// The scanners: source, name, adapter, type, connectable, mode, [slots, free], maker (the proxy's own device).
const SCANNERS = [
  { source: "00:1A:7D:DA:71:13", name: "hci0 (00:1A:7D:DA:71:13)", adapter: "hci0", type: "usb", mode: "active", slots: [3, 3] },
  { source: "A8:42:E3:5C:10:4E", name: "Living room proxy", adapter: "A8:42:E3:5C:10:4E", type: "remote", mode: "active", slots: [3, 0], maker: "Espressif" },
  { source: "A8:42:E3:5C:22:90", name: "Garage proxy", adapter: "A8:42:E3:5C:22:90", type: "remote", mode: "active", slots: [3, 2], maker: "Espressif" },
  { source: "34:94:54:7A:0B:D2", name: "Kitchen Plus Plug", adapter: "34:94:54:7A:0B:D2", type: "remote", mode: "passive", connectable: false, maker: "Shelly" },
  // Offline unless `healthy`: known by its config entry only.
  { source: "A8:42:E3:5C:31:07", name: "Garden proxy", adapter: "A8:42:E3:5C:31:07", type: "remote", mode: "active", slots: [3, 3], maker: "Espressif", down: true },
];
const [HCI, LR, GAR, KIT, GDN] = SCANNERS.map((s) => s.source);

// The devices of the registry: id, name, maker, model, address, main entity, what each scanner hears ([source, rssi,
// seconds ago]; the best first), connected through (a source), and `stale` (last heard, in seconds, long ago).
const DEVICES = [
  { id: "dev_thermo", passive: true, name: "Bedroom thermometer", maker: "Xiaomi", model: "LYWSD03MMC", address: "A4:C1:38:5D:2E:91",
    entity: ["sensor.bedroom_thermometer_temperature", "21.4", { device_class: "temperature", unit_of_measurement: "°C" }], heard: [[LR, -58, 8], [HCI, -74, 40], [KIT, -81, 90]] },
  { id: "dev_lock", name: "Front door lock", maker: "Nuki", model: "Smart Lock 4.0", address: "54:D2:72:A1:0C:3F",
    entity: ["lock.front_door", "locked", {}], heard: [[LR, -64, 2], [GAR, -77, 30]], via: LR },
  { id: "dev_blinds", name: "Office blinds", maker: "SwitchBot", model: "Blind Tilt", address: "E2:5B:9A:44:17:C6",
    entity: ["cover.office_blinds", "open", { device_class: "blind" }], heard: [[GAR, -66, 3]], via: GAR },
  { id: "dev_brush", name: "Toothbrush", maker: "Oral-B", model: "iO Series 9", address: "60:4B:5A:2C:11:08",
    entity: ["sensor.toothbrush_state", "idle", {}], heard: [[HCI, -71, 60]] },
  { id: "dev_scale", passive: true, name: "Bathroom scale", maker: "Xiaomi", model: "Mi Body Composition Scale 2", address: "5C:CA:D3:70:4A:12",
    entity: ["sensor.bathroom_scale_mass", "71.2", { device_class: "weight", unit_of_measurement: "kg" }], heard: [[LR, -67, 140], [HCI, -79, 200]] },
  { id: "dev_tag", name: "Car key tag", maker: "Chipolo", model: "ONE", address: "D0:3E:7D:12:88:5A",
    entity: ["device_tracker.car_key_tag", "home", {}], heard: [[GAR, -88, 30]] },
  // Heard by the garden proxy a few minutes ago: on the local adapter (fallback) while it is offline.
  { id: "dev_plant", passive: true, name: "Plant sensor", maker: "Xiaomi", model: "Mi Flora", address: "C4:7C:8D:6A:3B:20",
    entity: ["sensor.plant_sensor_moisture", "34", { device_class: "moisture", unit_of_measurement: "%" }], heard: [[HCI, -89, 20], [GDN, -76, 200]], garden: [[GDN, -72, 20]] },
  { id: "dev_pool", passive: true, name: "Pool thermometer", maker: "Inkbird", model: "IBS-P01B", address: "49:42:08:00:66:1D",
    entity: ["sensor.pool_thermometer_temperature", "24.8", { device_class: "temperature", unit_of_measurement: "°C" }], heard: [[HCI, -91, 25], [GDN, -80, 180]], garden: [[GDN, -70, 15]] },
  { id: "dev_greenhouse", passive: true, name: "Greenhouse sensor", maker: "Govee", model: "H5075", address: "A4:C1:38:0F:72:44",
    entity: ["sensor.greenhouse_humidity", "68", { device_class: "humidity", unit_of_measurement: "%" }], heard: [[HCI, -87, 50], [GDN, -78, 170]], garden: [[GDN, -66, 10]] },
  // Not heard for 3 hours (unless `healthy`).
  { id: "dev_door", name: "Garage door sensor", maker: "SwitchBot", model: "Contact Sensor", address: "F1:22:83:4C:5D:6E",
    entity: ["binary_sensor.garage_door", "off", { device_class: "garage_door" }], heard: [[GAR, -83, 3 * 3600]], garden: [[GAR, -72, 40]] },
];
// Addresses heard that are not in the registry (neighbours' phones, tags…).
const STRANGERS = [
  ["7F:12:9A:3B:44:01", GAR, -92], ["4E:88:21:C0:9D:12", LR, -84], ["6A:01:FE:77:12:B3", HCI, -90], ["53:9C:2E:61:08:F4", KIT, -86],
];
// Two more connections through the living room proxy, to devices outside the registry.
const LR_EXTRA = ["7C:2F:80:11:AA:01", "7C:2F:80:11:AA:02"];

const ad = (address, source, rssi, ago, name = "") => ({
  address, name, rssi, source, connectable: true, time: sec(ago), tx_power: null, manufacturer_data: {}, service_data: {}, service_uuids: [], raw: null,
});

// The hass object of the cards: `healthy` brings the garden proxy back and the garage door sensor in range.
export const mockHass = ({ dark = false, healthy = false, admin = true } = {}) => {
  const states = {};
  const entities = {};
  const devices = {};
  for (const d of DEVICES) {
    devices[d.id] = {
      id: d.id, name: d.name, name_by_user: null, manufacturer: d.maker, model: d.model, sw_version: null,
      // A passive device of a Bluetooth integration (Xiaomi, Inkbird, Govee, BTHome…) carries the Bluetooth domain in
      // its identifiers, as Home Assistant's passive update processor registers it (#14, #15).
      connections: [["bluetooth", d.address]], identifiers: d.passive ? [["bluetooth", d.address]] : [], config_entries: [`entry_${d.id}`],
      via_device_id: null, area_id: null, disabled_by: null,
    };
    const [eid, value, attributes] = d.entity;
    // Gone for Home Assistant (unless `healthy`): its integration marks its entities unavailable too.
    const state = d.id === "dev_door" && !healthy ? "unavailable" : value;
    states[eid] = { entity_id: eid, state, attributes: { friendly_name: d.name, ...attributes }, last_changed: new Date(NOW - 600000).toISOString(), last_updated: new Date(NOW - 60000).toISOString() };
    entities[eid] = { entity_id: eid, device_id: d.id, platform: "mock", labels: [] };
  }
  // The local adapter's own device, as the Bluetooth integration registers it: its address as a Bluetooth connection,
  // no identifier, created by its config entry (#12) — the scanner, never one of the devices it hears.
  const local = SCANNERS.find((s) => s.type === "usb");
  devices.dev_hci0 = {
    id: "dev_hci0", name: local.name, name_by_user: null, manufacturer: "Cambridge Silicon Radio", model: "CSR8510 A10", sw_version: null,
    connections: [["bluetooth", local.source]], identifiers: [], config_entries: [`bt_${local.source.replace(/:/g, "").toLowerCase()}`],
    via_device_id: null, area_id: null, disabled_by: null,
  };
  // The proxies' own devices (ESPHome and Shelly), by their MAC connection.
  for (const s of SCANNERS)
    if (s.maker) {
      const id = `dev_${s.source.replace(/:/g, "").toLowerCase()}`;
      // ESPHome also lists the proxy's Bluetooth address (#12): the scanner, not a device it hears.
      const connections = s.maker === "Espressif" ? [["mac", s.source], ["bluetooth", s.source]] : [["mac", s.source]];
      devices[id] = { id, name: s.name, name_by_user: null, manufacturer: s.maker, model: s.maker === "Shelly" ? "Plus Plug S" : "ESP32 Bluetooth proxy", connections, identifiers: [], config_entries: [`esphome_${id}`], disabled_by: null };
    }
  const online = SCANNERS.filter((s) => healthy || !s.down);
  const entries = SCANNERS.map((s) => ({
    entry_id: `bt_${s.source.replace(/:/g, "").toLowerCase()}`, domain: "bluetooth", title: s.type === "usb" ? s.name : `${s.name} (${s.source})`, unique_id: s.source, state: "loaded", disabled_by: null,
  }));
  const details = online.map((s) => ({ source: s.source, name: s.name, adapter: s.adapter, connectable: s.connectable !== false, scanner_type: s.type }));
  const modes = online.map((s) => ({ source: s.source, adapter: s.adapter, current_mode: s.mode, requested_mode: s.mode }));
  const allocations = online
    .filter((s) => s.slots)
    .map((s) => ({
      // Healthy: one slot of the living room proxy free again.
      source: s.source, slots: s.slots[0], free: healthy && s.source === LR ? 1 : s.slots[1],
      allocated: [...DEVICES.filter((d) => d.via === s.source).map((d) => d.address), ...(s.source === LR ? LR_EXTRA.slice(0, healthy ? 1 : 2) : [])],
    }));
  // The advertisements: first what each scanner heard lately (oldest first, so that the best one is the last),
  // then, with the garden proxy online, what it hears now.
  const ads = [];
  for (const d of DEVICES) {
    const list = healthy && d.garden ? d.garden : d.heard;
    const hearings = [...list].sort((a, b) => b[2] - a[2]);
    for (const [src, rssi, ago] of hearings) ads.push(ad(d.address, src, rssi, ago, d.name.replace(/ /g, "-")));
  }
  for (const [address, src, rssi] of STRANGERS) ads.push(ad(address, src, rssi, 20));
  return {
    language: "en",
    locale: { language: "en", number_format: "language", time_format: "24" },
    themes: { darkMode: dark },
    user: { is_admin: admin, name: "Admin" },
    config: { components: ["bluetooth"], time_zone: "Europe/Paris" },
    states,
    entities,
    devices,
    callWS: async (msg) => {
      if (msg.type === "config_entries/get") return entries;
      throw { code: "not_supported", message: `${msg.type} not supported` };
    },
    connection: {
      subscribeMessage: async (cb, msg) => {
        if (msg.type === "bluetooth/subscribe_scanner_details") cb({ add: details });
        else if (msg.type === "bluetooth/subscribe_scanner_state") for (const m of modes) cb(m);
        else if (msg.type === "bluetooth/subscribe_connection_allocations") cb(allocations);
        else if (msg.type === "bluetooth/subscribe_advertisements") {
          cb({ add: ads });
          // The garage door sensor is gone for Home Assistant (unless `healthy`).
          if (!healthy) cb({ remove: [{ address: DEVICES.find((d) => d.id === "dev_door").address }] });
        }
        return () => {};
      },
    },
  };
};
