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

// Wall-clock parts in a fixed UTC offset (so results do not depend on the server's time zone).
export function localParts(date, offsetMinutes = 300) {
  const d = new Date(new Date(date).getTime() + offsetMinutes * 60000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return { ymd: `${y}-${m}-${day}`, minutes: d.getUTCHours() * 60 + d.getUTCMinutes(), dow: d.getUTCDay() };
}

export function hhmmToMinutes(s = "09:00") {
  const [h, m] = String(s).split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

// Is a punch-in time later than the "HH:MM" cut-off? Uses the given UTC offset (default Pakistan, UTC+5).
export function isLate(date, lateAfter = "09:00", offsetMinutes = 300) {
  return localParts(date, offsetMinutes).minutes > hhmmToMinutes(lateAfter);
}
