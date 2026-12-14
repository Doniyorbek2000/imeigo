import { NextRequest, NextResponse } from "next/server";
import { deleteBanner, moveBanner, parseBannerLink, parseBannerTitle, updateBanner, type BannerPatch } from "@/lib/banners";
import { requireAdmin } from "../../require-admin";

type Ctx = { params: Promise<{ id: string }> };

/** Body: { active?, title?, linkUrl?, move?: "up" | "down" } */
export async function PATCH(request: NextRequest, context: Ctx) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "BAD_REQUEST" }, { status: 400 });

  if (body.move === "up" || body.move === "down") {
    return (await moveBanner(id, body.move)) ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  const patch: BannerPatch = {};
  if (typeof body.active === "boolean") patch.active = body.active;
  if ("title" in body) patch.title = parseBannerTitle(body.title);
  if ("linkUrl" in body) {
    const link = parseBannerLink(body.linkUrl);
    if (link === undefined) return NextResponse.json({ error: "BAD_LINK" }, { status: 400 });
    patch.linkUrl = link;
  }
  const banner = await updateBanner(id, patch);
  return banner ? NextResponse.json({ banner }) : NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
}

export async function DELETE(_request: NextRequest, context: Ctx) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  const { id } = await context.params;
  return (await deleteBanner(id)) ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
}
