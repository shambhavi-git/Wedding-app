import type { Video } from "./video";

export type StoryPhoto = { id: string; url: string | null; width: number | null; height: number | null; sort: number };
export type ChapterIcon = "heart" | "coffee" | "ring" | "travel" | "camera" | "home" | "star" | "music";
export type Chapter = {
  id: string;
  sort: number;
  title: string;
  when_label: string | null;
  place: string | null;
  body: string | null;
  icon: ChapterIcon;
  hidden: boolean;
  video: Video | null;
  photos: StoryPhoto[];
};
export type StoryData = { photos: StoryPhoto[]; chapters: Chapter[] };
