import { FooterSection } from "@/components/features/FooterSection";
import { HeaderIsland } from "@/components/features/HeaderIsland";
import { OrderLookupIsland } from "@/components/features/OrderLookupIsland";

export default async function OrderLookupPage({
  searchParams,
}: {
  searchParams: Promise<{ orderCode?: string }>;
}) {
  const sp = await searchParams;
  return (
    <>
      <HeaderIsland />
      <main className="min-h-[65vh]">
        <OrderLookupIsland initialOrderCode={sp.orderCode ?? ""} />
      </main>
      <FooterSection />
    </>
  );
}
