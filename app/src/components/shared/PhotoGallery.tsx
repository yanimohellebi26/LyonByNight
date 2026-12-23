"use client";

import { useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { X, ChevronLeft, ChevronRight } from "lucide-react";

interface PhotoGalleryProps {
  readonly photos: readonly string[];
  readonly alt: string;
}

export function PhotoGallery({ photos, alt }: PhotoGalleryProps) {
  const t = useTranslations("common");
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  if (photos.length <= 1) return null;

  return (
    <>
      {/* Thumbnail strip */}
      <div className="mb-8 flex gap-3 overflow-x-auto pb-2">
        {photos.map((photo, idx) => (
          <button
            key={idx}
            onClick={() => setLightboxIdx(idx)}
            className="relative h-28 w-40 shrink-0 overflow-hidden "
          >
            <Image
              src={photo}
              alt={`${alt} photo ${idx + 1}`}
              fill
              className="object-cover"
              sizes="160px"
              unoptimized
            />
          </button>
        ))}
      </div>

      {/* Lightbox overlay */}
      {lightboxIdx !== null && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-background/95"
          onClick={() => setLightboxIdx(null)}
        >
          {/* Close button */}
          <button
            onClick={() => setLightboxIdx(null)}
            className="absolute right-4 top-4 rounded-sm bg-primary p-2 text-primary-foreground"
            aria-label={t("close")}
          >
            <X className="h-6 w-6" />
          </button>

          {/* Previous */}
          {lightboxIdx > 0 && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                setLightboxIdx(lightboxIdx - 1);
              }}
              className="absolute left-4 rounded-sm bg-primary p-2 text-primary-foreground"
              aria-label={t("previous")}
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
          )}

          {/* Image */}
          <div
            className="relative h-[80vh] w-[90vw] max-w-4xl"
            onClick={(e) => e.stopPropagation()}
          >
            <Image
              src={photos[lightboxIdx]}
              alt={`${alt} photo ${lightboxIdx + 1}`}
              fill
              className="object-contain"
              sizes="90vw"
              unoptimized
              priority
            />
          </div>

          {/* Next */}
          {lightboxIdx < photos.length - 1 && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                setLightboxIdx(lightboxIdx + 1);
              }}
              className="absolute right-4 rounded-sm bg-primary p-2 text-primary-foreground"
              aria-label={t("next")}
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          )}

          {/* Counter */}
          <p className="absolute bottom-4 left-1/2 -translate-x-1/2 text-sm">
            {lightboxIdx + 1} / {photos.length}
          </p>
        </div>
      )}
    </>
  );
}
