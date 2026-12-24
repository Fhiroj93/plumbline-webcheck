"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { app } from "@/lib/app/app-store";

/** On the page of the tool itself, this leads back to the first screen without loading anything. */
export function HomeLink({ className, children }: { className: string; children: ReactNode }) {
  const goHome = (event: React.MouseEvent) => {
    if (location.pathname !== "/" || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    app.startOver();
  };
  return (
    <Link href="/" className={className} onClick={goHome}>
      {children}
    </Link>
  );
}
