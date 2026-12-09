import { CustomPadStudioIsland } from "@/components/features/CustomPadStudioIsland";
import { FooterSection } from "@/components/features/FooterSection";
import { HeaderIsland } from "@/components/features/HeaderIsland";
import { listPublicPlacedOrdersAndSizes } from "@/services/CustomPadService";

export const dynamic = "force-dynamic";

export default async function CustomPadPage() {
  const data = await listPublicPlacedOrdersAndSizes({ sort: "recent", limit: 40 });

  return (
    <>
      <HeaderIsland />
      <main className="min-h-[75vh]">
        <CustomPadStudioIsland
          sizeOptions={data.sizeOptions}
          initialItems={data.items}
          initialTotalOrders={data.totalOrdersCount}
          initialTotalCustomOrders={data.totalCustomOrdersCount}
          initialTotalCopies={data.totalCopiesCount}
        />
      </main>
      <FooterSection />
    </>
  );
}
