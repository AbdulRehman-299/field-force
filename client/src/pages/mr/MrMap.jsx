import React from "react";
import { useQuery } from "@tanstack/react-query";
import { MapPin } from "lucide-react";
import { Marker, Popup } from "react-leaflet";
import L from "leaflet";
import api from "../../api/client.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { PageHeader } from "../../components/ui.jsx";
import LahoreMap, { PIN_COLORS } from "../../components/LahoreMap.jsx";

const contactPointIcon = L.divIcon({
  className: "",
  html: '<div style="width:22px;height:22px;border-radius:50%;background:#2563EB;border:3px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.45)"></div>',
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

export default function MrMap() {
  const { user } = useAuth();
  const { data: contacts = [] } = useQuery({ queryKey: ["contacts-all"], queryFn: async () => (await api.get("/contacts")).data });
  const { data: appSettings } = useQuery({ queryKey: ["settings"], queryFn: async () => (await api.get("/settings")).data });
  const areas = String(user?.territory || "").split(/[,&/;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
  const list = contacts.filter((c) => c.latitude != null && (areas.length === 0 || areas.includes(String(c.territory || "").trim().toLowerCase())));
  const doctors = list.filter((c) => c.type !== "Chemist").length;
  const chemists = list.length - doctors;

  return (
    <div className="page">
      <PageHeader title="My area map" subtitle={`Doctors and chemists in ${user?.territory || "your area"}. Right-click anywhere on the map to see its latitude and longitude.`} />
      <section className="card">
        <div className="card-head ruled">
          <div>
            <h2 className="card-title"><MapPin aria-hidden="true" /> Map</h2>
            <p className="card-sub">
              <span style={{ color: PIN_COLORS.Doctor }}>&#9679;</span> Doctors ({doctors}) &nbsp;
              <span style={{ color: PIN_COLORS.Chemist }}>&#9679;</span> Chemists ({chemists}) &nbsp;
              <span style={{ color: "#2563EB" }}>&#9679;</span> Punch-in contact point
            </p>
          </div>
        </div>
        <LahoreMap
          contacts={list}
          height="calc(100vh - 300px)"
          center={appSettings?.officeLatitude != null ? [appSettings.officeLatitude, appSettings.officeLongitude] : list[0] ? [list[0].latitude, list[0].longitude] : undefined}
          zoom={13}
          extra={appSettings?.officeLatitude != null ? (
            <Marker position={[appSettings.officeLatitude, appSettings.officeLongitude]} icon={contactPointIcon}>
              <Popup>{appSettings.officeName || "Contact point"} (punch-in location)</Popup>
            </Marker>
          ) : null}
        />
      </section>
    </div>
  );
}
