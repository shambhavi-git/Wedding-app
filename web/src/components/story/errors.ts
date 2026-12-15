import { ApiError, friendly } from "@/lib/client/api";

/** Clear words for the story's own refusals; everything else falls back to the app's messages. */
const SAY: Record<string, string> = {
  invalid_video_link: "That link isn't one we can show. Paste a YouTube, Vimeo, Instagram or Google Drive link.",
  chapter_has_photos: "Remove this chapter's photos to use a video instead.",
  chapter_has_video: "This chapter has a video. Remove it to add photos.",
  chapter_photo_limit: "A chapter holds up to 8 photos.",
  limit_reached: "Your story is full: up to 20 chapters, 60 chapter photos and 12 photos of the two of you.",
  feature_locked: "Our story is part of the Utsav and Shahi packs.",
  not_allowed: "You need the itinerary controls to change the story. The main owner can give them to you.",
};

export function storyError(e: unknown): string {
  if (e instanceof ApiError && SAY[e.code]) return SAY[e.code];
  return friendly(e);
}
