import { GUIDE_META, ImeiGuide } from "@/components/ImeiGuide";
import { localizedMetadata } from "@/lib/seo";

export const metadata = localizedMetadata("guide", "ru", GUIDE_META, "article");

export default function Page() {
  return <ImeiGuide locale="ru" />;
}
