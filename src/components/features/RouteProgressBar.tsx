"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

export function RouteProgressBar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [navigating, setNavigating] = useState(false);

  const routeKey = `${pathname}?${searchParams?.toString() ?? ""}`;

  useEffect(() => {
    setNavigating(false);
  }, [routeKey]);

  useEffect(() => {
    if (!navigating) return;
    const safetyTimer = setTimeout(() => setNavigating(false), 15000);
    return () => clearTimeout(safetyTimer);
  }, [navigating]);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      const anchor = target?.closest("a");
      if (!anchor) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;

      const rawHref = anchor.getAttribute("href");
      if (!rawHref || rawHref.startsWith("http") || rawHref.startsWith("mailto:") || rawHref.startsWith("tel:")) {
        return;
      }

      try {
        const nextUrl = new URL(anchor.href, window.location.href);
        if (nextUrl.origin !== window.location.origin) return;
        const currentUrl = new URL(window.location.href);
        if (
          nextUrl.pathname === currentUrl.pathname &&
          nextUrl.search === currentUrl.search
        ) {
          return;
        }
        setNavigating(true);
      } catch {
        // Ignore invalid href
      }
    }

    document.addEventListener("click", handleClick, true);
    return () => document.removeEventListener("click", handleClick, true);
  }, []);

  if (!navigating) return null;

  return (
    <div
      role="progressbar"
      aria-label="Đang chuyển trang"
      className="fixed top-0 left-0 right-0 z-[100] h-0.5 bg-primary/15 overflow-hidden pointer-events-none"
    >
      <div className="h-full w-1/2 bg-gradient-to-r from-primary via-secondary to-primary animate-[pulse_0.9s_ease-in-out_infinite] translate-x-1/2" />
    </div>
  );
}
