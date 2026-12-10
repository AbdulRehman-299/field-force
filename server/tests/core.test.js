import test from "node:test";
import assert from "node:assert/strict";
import { distanceInMeters } from "../utils/geo.js";
import { encryptSecret, decryptSecret } from "../utils/secret.js";
import { validatePassword } from "../utils/password.js";
import { evaluateVisit } from "../utils/visitCheck.js";
import { inclusiveDays, isLate } from "../utils/dates.js";

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret";

test("distance: same point is zero, ~111 km per degree latitude", () => {
  assert.equal(distanceInMeters(31.5, 74.3, 31.5, 74.3), 0);
  const d = distanceInMeters(0, 0, 1, 0);
  assert.ok(d > 110000 && d < 112000);
});

test("secret round trip", () => {
  assert.equal(decryptSecret(encryptSecret("password123")), "password123");
});

test("password policy", () => {
  assert.ok(validatePassword("short1"));
  assert.ok(validatePassword("onlyletters"));
  assert.ok(validatePassword("12345678"));
  assert.equal(validatePassword("goodpass1"), null);
});

test("visit verification", () => {
  const contact = { latitude: 31.5, longitude: 74.3 };
  assert.equal(evaluateVisit({ latitude: 31.5, longitude: 74.3, contact }).verification, "Verified");
  assert.equal(evaluateVisit({ latitude: 31.6, longitude: 74.3, contact }).verification, "Flagged");
  assert.equal(evaluateVisit({ latitude: null, longitude: null, contact }).verification, "Flagged");
  assert.equal(evaluateVisit({ latitude: 10, longitude: 10, contact: {} }).verification, "Verified");
});

test("leave days and late marking", () => {
  assert.equal(inclusiveDays("2026-03-01", "2026-03-01"), 1);
  assert.equal(inclusiveDays("2026-03-01", "2026-03-05"), 5);
  assert.equal(isLate(new Date(2026, 0, 1, 10, 30), "10:00"), true);
  assert.equal(isLate(new Date(2026, 0, 1, 9, 59), "10:00"), false);
});

import { classifyDay, computeDays, summarize } from "../utils/attendanceStatus.js";
import { pct } from "../utils/sales.js";

test("late check uses Pakistan time regardless of server zone", () => {
  // 03:59 UTC = 08:59 PKT (on time), 04:01 UTC = 09:01 PKT (late)
  assert.equal(isLate(new Date("2026-12-09T03:59:00Z"), "09:00", 300), false);
  assert.equal(isLate(new Date("2026-12-09T04:01:00Z"), "09:00", 300), true);
});

test("attendance day classification", () => {
  const base = { isOff: false, onLeave: false, isToday: false, nowMinutes: 600, lateAfterMinutes: 540 };
  assert.equal(classifyDay({ ...base, record: { punchIn: new Date(), late: false, locationFlag: false } }), "On time");
  assert.equal(classifyDay({ ...base, record: { punchIn: new Date(), late: true, locationFlag: false } }), "Late");
  assert.equal(classifyDay({ ...base, record: { punchIn: new Date(), late: false, locationFlag: true } }), "Wrong location");
  assert.equal(classifyDay({ ...base, record: { punchIn: new Date(), late: true, locationFlag: true } }), "Late + wrong location");
  assert.equal(classifyDay({ ...base, record: null }), "Missed");
  assert.equal(classifyDay({ ...base, record: null, isToday: true, nowMinutes: 500 }), "Pending");
  assert.equal(classifyDay({ ...base, record: null, isToday: true, nowMinutes: 600 }), "Not punched in");
  assert.equal(classifyDay({ ...base, record: null, onLeave: true }), "On leave");
  assert.equal(classifyDay({ ...base, record: null, isOff: true }), "Off day");
});

test("month days: missed days are kept, future days and pre-joining days are skipped", () => {
  const settings = { utcOffsetMinutes: 300, lateAfter: "09:00", weekendDays: [0], holidays: [] };
  const now = new Date("2026-12-09T10:00:00Z"); // 15:00 PKT on Wed 9 Dec
  const records = [{ date: "2026-12-07", punchIn: new Date(), late: false, locationFlag: false }];
  const days = computeDays({ month: "2026-12", records, leaves: [], settings, now, startFrom: "2026-12-05" });
  assert.deepEqual(days.map((d) => d.date), ["2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09"]);
  const byDate = Object.fromEntries(days.map((d) => [d.date, d.status]));
  assert.equal(byDate["2026-12-06"], "Off day"); // Sunday
  assert.equal(byDate["2026-12-07"], "On time");
  assert.equal(byDate["2026-12-08"], "Missed");
  assert.equal(byDate["2026-12-09"], "Not punched in");
  assert.equal(summarize(days).missed, 3);
});

test("percentage helper", () => {
  assert.equal(pct(50, 200), 25);
  assert.equal(pct(10, 0), null);
});
