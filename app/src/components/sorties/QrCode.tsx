"use client";

import { useMemo } from "react";
import { encode } from "uqr";

/** Drawn in the browser: the address is sent nowhere. Always dark on light, which every camera reads. */
export function QrCode({ text, label, className = "" }: { readonly text: string; readonly label: string; readonly className?: string }) {
  const { size, path } = useMemo(() => {
    const { data, size } = encode(text, { ecc: "M", border: 3 });
    const path = data.flatMap((row, y) => row.flatMap((on, x) => (on ? [`M${x} ${y}h1v1h-1z`] : []))).join("");
    return { size, path };
  }, [text]);

  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges" className={className}>
      <path d={`M0 0h${size}v${size}H0z`} fill="#F6F7F6" />
      <path d={path} fill="#18226F" />
    </svg>
  );
}
