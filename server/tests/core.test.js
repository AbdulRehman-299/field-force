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
