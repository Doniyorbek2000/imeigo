import { getAgentRelease, readAgentApk } from "@/lib/agent-release";

export const dynamic = "force-dynamic";

/** GET — the agent APK for the setup wizard and for agents that update themselves. Public: it holds no secrets. */
export async function GET() {
  const release = await getAgentRelease();
  if (!release) return new Response("Not found", { status: 404 });
  const apk = await readAgentApk();
  return new Response(new Uint8Array(apk), {
    headers: {
      "Content-Type": "application/vnd.android.package-archive",
      "Content-Length": String(apk.length),
      "Content-Disposition": `attachment; filename="nasiyaguard-agent-${release.versionCode}.apk"`,
      "Cache-Control": "no-cache",
    },
  });
}
