import { IconCamera, IconHeart, IconHome, IconRing, IconSparkle, IconTravel } from "@/components/motifs/Icons";
import type { ChapterIcon as Kind } from "./types";

type P = { className?: string };
const svg = (children: React.ReactNode) =>
  function Drawn({ className = "h-6 w-6" }: P) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
        {children}
      </svg>
    );
  };

/** A cup of chai with steam: the first date. */
const IconCup = svg(<><path d="M5 10h11v4.5A4.5 4.5 0 0 1 11.5 19h-2A4.5 4.5 0 0 1 5 14.5Z" /><path d="M16 11.5h1.5a2 2 0 0 1 0 4H16M8.5 3.5c-.8 1 .8 2-.2 3.2M12 3.5c-.8 1 .8 2-.2 3.2M4 21h13" /></>);
/** Two notes: the song that is theirs. */
const IconMusic = svg(<><path d="M9 17.5V5.5l10-2v12" /><circle cx="6.5" cy="17.5" r="2.5" /><circle cx="16.5" cy="15.5" r="2.5" /></>);

export const CHAPTER_ICONS: Record<Kind, (p: P) => React.ReactElement> = {
  heart: IconHeart,
  coffee: IconCup,
  ring: IconRing,
  travel: IconTravel,
  camera: IconCamera,
  home: IconHome,
  star: IconSparkle,
  music: IconMusic,
};

export function ChapterGlyph({ icon, className }: { icon: Kind; className?: string }) {
  const I = CHAPTER_ICONS[icon] ?? IconHeart;
  return <I className={className} />;
}
