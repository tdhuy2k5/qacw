"use client";

import { useState } from "react";
import { Play, X } from "lucide-react";

interface VideoCard {
  id: string;
  title: string;
  description: string;
  image: string;
  videoUrl?: string;
  duration: string;
}

const VIDEOS: VideoCard[] = [
  {
    id: "vid-pad-meo-den",
    title: "Test đổ nước & độ bám bàn của Pad Mèo đen NULLH2O 26×21 cm",
    description:
      "Thử nghiệm chống nước, chống bẩn và bo viền thực tế trên bề mặt vải mịn NULLH2O — lau khô nhanh, đế cao su bám chắc không xê dịch.",
    image: "/images/products/pad-meo-den.jpg",
    videoUrl: "/videos/products/pad-meo-den.mp4",
    duration: "Video thực tế",
  },
  {
    id: "vid-pad-corgi",
    title: "Trên tay các mẫu Pad Mini 26×21 cm, Pad Đen 18×22 cm & Pad Custom",
    description:
      "So sánh Pad Mèo đen, Pad Hổ cam, Pad Corgi (26×21 cm — 55.000 đ), Pad Đen (18×22 cm — 15.000 đ) và Pad Custom (20×20 & 24×20 cm).",
    image: "/images/products/pad-corgi.jpg",
    duration: "Giới thiệu",
  },
];

export function VideoShowcaseSection() {
  const [activeVideo, setActiveVideo] = useState<VideoCard | null>(null);

  return (
    <section
      id="video-showcase"
      className="py-20 lg:py-28 border-t border-outline-variant/30 bg-surface-container-low"
    >
      <div className="max-w-7xl mx-auto px-6 lg:px-12">
        <div className="max-w-xl mb-12">
          <h2 className="font-headline-lg text-2xl lg:text-3xl text-primary font-normal mb-2">
            Thước Phim Thực Tế
          </h2>
          <p className="font-body-md text-sm text-on-surface-variant font-light">
            Hình ảnh &amp; video thực tế độ chống nước, bo viền và kích cỡ các mẫu Pad chuột NULLH2O.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-12">
          {VIDEOS.map((vid) => (
            <button
              key={vid.id}
              type="button"
              onClick={() => setActiveVideo(vid)}
              className="group cursor-pointer text-left"
            >
              <div className="relative aspect-video w-full overflow-hidden rounded bg-primary-container border border-outline-variant/40 mb-4">
                <img
                  alt={vid.title}
                  src={vid.image}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-primary/20 flex items-center justify-center group-hover:bg-primary/10 transition-colors">
                  <div className="w-12 h-12 rounded-full bg-surface-bright/90 backdrop-blur text-primary flex items-center justify-center shadow-md">
                    <Play className="w-5 h-5 fill-current ml-0.5" />
                  </div>
                </div>
                <span className="absolute bottom-3 right-3 px-2 py-0.5 rounded bg-primary/80 text-surface-bright text-[11px] font-mono">
                  {vid.duration}
                </span>
              </div>
              <h3 className="font-headline-sm text-base text-primary font-normal group-hover:text-secondary transition-colors">
                {vid.title}
              </h3>
            </button>
          ))}
        </div>
      </div>

      {activeVideo && (
        <div className="fixed inset-0 z-50 bg-tertiary/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest max-w-2xl w-full rounded-lg filigree-gold-border overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-outline-variant/30 bg-surface-container-low">
              <h3 className="font-headline-sm text-lg text-primary">
                {activeVideo.title}
              </h3>
              <button
                type="button"
                onClick={() => setActiveVideo(null)}
                className="p-1 text-outline hover:text-primary cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              {activeVideo.videoUrl ? (
                <video
                  key={activeVideo.videoUrl}
                  src={activeVideo.videoUrl}
                  controls
                  autoPlay
                  playsInline
                  poster={activeVideo.image}
                  className="w-full aspect-video rounded bg-black border border-outline-variant/40"
                />
              ) : (
                <div className="relative aspect-video rounded overflow-hidden border border-outline-variant/40 bg-primary-container">
                  <img
                    src={activeVideo.image}
                    alt={activeVideo.title}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-primary/45 flex flex-col items-center justify-center text-surface-bright p-6 text-center">
                    <p className="text-xs uppercase tracking-widest text-secondary-fixed mb-2">
                      {activeVideo.duration}
                    </p>
                    <p className="text-sm max-w-md">{activeVideo.description}</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
