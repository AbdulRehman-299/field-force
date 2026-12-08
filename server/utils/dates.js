// Inclusive number of calendar days between two dates (same day = 1).
export function inclusiveDays(from, to) {
  const a = new Date(from);
  const b = new Date(to);
  a.setHours(0, 0, 0, 0);
  b.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((b - a) / 86400000) + 1);
}

export function ymd(d) {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}

export function currentMonth() {
  return ymd(new Date()).slice(0, 7);
}

// Is a punch-in time later than the "HH:MM" cut-off (local server time)?
export function isLate(date, lateAfter = "10:00") {
  const [h, m] = String(lateAfter).split(":").map(Number);
  const d = new Date(date);
  return d.getHours() * 60 + d.getMinutes() > (h || 0) * 60 + (m || 0);
}
