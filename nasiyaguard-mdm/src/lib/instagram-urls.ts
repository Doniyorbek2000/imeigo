import type { NextRequest } from "next/server";
import { BASE_PATH } from "./base-path";

const serverUrl = (req: NextRequest) => (process.env.NEXT_PUBLIC_SERVER_URL || `${req.nextUrl.origin}${BASE_PATH}`).replace(/\/$/, "");

/** Must be registered in the Meta app letter for letter. */
export const callbackUrl = (req: NextRequest) => `${serverUrl(req)}/api/instagram/callback`;
export const customersUrl = (req: NextRequest, result: string) => `${serverUrl(req)}/customers?instagram=${result}`;
