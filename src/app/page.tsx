import { AppHome } from "@/components/app/AppHome";
import { ImeiCheckerClient } from "@/components/ImeiCheckerClient";
import { JsonLd, homeJsonLd } from "@/lib/seo";

export default function HomePage() {
  return (
    <>
      <JsonLd data={homeJsonLd()} />
      {/* Installed app gets its own home; the website keeps the checker as the landing page. */}
      <div className="hidden standalone:block">
        <AppHome />
      </div>
      <div className="standalone:hidden">
        <ImeiCheckerClient />
      </div>
    </>
  );
}
