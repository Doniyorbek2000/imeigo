import { HOME_META } from "@/lib/seo";
import { shareImage } from "@/lib/share-image";

export const alt = HOME_META.en.title;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return shareImage("en");
}
