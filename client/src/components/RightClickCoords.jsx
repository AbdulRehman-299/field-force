import React, { useState } from "react";
import { Popup, useMapEvents } from "react-leaflet";

/**
 * Right-click (or long-press on a phone) anywhere on a map to see that spot's latitude and longitude.
 * Place inside a <MapContainer>. Pass onUse(lat, lng) to also offer a "Use this location" button.
 */
export default function RightClickCoords({ onUse }) {
  const [pt, setPt] = useState(null);
  const [copied, setCopied] = useState(false);
  useMapEvents({
    contextmenu(e) {
      setCopied(false);
      setPt(e.latlng);
    },
  });
  if (!pt) return null;
  const lat = pt.lat.toFixed(6);
  const lng = pt.lng.toFixed(6);
  async function copy() {
    try {
      await navigator.clipboard.writeText(`${lat}, ${lng}`);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return (
    <Popup position={pt} eventHandlers={{ remove: () => setPt(null) }}>
      <div className="ff-coords" style={{ minWidth: 170 }}>
        <p style={{ margin: "0 0 2px", fontWeight: 700 }}>Selected spot</p>
        <p style={{ margin: 0 }}>Latitude: <strong>{lat}</strong></p>
        <p style={{ margin: "0 0 8px" }}>Longitude: <strong>{lng}</strong></p>
        <div style={{ display: "flex", gap: 6 }}>
          <button type="button" className="btn btn-sm btn-neutral" onClick={copy}>{copied ? "Copied" : "Copy"}</button>
          {onUse && <button type="button" className="btn btn-sm btn-primary" onClick={() => { onUse(Number(lat), Number(lng)); setPt(null); }}>Use this location</button>}
        </div>
      </div>
    </Popup>
  );
}
