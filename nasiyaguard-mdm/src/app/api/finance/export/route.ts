import { NextRequest, NextResponse } from "next/server";
import { requireStore } from "@/lib/access";
import { monthRange, monthSheets } from "@/lib/finance";
import { toXlsx } from "@/lib/xlsx";

/** ?month=YYYY-MM — the month as an Excel file. */
export async function GET(req: NextRequest) {
  const access = await requireStore(req, "OWNER");
  if (access instanceof NextResponse) return access;
  const month = req.nextUrl.searchParams.get("month") ?? "";
  const range = monthRange(month);
  if (!range) return NextResponse.json({ error: "Oy noto'g'ri" }, { status: 400 });
  try {
    return new NextResponse(new Uint8Array(toXlsx(await monthSheets(access.storeId, range))), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="hisobot-${month}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[finance export]", err);
    return NextResponse.json({ error: "Server xatosi" }, { status: 500 });
  }
}
