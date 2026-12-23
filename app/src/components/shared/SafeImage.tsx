"use client";

import { useCallback, useState } from "react";
import Image from "next/image";

interface SafeImageProps {
  readonly src: string | null | undefined;
  readonly alt: string;
  readonly sizes: string;
  readonly className?: string;
  readonly priority?: boolean;
  /** Shown when there is no picture, or when the remote one fails to load. */
  readonly fallback: React.ReactNode;
}

/**
 * Fills its (relative) parent with a remote picture. Venue and event pictures
 * are hotlinked, so any of them can disappear: the fallback then takes over
 * and the page never shows a broken image.
 */
export function SafeImage({ src, alt, sizes, className, priority, fallback }: SafeImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  // The picture may have failed before React attached onError.
  const check = useCallback(
    (img: HTMLImageElement | null) => {
      if (img?.complete && img.naturalWidth === 0 && src) setFailedSrc(src);
    },
    [src]
  );

  if (!src || failedSrc === src) return <>{fallback}</>;

  return (
    <Image
      ref={check}
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      className={className}
      priority={priority}
      unoptimized
      onError={() => setFailedSrc(src)}
    />
  );
}
