import { NextRequest, NextResponse } from "next/server";
import { handleClickWallet, readClickFields } from "@/lib/wallet-click";

/**
 * Click SHOP API endpoint for wallet top-ups: set this URL as both the Prepare and the Complete URL of the
 * IMEGO service in merchant.click.uz. Click tells the two apart by `action`.
 */
export async function POST(req: NextRequest) {
  let fields: Record<string, string> = {};
  try {
    fields = await readClickFields(req);
    return NextResponse.json(await handleClickWallet(fields));
  } catch (err) {
    console.error("[click/wallet]", err);
    return NextResponse.json({
      click_trans_id: fields.click_trans_id ?? null,
      merchant_trans_id: fields.merchant_trans_id ?? null,
      error: -7,
      error_note: "Failed to update user",
    });
  }
}
