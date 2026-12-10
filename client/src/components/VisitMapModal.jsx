import React from "react";
import { MapContainer, Marker, Popup } from "react-leaflet";
import BaseTiles from "./BaseTiles.jsx";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MapPin } from "lucide-react";
import Modal from "./Modal.jsx";
import RightClickCoords from "./RightClickCoords.jsx";
import { fmtDate, fmtTime } from "../utils/format.js";

function dot(color) {
  return L.divIcon({
    className: "",
    html: `<div style="width:20px;height:20px;border-radius:50%;background:${color};border:3px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.45)"></div>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });
}
const redDot = dot("#DC2626");
const blueDot = dot("#2563EB");

/** Two points only: red = contact's registered location, blue = where the rep submitted the report. */
export default function VisitMapModal({ open, onClose, log }) {
  if (!open || !log) return null;
  const contactPos = log.contact?.latitude != null && log.contact?.longitude != null ? [log.contact.latitude, log.contact.longitude] : null;
  const visitPos = log.latitude != null && log.longitude != null ? [log.latitude, log.longitude] : null;
  const center = contactPos || visitPos || [31.5204, 74.3587];
  const missing = [!contactPos && "This contact has no saved coordinates.", !visitPos && "The rep's location was not shared with this report."].filter(Boolean);

  return (
    <Modal open={open} onClose={onClose} title={`${log.contact?.name || "Visit"} — ${log.user?.name || ""}`} icon={MapPin}>
      <p className="hint" style={{ marginBottom: 10 }}>Submitted {fmtDate(log.visitDate)} at {fmtTime(log.visitDate)}</p>
      <div style={{ display: "flex", gap: 18, fontSize: 13, marginBottom: 10 }}>
        <span><span style={{ display: "inline-block", width: 10, height: 10, borderRadius: "50%", background: "#DC2626", marginRight: 6 }} />Doctor / chemist</span>
        <span><span style={{ display: "inline-block", width: 10, height: 10, borderRadius: "50%", background: "#2563EB", marginRight: 6 }} />Rep when submitting</span>
      </div>
      {missing.length > 0 && <div className="alert alert-info" style={{ marginBottom: 10 }}><span>{missing.join(" ")}</span></div>}
      <div style={{ height: 340, borderRadius: 12, overflow: "hidden" }}>
        <MapContainer center={center} zoom={16} style={{ height: "100%", width: "100%" }}>
          <BaseTiles />
          <RightClickCoords />
          {contactPos && <Marker position={contactPos} icon={redDot}><Popup>{log.contact?.name} (registered location)</Popup></Marker>}
          {visitPos && <Marker position={visitPos} icon={blueDot}><Popup>{log.user?.name} when submitting</Popup></Marker>}
        </MapContainer>
      </div>
      {log.distanceMeters != null && (
        <p style={{ marginTop: 10, fontSize: 14, color: log.verification === "Flagged" ? "var(--red-fg)" : "var(--text-2)" }}>
          {log.distanceMeters} m between the rep and the contact's registered location.
        </p>
      )}
    </Modal>
  );
}
