"use client";

import { useState } from "react";
import { useT } from "@/lib/client/i18n";
import { Mandala } from "@/components/motifs/Mandala";
import { IconChevronRight } from "@/components/motifs/Icons";
import { VIDEO_NAMES, videoEmbedUrl, videoPageUrl, videoPoster, videoUpright, type Video } from "./video";

function PlayMark({ className = "h-16 w-16" }: { className?: string }) {
  return (
    <span className={`relative grid place-items-center rounded-full bg-gradient-to-b from-gold-light to-gold text-bg-deeper shadow-xl ring-4 ring-white/25 ${className}`}>
      <svg viewBox="0 0 24 24" className="ml-1 h-1/2 w-1/2" aria-hidden="true">
        <path d="M7 4.5v15l12.5-7.5Z" fill="currentColor" />
      </svg>
    </span>
  );
}

/**
 * A chapter's video. YouTube and Vimeo play inside the app, but only after a
 * tap (nothing heavy loads on weak venue signal until a guest asks for it).
 * Instagram and Google Drive open in their own app as a tap-to-open card.
 */
export function StoryVideo({ video, title }: { video: Video; title: string }) {
  const { t } = useT();
  const [playing, setPlaying] = useState(false);
  const [posterOk, setPosterOk] = useState(true);
  const embed = videoEmbedUrl(video);
  const page = videoPageUrl(video);
  const poster = videoPoster(video);
  const upright = videoUpright(video);
  const name = VIDEO_NAMES[video.kind];

  if (!embed) {
    return (
      <a
        href={page}
        target="_blank"
        rel="noopener noreferrer"
        className="card-dark relative flex items-center gap-4 overflow-hidden p-5 active:scale-[0.98]"
      >
        <Mandala className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 text-gold-light/15 slow-spin" />
        <PlayMark className="h-14 w-14 flex-none" />
        <span className="relative min-w-0 flex-1">
          <span className="block font-display text-xl font-semibold text-primary-ink">{t("Watch on {service}", { service: name })}</span>
          <span className="block text-sm text-primary-ink/75">{t("Opens in {service}", { service: name })}</span>
        </span>
        <IconChevronRight className="relative h-5 w-5 flex-none text-gold-light" />
      </a>
    );
  }

  return (
    <div className={upright ? "mx-auto w-[66%]" : ""}>
      <div className={`story-frame relative overflow-hidden rounded-[18px] bg-bg-deeper ${upright ? "aspect-[9/16]" : "aspect-video"}`}>
        {playing ? (
          <iframe
            src={embed}
            title={title}
            className="absolute inset-0 h-full w-full"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <button onClick={() => setPlaying(true)} aria-label={t("Play video")} className="jaali absolute inset-0 grid place-items-center">
            {poster && posterOk ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={poster} alt="" loading="lazy" onError={() => setPosterOk(false)} className="absolute inset-0 h-full w-full object-cover" />
            ) : (
              <Mandala className="absolute h-40 w-40 text-gold-light/20 slow-spin" />
            )}
            <span className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-black/20" />
            <PlayMark />
            <span className="absolute inset-x-0 bottom-3 text-center font-royal text-[10px] tracking-[0.3em] text-white/90">{t("Play video")} · {name}</span>
          </button>
        )}
      </div>
      <a href={page} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm text-gold-deep underline-offset-2 hover:underline">
        {t("Open in {service}", { service: name })} <IconChevronRight className="h-3.5 w-3.5" />
      </a>
    </div>
  );
}
