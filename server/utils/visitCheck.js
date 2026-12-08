import { distanceInMeters, VISIT_RADIUS_METERS } from "./geo.js";

// Decides whether a submitted visit is Verified or Flagged.
export function evaluateVisit({ latitude, longitude, contact, radius = VISIT_RADIUS_METERS }) {
  const lat = Number(latitude);
  const lng = Number(longitude);
  const hasGps = latitude !== null && latitude !== undefined && latitude !== "" && Number.isFinite(lat) && Number.isFinite(lng);
  const hasTarget = contact?.latitude != null && contact?.longitude != null;
  if (!hasGps) {
    return { hasGps: false, lat: null, lng: null, verification: "Flagged", distanceMeters: null, flagReason: "Location was not shared when the visit was submitted." };
  }
  if (!hasTarget) return { hasGps: true, lat, lng, verification: "Verified", distanceMeters: null, flagReason: "" };
  const distanceMeters = distanceInMeters(lat, lng, contact.latitude, contact.longitude);
  if (distanceMeters > radius) {
    return { hasGps: true, lat, lng, verification: "Flagged", distanceMeters, flagReason: `Submitted ${distanceMeters} m from the contact (limit ${radius} m).` };
  }
  return { hasGps: true, lat, lng, verification: "Verified", distanceMeters, flagReason: "" };
}
