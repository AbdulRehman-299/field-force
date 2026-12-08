import crypto from "crypto";

// Reversible encryption so an Admin can see an account's current password.
// The login check still uses the bcrypt hash; this copy is only for Admin display.
function key() {
  return crypto.createHash("sha256").update(String(process.env.JWT_SECRET || "fieldforce")).digest();
}

export function encryptSecret(plain) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(String(plain), "utf8"), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString("base64")).join(".");
}

export function decryptSecret(blob) {
  try {
    if (!blob) return null;
    const [iv, tag, enc] = blob.split(".").map((p) => Buffer.from(p, "base64"));
    const d = crypto.createDecipheriv("aes-256-gcm", key(), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(enc), d.final()]).toString("utf8");
  } catch {
    return null; // e.g. JWT_SECRET changed
  }
}
