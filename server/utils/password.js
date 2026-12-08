// Password policy for new / changed passwords: at least 8 characters, with a letter and a digit.
export function validatePassword(pw) {
  const s = String(pw || "");
  if (s.length < 8) return "Password must be at least 8 characters.";
  if (!/[A-Za-z]/.test(s) || !/\d/.test(s)) return "Password must contain at least one letter and one number.";
  return null;
}
