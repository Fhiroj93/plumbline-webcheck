import type { ReactNode } from "react";
import { Beyond } from "@/components/line/Beyond";
import { PlumbLine } from "@/components/line/PlumbLine";
import { Heading } from "@/components/ui/Heading";
import { Ground } from "./Ground";
import { Header } from "./Header";

interface SimplePageProps {
  /** Line breaks of the title on wide windows, and on phones. */
  wide: string[];
  narrow: string[];
  children: ReactNode;
}

/** A page with a title and some text. The string hangs between the two, and the colours meet at it. */
export function SimplePage({ wide, narrow, children }: SimplePageProps) {
  return (
    <div className="simple-page">
      <Header />
      <main id="main" className="simple" data-field="a" data-band="">
        <Beyond>
          <div className="simple-layer" data-field="b" />
        </Beyond>
        <span className="hang" data-hang="" />
        <div className="simple-title">
          <Heading as="h1" wide={wide} narrow={narrow} />
        </div>
        <div className="simple-text" data-field="b">
          {children}
        </div>
      </main>
      <Ground />
      <PlumbLine />
    </div>
  );
}
