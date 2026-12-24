"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type FormEvent } from "react";
import { fitHero } from "@/lib/type/hero-fit";
import { subscribeToSize, windowSize } from "@/lib/window-size";
import { Beyond } from "@/components/line/Beyond";
import { lineStyle, Poster } from "./Poster";

const EXAMPLES = ["wikipedia.org", "gov.uk", "example.com"];
const INTRO = "Plumbline opens any web page, draws it, and shows how far it leans in search, speed, safety and access. Then it tells you how to straighten it.";

interface HeroProps {
  /** The survey has started: the sheet is cut along the string, and both halves slide away. */
  isLeaving: boolean;
  onLeft: () => void;
  onStart: (address: string) => void;
  onSample: () => void;
}

export function Hero({ isLeaving, onLeft, onStart, onSample }: HeroProps) {
  const [address, setAddress] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const size = useSyncExternalStore(subscribeToSize, windowSize, () => null);
  const fits = size ? fitHero(address, size.width - (size.width < 704 ? 40 : 96), size.height) : null;
  const isStraight = isFocused || address !== "";

  useEffect(() => {
    // Typing anywhere on the first screen goes into the field, so the page works like a command line.
    const onKey = (event: KeyboardEvent) => {
      const isTyping = event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && document.activeElement === document.body;
      if (isTyping && event.key !== " " && window.scrollY < innerHeight / 2) input.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (address.trim()) onStart(address.trim());
    else input.current?.focus();
  };

  return (
    <section
      className="hero"
      data-band={isLeaving ? undefined : ""}
      data-straight={isStraight || undefined}
      data-leaving={isLeaving || undefined}
      inert={isLeaving}
      style={fits ? ({ "--poster-h": `${Math.round(fits.reduce((sum, fit) => sum + fit.size, 0))}px` } as CSSProperties) : undefined}
      onAnimationEnd={(event) => event.animationName === "sheet-away-right" && onLeft()}
    >
      <h1 className="sr-only">Is your website straight?</h1>
      <div className="hero-layer" data-field="a" aria-hidden="true">
        <Poster address={address} fits={fits} />
        <p className="hero-intro">{INTRO}</p>
      </div>
      <Beyond isCut={!isLeaving}>
        <div className="hero-layer" data-field="b">
          <Poster address={address} fits={fits} />
          <p className="hero-intro">{INTRO}</p>
        </div>
      </Beyond>
      {!isLeaving && <span className="hang" data-hang="" />}

      <form className="hero-form" data-field="a" onSubmit={submit}>
        <div className="poster poster-front">
          <span className="poster-line" aria-hidden="true" data-line="0" style={fits ? lineStyle(fits[0]) : undefined}>
            Is
          </span>
          <label className="sr-only" htmlFor="address">
            Type an address
          </label>
          <input
            ref={input}
            id="address"
            name="url"
            className="poster-line poster-input"
            data-line="1"
            style={fits ? lineStyle(fits[1]) : undefined}
            value={address}
            onChange={(event) => setAddress(event.target.value.replace(/\s/g, ""))}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            aria-describedby="hero-intro"
            autoComplete="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            inputMode="url"
            enterKeyHint="go"
            maxLength={2000}
          />
        </div>
        <p id="hero-intro" className="sr-only">
          {INTRO}
        </p>
        <div className="hero-actions">
          <button type="submit" className="button button-solid box hero-go">
            Drop the line
          </button>
          <p className="hero-examples">
            or try{" "}
            {EXAMPLES.map((example, index) => (
              <span key={example} className={index === EXAMPLES.length - 1 ? "hero-spare" : undefined}>
                {index > 0 ? ", " : ""}
                <button type="button" className="link" onClick={() => onStart(example)}>
                  {example}
                </button>
              </span>
            ))}
          </p>
          <button type="button" className="link hero-sample" onClick={onSample}>
            See a sample survey
          </button>
        </div>
      </form>
    </section>
  );
}
