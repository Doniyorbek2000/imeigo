import { NextRequest, NextResponse } from "next/server";
import { validateImeiLuhn } from "@/lib/luhn";
import { rateLimit } from "@/lib/rate-limit";
import { checkZeroPiiByHash, hashImeiSha256, resolveB2bPartner } from "@/lib/zero-pii";

export async function POST(request: NextRequest) {
  const limited = rateLimit(request, "zero-pii", 120, 60 * 1000);
  if (limited) return limited;
  const partner = resolveB2bPartner(request.headers.get("x-api-key")?.trim() || null);
  if (partner === null) {
    return NextResponse.json(
      { error: "INVALID_API_KEY", message: "Missing or unknown x-api-key header." },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    let imeiHash =
      typeof body?.imeiHash === "string" ? body.imeiHash.trim().toLowerCase() : "";

    if (!imeiHash && typeof body?.imei === "string") {
      const luhn = validateImeiLuhn(body.imei);
      if (!luhn.isValid) {
        return NextResponse.json(
          { error: "INVALID_IMEI", message: "IMEI failed 15-digit Luhn check." },
          { status: 400 }
        );
      }
      imeiHash = hashImeiSha256(luhn.normalized);
    }

    if (!/^[a-f0-9]{64}$/.test(imeiHash)) {
      return NextResponse.json(
        {
          error: "INVALID_HASH",
          message: "Provide a 64-char SHA-256 hex `imeiHash` or valid 15-digit `imei`.",
        },
        { status: 400 }
      );
    }

    const result = await checkZeroPiiByHash(imeiHash);
    return NextResponse.json({
      ...result,
      caller: partner,
    });
  } catch {
    return NextResponse.json({ error: "BAD_REQUEST" }, { status: 400 });
  }
}

export async function GET() {
  return NextResponse.json({
    endpoint: "/api/v1/zero-pii/check",
    method: "POST",
    privacyModel: "Zero-PII SHA-256 IMEI Hash Lookup",
    headers: {
      "x-api-key": "ng-partner-a-sandbox-key (optional in sandbox)",
    },
    sampleBody: {
      imeiHash: "<64-char sha256(imei)>",
    },
  });
}
