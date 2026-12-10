import { localParts, hhmmToMinutes } from "./dates.js";

export const RED_STATUSES = new Set(["Late", "Wrong location", "Late + wrong location", "Missed", "Not punched in"]);

/** Status of one day for one representative. Pure function (unit tested). */
export function classifyDay({ record, isOff, onLeave, isToday, nowMinutes, lateAfterMinutes }) {
  if (record?.punchIn) {
    const late = !!record.late;
    const wrong = !!record.locationFlag;
    if (late && wrong) return "Late + wrong location";
    if (late) return "Late";
    if (wrong) return "Wrong location";
    return "On time";
  }
  if (onLeave) return "On leave";
  if (isOff) return "Off day";
  if (isToday) return nowMinutes > lateAfterMinutes ? "Not punched in" : "Pending";
  return "Missed";
}

function leaveKeys(leaves) {
  const set = new Set();
  for (const l of leaves) {
    const d = new Date(l.fromDate);
    const end = new Date(l.toDate).getTime();
    let guard = 0;
    while (d.getTime() <= end && guard++ < 400) {
      set.add(d.toISOString().slice(0, 10));
      d.setUTCDate(d.getUTCDate() + 1);
    }
  }
  return set;
}

/**
 * One entry per day of `month` up to today (never future days, never before `startFrom`).
 * records: Attendance docs of that user, leaves: approved LeaveRequests of that user.
 */
export function computeDays({ month, records, leaves, settings, now = new Date(), startFrom = "" }) {
  const offset = settings.utcOffsetMinutes ?? 300;
  const today = localParts(now, offset);
  const [y, m] = month.split("-").map(Number);
  const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const holidays = new Map((settings.holidays || []).map((h) => [h.date, h.name]));
  const onLeaveSet = leaveKeys(leaves);
  const byDate = new Map(records.map((r) => [r.date, r]));
  const lateAfterMinutes = hhmmToMinutes(settings.lateAfter);
  const days = [];
  for (let d = 1; d <= dim; d++) {
    const key = `${month}-${String(d).padStart(2, "0")}`;
    if (key > today.ymd) break;
    if (startFrom && key < startFrom) continue;
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const isOff = holidays.has(key) || (settings.weekendDays || []).includes(dow);
    const record = byDate.get(key) || null;
    const status = classifyDay({
      record,
      isOff,
      onLeave: onLeaveSet.has(key),
      isToday: key === today.ymd,
      nowMinutes: today.minutes,
      lateAfterMinutes,
    });
    days.push({
      date: key,
      dow,
      holidayName: holidays.get(key) || "",
      status,
      flagged: RED_STATUSES.has(status),
      punchIn: record?.punchIn || null,
      distanceMeters: record?.punchInDistanceMeters ?? null,
      flagReason: record?.flagReason || "",
    });
  }
  return days;
}

export function summarize(days) {
  const c = (f) => days.filter(f).length;
  return {
    present: c((d) => d.punchIn),
    onTime: c((d) => d.status === "On time"),
    late: c((d) => d.status === "Late" || d.status === "Late + wrong location"),
    wrongLocation: c((d) => d.status === "Wrong location" || d.status === "Late + wrong location"),
    missed: c((d) => d.status === "Missed" || d.status === "Not punched in"),
    leaveDays: c((d) => d.status === "On leave"),
    offDays: c((d) => d.status === "Off day"),
  };
}
