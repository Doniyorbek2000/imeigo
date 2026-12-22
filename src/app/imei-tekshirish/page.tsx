import { GUIDE_META, ImeiGuide } from "@/components/ImeiGuide";
import { localizedMetadata } from "@/lib/seo";

export const metadata = localizedMetadata("guide", "uz", GUIDE_META, "article");

export default function Page() {
  return <ImeiGuide locale="uz" />;
}
