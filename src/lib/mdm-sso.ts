import { createHmac } from "node:crypto";

/** Must match nasiyaguard-mdm/src/lib/web-sso.ts (WebSsoPayload and the token format). */
export interface MdmSsoPayload {
  sub: string;
  email: string;
  storeName: string;
  ownerName: string;
  phone: string;
  city: string;
  verified: boolean;
  exp: number;
}

/** Long enough for a slow phone to follow the redirect, short enough that a leaked URL is useless. */
export const MDM_SSO_TTL_S = 60;

/** base64url(JSON) + "." + base64url(HMAC-SHA256 with the shared MDM_BOT_SECRET). */
export function signMdmSsoToken(payload: MdmSsoPayload, secret: string): string {
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", secret).update(payloadB64).digest("base64url");
  return `${payloadB64}.${sig}`;
}
