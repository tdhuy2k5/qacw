"use client";

import { Play } from "lucide-react";
import { useState } from "react";

function parseAspectRatioFromLabel(weightLabel?: string): string {
  const m = /(\d{1,3})\s*[x×*]\s*(\d{1,3})/i.exec(weightLabel ?? "");
  if (m) {
    const w = Number(m[1]);
    const h = Number(m[2]);
    if (w > 0 && h > 0) return `${w} / ${h}`;
  }
  return "26 / 21";
}

export function ProductGalleryIsland({
  productName,
  images,
  weightLabel,
  videoUrl,
  videoTitle,
}: {
  productName: string;
  images: string[];
  weightLabel?: string;
  videoUrl?: string | null;
  videoTitle?: string | null;
}) {
  const safeImages = images.length > 0 ? images : [];
  const cleanVideoUrl = videoUrl?.trim() || null;
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [showingVideo, setShowingVideo] = useState(false);
  const currentImg = safeImages[selectedIdx] ?? safeImages[0] ?? "";
  const aspectRatio = parseAspectRatioFromLabel(weightLabel);

  return (
    <section className="lg:col-span-6 space-y-4">
      <div
        style={{ aspectRatio: showingVideo ? "16 / 9" : aspectRatio }}
        className="w-full max-h-[540px] rounded bg-surface-container-low overflow-hidden border border-outline-variant/30"
      >
        {showingVideo && cleanVideoUrl ? (
          <video
            key={cleanVideoUrl}
            src={cleanVideoUrl}
            controls
            playsInline
            preload="metadata"
            poster={safeImages[0] || undefined}
            className="w-full h-full object-contain bg-black"
          />
        ) : (
          currentImg && (
            <img
              src={currentImg}
              alt={productName}
              className="w-full h-full object-cover"
            />
          )
        )}
      </div>

      {showingVideo && cleanVideoUrl && videoTitle && (
        <p className="text-xs text-on-surface-variant italic">
          {videoTitle}
        </p>
      )}

      {(safeImages.length > 1 || Boolean(cleanVideoUrl)) && (
        <div className="grid grid-cols-4 gap-3 mt-4">
          {safeImages.slice(0, cleanVideoUrl ? 3 : 4).map((img, idx) => {
            const active = !showingVideo && idx === selectedIdx;
            return (
              <button
                key={`${img}-${idx}`}
                type="button"
                onClick={() => {
                  setShowingVideo(false);
                  setSelectedIdx(idx);
                }}
                className={`aspect-square rounded overflow-hidden cursor-pointer transition-all ${
                  active
                    ? "border-2 border-primary p-0.5 bg-surface-container-lowest"
                    : "border border-outline-variant/30 hover:border-outline opacity-80 hover:opacity-100"
                }`}
              >
                <img
                  src={img}
                  alt={`${productName} - ảnh ${idx + 1}`}
                  className="w-full h-full object-cover"
                />
              </button>
            );
          })}

          {cleanVideoUrl && (
            <button
              type="button"
              onClick={() => setShowingVideo(true)}
              className={`aspect-square rounded overflow-hidden cursor-pointer transition-all relative flex flex-col items-center justify-center gap-1 bg-primary/95 text-surface-bright ${
                showingVideo
                  ? "border-2 border-secondary ring-2 ring-secondary/40"
                  : "border border-outline-variant/40 opacity-90 hover:opacity-100"
              }`}
              title={videoTitle || "Xem video thực tế"}
            >
              <Play className="w-6 h-6 fill-current" />
              <span className="text-[10px] font-medium uppercase tracking-wider px-1 text-center">
                Video thực tế
              </span>
            </button>
          )}
        </div>
      )}
    </section>
  );
}
