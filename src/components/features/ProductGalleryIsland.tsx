"use client";

import { useState } from "react";

export function ProductGalleryIsland({
  productName,
  images,
}: {
  productName: string;
  images: string[];
}) {
  const safeImages = images.length > 0 ? images : [];
  const [selectedIdx, setSelectedIdx] = useState(0);
  const currentImg = safeImages[selectedIdx] ?? safeImages[0] ?? "";

  return (
    <section className="lg:col-span-6 space-y-4">
      <div className="aspect-square w-full rounded bg-surface-container-low overflow-hidden border border-outline-variant/30">
        {currentImg && (
          <img
            src={currentImg}
            alt={productName}
            className="w-full h-full object-cover"
          />
        )}
      </div>

      {safeImages.length > 1 && (
        <div className="grid grid-cols-4 gap-3 mt-4">
          {safeImages.slice(0, 4).map((img, idx) => {
            const active = idx === selectedIdx;
            return (
              <button
                key={`${img}-${idx}`}
                type="button"
                onClick={() => setSelectedIdx(idx)}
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
        </div>
      )}
    </section>
  );
}
