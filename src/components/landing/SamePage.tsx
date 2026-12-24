"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Heading } from "@/components/ui/Heading";
import { prefersCalm } from "@/lib/motion/spring";
import { TEMPLATE_NOTE } from "@/lib/report/text";

const NAMES = ["Flowly", "Taskly", "Syncly"];

/** Where each sign sits on the sheet, as a share of its height. */
const SIGNS = [
  { text: "A pill above the headline", y: 0.17, side: "left" },
  { text: "Words that fit any product", y: 0.28, side: "right" },
  { text: "Two buttons in the middle", y: 0.46, side: "left" },
  { text: "Three equal cards, icon on top", y: 0.73, side: "right" },
];

/** The page that everybody knows, traced on thin paper. Only the name differs. */
function Tracing({ name, index }: { name: string; index: number }) {
  return (
    <svg className="tracing" viewBox="0 0 300 400" style={{ "--i": index - 1 } as CSSProperties}>
      <rect className="tracing-paper" x="1" y="1" width="298" height="398" />
      <rect x="18" y="17" width="17" height="17" rx="5" />
      <text className="tracing-name" x="42" y="33">
        {name}
      </text>
      <path d="M140 26h22M174 26h22M208 26h22" />
      <rect className="solid" x="246" y="16" width="38" height="20" rx="10" />
      <rect x="102" y="58" width="96" height="19" rx="9.5" />
      <path d="M116 67.5h68" />
      <text x="150" y="107">
        The smarter way
      </text>
      <text x="150" y="132">
        to do more
      </text>
      <path d="M70 150h160M92 160h116" />
      <rect className="solid" x="84" y="174" width="62" height="23" rx="11.5" />
      <rect x="154" y="174" width="62" height="23" rx="11.5" />
      <path className="faint" d="M36 224h32M85 224h32M134 224h32M183 224h32M232 224h32" />
      {[18, 109, 200].map((x) => (
        <g key={x} transform={`translate(${x} 246)`}>
          <rect width="82" height="94" rx="10" />
          <rect className="solid" x="12" y="13" width="18" height="18" rx="6" />
          <path d="M12 46h50M12 59h58M12 69h42" />
        </g>
      ))}
      <rect x="18" y="356" width="264" height="28" rx="10" />
      <path d="M100 370h100" />
    </svg>
  );
}

/** Three sheets of tracing paper slide onto each other, and every line falls on the same line. */
export function SamePage({ looked }: { looked: number }) {
  const sheets = useRef<HTMLDivElement>(null);
  const [isStacked, setIsStacked] = useState(false);

  useEffect(() => {
    if (!sheets.current || prefersCalm()) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        setIsStacked(true);
      },
      { threshold: 0.75 },
    );
    observer.observe(sheets.current);
    return () => observer.disconnect();
  }, []);

  return (
    <section className="section same" data-field="a" data-band="" aria-labelledby="same-title">
      <span className="hang" data-hang="0.96" />
      <div className="same-grid">
        <div className="same-words">
          <Heading id="same-title" wide={["Same page,", "different", "names"]} narrow={["Same page,", "different names"]} />
          <p>
            Many new sites start from the same template or the same AI tool, and nobody changes the parts that came with it. Plumbline looks for {looked} signs of that look, such as a pill above the headline, two buttons in the middle and three equal cards. They get a score of their own, and the lean stays as it is.
          </p>
          <p>{TEMPLATE_NOTE}</p>
          <button type="button" className="button box" onClick={() => setIsStacked(!isStacked)}>
            {isStacked ? "Pull them apart" : "Lay them on top of each other"}
          </button>
        </div>
        <div ref={sheets} className="tracings" data-stacked={isStacked || undefined} role="img" aria-label={`Three pages called ${NAMES.join(", ")}. On top of each other, everything matches but the names: ${SIGNS.map((sign) => sign.text.toLowerCase()).join(", ")}.`}>
          {NAMES.map((name, index) => (
            <Tracing key={name} name={name} index={index} />
          ))}
          {SIGNS.map(({ text, y, side }) => (
            <span key={text} className="tracing-sign" data-side={side} style={{ "--y": y } as CSSProperties}>
              {text}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
