/**
 * Digital Asset Links for the Play Store app (Trusted Web Activity), served at /.well-known/assetlinks.json
 * via the rewrite in next.config.ts (the app router skips dot-folders). Without a matching entry
 * Chrome shows a URL bar inside the app. Values come from env so a new signing key needs no deploy:
 *   TWA_PACKAGE_NAME          Android applicationId, e.g. uz.temdon.imei
 *   TWA_SHA256_FINGERPRINTS   comma-separated SHA-256 cert fingerprints (upload key + Play app signing key)
 */
export const dynamic = "force-dynamic";

export function GET() {
  const packageName = process.env.TWA_PACKAGE_NAME?.trim();
  const fingerprints = (process.env.TWA_SHA256_FINGERPRINTS ?? "")
    .split(",")
    .map((f) => f.trim().toUpperCase())
    .filter((f) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(f));

  const body =
    packageName && fingerprints.length
      ? [
          {
            relation: ["delegate_permission/common.handle_all_urls"],
            target: { namespace: "android_app", package_name: packageName, sha256_cert_fingerprints: fingerprints },
          },
        ]
      : [];
  return Response.json(body, { headers: { "Cache-Control": "public, max-age=3600" } });
}
