import { ImageResponse } from "next/og";
import { IconArt } from "./icon-art";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Home-screen icon for iPhones. */
export default function AppleIcon() {
  return new ImageResponse(<IconArt size={180} />, size);
}
