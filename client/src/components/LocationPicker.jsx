import React, { useEffect, useState } from "react";
import RightClickCoords from "./RightClickCoords.jsx";
import { MapContainer, Marker, useMap, useMapEvents } from "react-leaflet";
import BaseTiles from "./BaseTiles.jsx";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Crosshair, Loader2, Search } from "lucide-react";

const pin = L.divIcon({
  className: "",
  html: `<svg width="30" height="38" viewBox="0 0 30 38" xmlns="http://www.w3.org/2000/svg"><path d="M15 37S2 23.5 2 14.5a13 13 0 0 1 26 0C28 23.5 15 37 15 37Z" fill="#087F5B" stroke="#fff" stroke-width="2"/><circle cx="15" cy="14.5" r="5" fill="#fff"/></svg>`,
  iconSize: [30, 38],
  iconAnchor: [15, 37],
});

function ClickToSet({ onPick }) {
  useMapEvents({ click: (e) => onPick(e.latlng.lat, e.latlng.lng) });
  return null;
}

function Recenter({ pos }) {
  const map = useMap();
  useEffect(() => {
    map.invalidateSize();
    if (pos) map.setView(pos, Math.max(map.getZoom(), 16));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos?.[0], pos?.[1]]);
  return null;
}

/** Pick a location by: map click, dragging the pin, searching a place name, or the device's current position. */
export default function LocationPicker({ lat, lng, onChange }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");

  const has = lat !== "" && lng !== "" && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng));
  const pos = has ? [Number(lat), Number(lng)] : null;
  const round = (n) => Number(n.toFixed(6));
  const set = (a, b) => onChange(round(a), round(b));

  function useMyLocation() {
    setMsg("");
    if (!navigator.geolocation) return setMsg("This browser does not support location.");
    setBusy("gps");
    navigator.geolocation.getCurrentPosition(
      (p) => { set(p.coords.latitude, p.coords.longitude); setBusy(""); },
      () => { setMsg("Could not get your location. Allow location access in the browser and try again."); setBusy(""); },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function search(e) {
    e?.preventDefault();
    if (!query.trim()) return;
    setMsg("");
    setBusy("search");
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&accept-language=en&limit=5&q=${encodeURIComponent(query)}`);
      const data = await r.json();
      setResults(data);
      if (data.length === 0) setMsg("No place found. Try a different name, or click on the map.");
    } catch {
      setMsg("Search needs an internet connection. You can still click on the map.");
    }
    setBusy("");
  }

  return (
    <div className="stack" style={{ gap: 10 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <div className="input-group search grow" style={{ flex: 1, minWidth: 180 }}>
          <Search className="lead" aria-hidden="true" />
          <input
            className="input"
            value={query}
            placeholder="Search a place, e.g. Hijaz Hospital Lahore"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") search(e); }}
            aria-label="Search a place"
          />
        </div>
        <button type="button" className="btn btn-neutral" onClick={search} disabled={busy === "search"}>
          {busy === "search" && <Loader2 className="spin" aria-hidden="true" />} Search
        </button>
        <button type="button" className="btn btn-primary" onClick={useMyLocation} disabled={busy === "gps"}>
          {busy === "gps" ? <Loader2 className="spin" aria-hidden="true" /> : <Crosshair aria-hidden="true" />} Use my current location
        </button>
      </div>

      {results.length > 0 && (
        <div className="stack" style={{ gap: 4 }}>
          {results.map((r) => (
            <button key={r.place_id} type="button" className="btn btn-neutral" style={{ justifyContent: "flex-start", textAlign: "left", height: "auto", padding: "8px 12px", whiteSpace: "normal" }}
              onClick={() => { set(Number(r.lat), Number(r.lon)); setResults([]); }}>
              {r.display_name}
            </button>
          ))}
        </div>
      )}
      {msg && <p className="hint" style={{ color: "var(--red-fg)" }}>{msg}</p>}

      <div style={{ height: 260, borderRadius: 12, overflow: "hidden", border: "1px solid var(--line, #d7e5df)" }}>
        <MapContainer center={pos || [31.5204, 74.3587]} zoom={pos ? 16 : 12} style={{ height: "100%", width: "100%" }}>
          <BaseTiles />
          <ClickToSet onPick={set} />
          <RightClickCoords onUse={set} />
          <Recenter pos={pos} />
          {pos && (
            <Marker position={pos} icon={pin} draggable eventHandlers={{ dragend: (e) => { const ll = e.target.getLatLng(); set(ll.lat, ll.lng); } }} />
          )}
        </MapContainer>
      </div>
      <p className="hint">Click on the map to place the pin, or drag the pin to adjust. Right-click anywhere on the map to see that spot's latitude and longitude.</p>
    </div>
  );
}
