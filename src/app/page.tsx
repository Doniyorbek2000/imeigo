import { AppHome } from "@/components/app/AppHome";
import { ImeiCheckerClient } from "@/components/ImeiCheckerClient";
import { listPublicBanners } from "@/lib/banners";
import { JsonLd, homeJsonLd } from "@/lib/seo";

export default async function HomePage() {
  // Server-rendered so the app home shows its ads on first paint, without a hero-to-banner jump.
  const banners = await listPublicBanners();
  return (
    <>
      <JsonLd data={homeJsonLd()} />
      {/* Installed app gets its own home; the website keeps the checker as the landing page. */}
      <div className="hidden standalone:block">
        <AppHome banners={banners} />
      </div>
      <div className="standalone:hidden">
        <ImeiCheckerClient />
      </div>
    </>
  );
}
