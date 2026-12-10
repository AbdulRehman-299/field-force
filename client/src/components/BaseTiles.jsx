import React, { useRef, useState } from "react";
import { TileLayer } from "react-leaflet";

// Esri World Street Map: English labels, no API key. If its tiles keep failing to load,
// fall back to the standard OpenStreetMap tiles (local-language labels) so the map never goes blank.
const ESRI = {
  url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
  attribution: "Tiles &copy; Esri &mdash; Source: Esri, HERE, Garmin, OpenStreetMap contributors",
};
const OSM = {
  url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution: "&copy; OpenStreetMap contributors",
};

export default function BaseTiles() {
  const [fallback, setFallback] = useState(false);
  const errors = useRef(0);
  const cfg = fallback ? OSM : ESRI;
  return (
    <TileLayer
      key={fallback ? "osm" : "esri"}
      url={cfg.url}
      attribution={cfg.attribution}
      maxZoom={19}
      eventHandlers={{ tileerror: () => { errors.current += 1; if (!fallback && errors.current >= 4) setFallback(true); } }}
    />
  );
}
