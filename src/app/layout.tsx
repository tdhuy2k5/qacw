import type { Metadata } from "next";
import { Suspense } from "react";
import { Be_Vietnam_Pro, JetBrains_Mono, Playfair_Display } from "next/font/google";
import { AiChatDrawerIsland } from "@/components/features/AiChatDrawerIsland";
import { CartDrawerIsland } from "@/components/features/CartDrawerIsland";
import { RouteProgressBar } from "@/components/features/RouteProgressBar";
import { CartProvider } from "@/hooks/useCart";
import "./globals.css";

const playfair = Playfair_Display({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-playfair",
});

const beVietnam = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-be-vietnam",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-jetbrains-mono",
});

export const metadata: Metadata = {
  title: "NULLH2O Gear | Pad Chuột & Phụ Kiện Desk Setup",
  description:
    "Cửa hàng Pad chuột NULLH2O chính hãng — Pad Mèo đen, Pad Hổ cam, Pad Corgi chống trượt, chống nước, bo viền nhiều kích cỡ & mức giá.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="vi"
      className={`scroll-smooth ${playfair.variable} ${beVietnam.variable} ${jetbrainsMono.variable}`}
    >
      <body className="bg-background text-on-background font-sans antialiased selection:bg-secondary-fixed selection:text-on-secondary-fixed">
        <CartProvider>
          <Suspense fallback={null}>
            <RouteProgressBar />
          </Suspense>
          {children}
          <CartDrawerIsland />
          <AiChatDrawerIsland />
        </CartProvider>
      </body>
    </html>
  );
}
