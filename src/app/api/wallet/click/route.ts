import { NextRequest } from "next/server";
import { startTopup } from "@/lib/wallet-checkout";

/** Click payment link for a top-up. Body: { amount } in so'm. */
export async function POST(request: NextRequest) {
  return startTopup(request, "click");
}
