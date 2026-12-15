/**
 * Story video links. Videos are never uploaded: the couple pastes a YouTube,
 * Vimeo, Instagram or Google Drive link, and only a strict (kind, ref) pair is
 * kept. Every address the app later opens or embeds is rebuilt from that pair,
 * so a pasted link can never smuggle in another site. The database checks the
 * same shapes (migration 20261205120000_story_chapters.sql).
 * Shared by the server (validation) and the admin screen (live preview).
 */
export type VideoKind = "youtube" | "vimeo" | "instagram" | "drive";
export type Video = { kind: VideoKind; ref: string };

const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const SHAPES: Record<VideoKind, RegExp> = {
  youtube: /^[A-Za-z0-9_-]{11}(:short)?$/,
  vimeo: /^[0-9]{1,12}(:[0-9a-f]{6,20})?$/,
  instagram: /^(p|reel|tv)\/[A-Za-z0-9_-]{5,40}$/,
  drive: /^[A-Za-z0-9_-]{10,100}$/,
};

export const isVideo = (v: { kind?: unknown; ref?: unknown } | null | undefined): v is Video =>
  Boolean(v && typeof v.kind === "string" && typeof v.ref === "string" && v.kind in SHAPES && SHAPES[v.kind as VideoKind].test(v.ref));

/** Turn a pasted link into a video, or null if it is not one we can show. */
export function parseVideoLink(input: string): Video | null {
  let raw = (input ?? "").trim();
  if (!raw || raw.length > 600 || /\s/.test(raw)) return null;
  if (!/^[a-z]+:\/\//i.test(raw)) raw = "https://" + raw;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (u.username || u.password || (u.port && u.port !== "443" && u.port !== "80")) return null;
  const host = u.hostname.toLowerCase().replace(/^(www|m|mobile)\./, "");
  const parts = u.pathname.split("/").filter(Boolean);
  const out = (v: Video): Video | null => (isVideo(v) ? v : null);

  if (host === "youtu.be") return parts[0] && YT_ID.test(parts[0]) ? out({ kind: "youtube", ref: parts[0] }) : null;
  if (host === "youtube.com" || host === "music.youtube.com" || host === "youtube-nocookie.com") {
    if (parts[0] === "watch" || u.pathname === "/") {
      const v = u.searchParams.get("v");
      return v && YT_ID.test(v) ? out({ kind: "youtube", ref: v }) : null;
    }
    if (parts[0] === "shorts" && parts[1] && YT_ID.test(parts[1])) return out({ kind: "youtube", ref: `${parts[1]}:short` });
    if ((parts[0] === "embed" || parts[0] === "live" || parts[0] === "v") && parts[1] && YT_ID.test(parts[1])) return out({ kind: "youtube", ref: parts[1] });
    return null;
  }

  if (host === "vimeo.com" || host === "player.vimeo.com") {
    // vimeo.com/123, vimeo.com/123/abcdef (unlisted), vimeo.com/channels/x/123,
    // player.vimeo.com/video/123?h=abcdef
    const i = parts.findIndex((p) => /^[0-9]{1,12}$/.test(p));
    if (i < 0) return null;
    const id = parts[i];
    const hash = u.searchParams.get("h") ?? (parts[i + 1] && /^[0-9a-f]{6,20}$/.test(parts[i + 1]) ? parts[i + 1] : null);
    return out({ kind: "vimeo", ref: hash ? `${id}:${hash}` : id });
  }

  if (host === "instagram.com" || host === "instagr.am") {
    // instagram.com/p/CODE, /reel/CODE, /reels/CODE, /tv/CODE, also /<user>/reel/CODE
    const i = parts.findIndex((p) => p === "p" || p === "reel" || p === "reels" || p === "tv");
    if (i < 0 || !parts[i + 1]) return null;
    const type = parts[i] === "reels" ? "reel" : parts[i];
    return out({ kind: "instagram", ref: `${type}/${parts[i + 1]}` });
  }

  if (host === "drive.google.com" || host === "docs.google.com") {
    // drive.google.com/file/d/ID/view, /open?id=ID, /uc?id=ID
    const d = parts.indexOf("d");
    const id = d >= 0 && parts[d - 1] === "file" ? parts[d + 1] : u.searchParams.get("id");
    return id ? out({ kind: "drive", ref: id }) : null;
  }
  return null;
}

/** The page a guest opens in the service's own app or site. */
export function videoPageUrl(v: Video): string {
  const [id, extra] = v.ref.split(":");
  switch (v.kind) {
    case "youtube":
      return extra === "short" ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`;
    case "vimeo":
      return extra ? `https://vimeo.com/${id}/${extra}` : `https://vimeo.com/${id}`;
    case "instagram":
      return `https://www.instagram.com/${v.ref}/`;
    case "drive":
      return `https://drive.google.com/file/d/${v.ref}/view`;
  }
}

/** A player that can sit inside the app (YouTube and Vimeo), or null for a tap-to-open card. */
export function videoEmbedUrl(v: Video): string | null {
  const [id, extra] = v.ref.split(":");
  if (v.kind === "youtube") return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&playsinline=1`;
  if (v.kind === "vimeo") return `https://player.vimeo.com/video/${id}?autoplay=1&dnt=1&title=0&byline=0&portrait=0${extra ? `&h=${extra}` : ""}`;
  return null;
}

/** YouTube's own still frame for the poster (Vimeo and the others get a drawn poster). */
export function videoPoster(v: Video): string | null {
  return v.kind === "youtube" ? `https://i.ytimg.com/vi/${v.ref.split(":")[0]}/hqdefault.jpg` : null;
}

/** Shorts and reels are upright; everything else is widescreen. */
export const videoUpright = (v: Video) => v.ref.endsWith(":short") || v.kind === "instagram";

export const VIDEO_NAMES: Record<VideoKind, string> = {
  youtube: "YouTube",
  vimeo: "Vimeo",
  instagram: "Instagram",
  drive: "Google Drive",
};
