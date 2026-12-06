import { AccountPortalIsland } from "@/components/features/AccountPortalIsland";
import { FooterSection } from "@/components/features/FooterSection";
import { HeaderIsland } from "@/components/features/HeaderIsland";

export default function AccountPage() {
  return (
    <>
      <HeaderIsland />
      <main className="min-h-[70vh]">
        <AccountPortalIsland />
      </main>
      <FooterSection />
    </>
  );
}
