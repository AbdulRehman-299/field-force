import React from "react";
import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export const PIN_COLORS = { Doctor: "#087F5B", Chemist: "#D9921A" };

function makePin(color) {
  return L.divIcon({
    className: "ff-pin",
    html: `<svg width="30" height="38" viewBox="0 0 30 38" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 2px 3px rgba(16,40,32,.3))">
      <path d="M15 37S2 23.5 2 14.5a13 13 0 0 1 26 0C28 23.5 15 37 15 37Z" fill="${color}" stroke="#fff" stroke-width="2"/>
      <circle cx="15" cy="14.5" r="5" fill="#fff"/></svg>`,
    iconSize: [30, 38],
    iconAnchor: [15, 37],
    popupAnchor: [0, -32],
  });
}

const doctorIcon = makePin(PIN_COLORS.Doctor);
const chemistIcon = makePin(PIN_COLORS.Chemist);

const LAHORE_CENTER = [31.5204, 74.3587];

export default function LahoreMap({ contacts = [], height = "480px", center = LAHORE_CENTER, zoom = 12 }) {
  const withCoords = contacts.filter((c) => c.latitude && c.longitude);

  return (
    <div style={{ height }} className="map-card">
      <MapContainer center={center} zoom={zoom} style={{ height: "100%", width: "100%" }}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {withCoords.map((c) => (
          <Marker key={c._id} position={[c.latitude, c.longitude]} icon={c.type === "Chemist" ? chemistIcon : doctorIcon}>
            <Popup>
              <div>
                <p className="pop-name">{c.name}</p>
                <p className="pop-sub">{c.specialty || c.type}</p>
                {c.clinicName && <p className="pop-sub">{c.clinicName}</p>}
                {c.territory && <span className="pop-tag">{c.territory}</span>}
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
