import { ImageResponse } from "next/og";
import { IconArt } from "./icon-art";

/** PNG app icons for the manifest and browsers: /icon/192 and /icon/512. */
export function generateImageMetadata() {
  return [192, 512].map((s) => ({
    id: String(s),
    size: { width: s, height: s },
    contentType: "image/png",
  }));
}

export default async function Icon({ id }: { id: Promise<string | number> }) {
  const size = Number(await id) === 512 ? 512 : 192;
  return new ImageResponse(<IconArt size={size} />, { width: size, height: size });
}
