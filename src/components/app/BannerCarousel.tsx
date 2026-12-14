"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { BannerView } from "@/lib/banners";

const AUTO_ADVANCE_MS = 5000;

/** Admin ads on the app home: swipeable, auto-advancing (paused on touch, off with reduced motion), dots below. */
export function BannerCarousel({ banners, label }: { banners: BannerView[]; label: string }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const pausedRef = useRef(false);

  const goTo = (i: number) => {
    const track = trackRef.current;
    if (!track) return;
    track.scrollTo({ left: i * track.clientWidth, behavior: "smooth" });
  };

  useEffect(() => {
    if (banners.length < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => {
      if (pausedRef.current || document.hidden) return;
      const track = trackRef.current;
      if (!track) return;
      const current = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
      goTo((current + 1) % banners.length);
    }, AUTO_ADVANCE_MS);
    return () => clearInterval(timer);
  }, [banners.length]);

  const onScroll = () => {
    const track = trackRef.current;
    if (track) setIndex(Math.round(track.scrollLeft / Math.max(1, track.clientWidth)));
  };

  return (
    <section aria-roledescription="carousel" aria-label={label} className="space-y-2">
      <div
        ref={trackRef}
        onScroll={onScroll}
        onPointerDown={() => (pausedRef.current = true)}
        onFocus={() => (pausedRef.current = true)}
        className="flex snap-x snap-mandatory overflow-x-auto rounded-[1.75rem] shadow-lg [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {banners.map((b, i) => {
          const image = (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/api/banners/${b.id}/image?v=${b.version}`}
              alt={b.title ?? ""}
              width={1200}
              height={600}
              loading={i === 0 ? "eager" : "lazy"}
              className="aspect-[2/1] h-auto w-full object-cover"
            />
          );
          const slide = "relative block w-full shrink-0 snap-center bg-slate-200 dark:bg-slate-800";
          const caption = b.title && (
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-4 pb-3 pt-8 text-sm font-bold text-white">
              {b.title}
            </span>
          );
          const a11y = { role: "group", "aria-roledescription": "slide", "aria-label": `${i + 1} / ${banners.length}` } as const;
          if (!b.linkUrl) {
            return (
              <div key={b.id} className={slide} {...a11y}>
                {image}
                {caption}
              </div>
            );
          }
          return b.linkUrl.startsWith("/") ? (
            <Link key={b.id} href={b.linkUrl} className={slide} {...a11y}>
              {image}
              {caption}
            </Link>
          ) : (
            <a key={b.id} href={b.linkUrl} target="_blank" rel="noopener noreferrer sponsored" className={slide} {...a11y}>
              {image}
              {caption}
            </a>
          );
        })}
      </div>
      {banners.length > 1 && (
        <div className="flex justify-center gap-1">
          {banners.map((b, i) => (
            <button
              key={b.id}
              type="button"
              onClick={() => {
                pausedRef.current = true;
                goTo(i);
              }}
              aria-label={`${i + 1} / ${banners.length}`}
              aria-current={i === index}
              className="flex h-6 w-6 items-center justify-center"
            >
              <span className={`block h-2 rounded-full transition-all ${i === index ? "w-5 bg-blue-700 dark:bg-blue-300" : "w-2 bg-slate-300 dark:bg-slate-600"}`} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
