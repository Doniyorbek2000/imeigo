import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LeadForm } from "@/components/LeadForm";
import { formStore } from "@/lib/leads";

export const metadata: Metadata = { title: "Ariza qoldirish", robots: { index: false } };

/** Public request form of one store. */
export default async function LeadPage({ params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params;
  const store = await formStore(storeId);
  if (!store) notFound();
  return <LeadForm storeId={storeId} storeName={store.name} city={store.city} />;
}
