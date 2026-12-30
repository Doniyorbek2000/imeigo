import { errorText } from "@/components/ui";
import { BASE_PATH } from "@/lib/base-path";

export const OFFLINE = "Server bilan aloqa yo'q. Qayta urinib ko'ring.";

export type ShopResult = Record<string, unknown> & { error?: string };

/** POST /api/shop; a refusal comes back as { error }. */
export async function postShop(body: Record<string, unknown>): Promise<ShopResult> {
  try {
    const res = await fetch(`${BASE_PATH}/api/shop`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return res.ok ? ((await res.json()) as ShopResult) : { error: await errorText(res) };
  } catch {
    return { error: OFFLINE };
  }
}
