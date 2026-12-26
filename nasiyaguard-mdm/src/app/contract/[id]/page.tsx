import { notFound } from "next/navigation";
import { storeAccess } from "@/lib/access";
import { can } from "@/lib/access-rules";
import { getMdmSession } from "@/lib/auth";
import { getContract } from "@/lib/contract";
import { findDeviceById } from "@/lib/store";
import { PrintButton } from "@/components/dashboard/PrintButton";

const when = (iso: string) => new Date(iso).toLocaleString("ru-RU", { timeZone: "Asia/Tashkent" });

/** The contract on paper: print it, or save it as PDF from the print window. `id` is the device. */
export default async function ContractPage({ params }: { params: Promise<{ id: string }> }) {
  const [session, device] = await Promise.all([getMdmSession().then(storeAccess), params.then((p) => findDeviceById(p.id))]);
  if (!session || !can(session.role, "SELL") || device?.storeId !== session.storeId) notFound();
  const contract = await getContract(device.id);
  if (!contract) notFound();

  const signers = [
    { role: "Xaridor", name: device.customerName, phone: contract.buyerPhone, at: contract.buyerSignedAt, ip: contract.buyerSignedIp, agent: contract.buyerSignedAgent },
    ...(contract.guarantorPhone
      ? [{ role: "Kafil", name: contract.guarantorName ?? "", phone: contract.guarantorPhone, at: contract.guarantorSignedAt, ip: contract.guarantorSignedIp, agent: contract.guarantorSignedAgent }]
      : []),
  ];
  return (
    <main className="mx-auto max-w-3xl bg-white p-6 text-[13px] leading-5 text-black sm:my-6 sm:p-10 print:m-0 print:max-w-none print:p-0">
      <PrintButton />
      <p className="whitespace-pre-wrap">{contract.text}</p>
      <section className="mt-6 break-inside-avoid border-t border-black pt-4">
        <h2 className="font-bold">TARAFLAR IMZOLARI</h2>
        <div className="mt-3 grid grid-cols-2 gap-6">
          <p>Sotuvchi: ____________________ (imzo, muhr)</p>
          {signers.map((s) => (
            <div key={s.role} className="space-y-1 break-words">
              <p>{s.role}: {s.name}, {s.phone}</p>
              {s.at ? (
                <p className="text-[11px]">SMS kod bilan imzolangan: {when(s.at)}. IP: {s.ip}. Qurilma: {s.agent}</p>
              ) : (
                <>
                  <p>Pasport: ____________________</p>
                  <p>Imzo: ____________________</p>
                </>
              )}
            </div>
          ))}
        </div>
        <p className="mt-4 break-all text-[11px]">Matn nazorat kodi (SHA-256): {contract.textHash}</p>
      </section>
    </main>
  );
}
