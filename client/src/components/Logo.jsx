import React from "react";

/** FieldForce leaf mark. `tone="light"` is for use on sea-green backgrounds. */
export default function Logo({ size = 40, tone = "brand", className = "" }) {
  const upper = tone === "light" ? "#ffffff" : "#42B99A";
  const lower = tone === "light" ? "rgba(255,255,255,0.62)" : "#087F5B";
  const vein = tone === "light" ? "#087F5B" : "#ffffff";
  return (
    <svg
      className={`brand-mark ${className}`}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
    >
      <path d="M8 41C6 23 21 8 43 6 28 18 17 29 8 41Z" fill={upper} />
      <path d="M8 41C17 29 28 18 43 6 45 25 33 42 8 41Z" fill={lower} />
      <path d="M8 41C17 29 28 18 43 6" stroke={vein} strokeWidth="1.6" strokeLinecap="round" />
      <path d="M21 27.500 27 28.500M27 20.500 32 22" stroke={vein} strokeWidth="1.3" strokeLinecap="round" opacity=".8" />
    </svg>
  );
}
