"use client";

import { useSyncExternalStore, type CSSProperties } from "react";
import { Heading } from "@/components/ui/Heading";
import { hasFieldData, placeOn, RULERS, wordFor, type Ruler } from "@/lib/speed/scale";
import { isWaiting, type SpeedState } from "@/lib/speed/speed-store";
import type { Device, SpeedAnswer, SpeedResult } from "@/lib/speed/types";

const DEVICES: { id: Device; name: string }[] = [
  { id: "mobile", name: "Phone" },
  { id: "desktop", name: "Computer" },
];

/** Keeps a number and its unit on the same line. */
const unbroken = (text: string) => text.replace(/ /g, "\u00a0");

function DeviceSign({ device }: { device: Device }) {
  return (
    <svg className="device" viewBox="0 0 26 26" aria-hidden="true">
      {device === "mobile" ? <path d="M8 3h10v20H8zM11.5 20h3" /> : <path d="M2 5h22v13H2zM9 23h8M13 18v5" />}
    </svg>
  );
}

const everySecond = (listener: () => void) => {
  const timer = setInterval(listener, 1000);
  return () => clearInterval(timer);
};

/** A tape measure that comes out one mark per second. It shows time that has passed, not a made-up percentage. */
function Tape({ began }: { began: number }) {
  const seconds = useSyncExternalStore(everySecond, () => Math.max(0, Math.floor((Date.now() - began) / 1000)), () => 0);
  return (
    <div className="tape">
      <div className="tape-marks" aria-hidden="true" style={{ "--out": Math.min(seconds, 60) } as CSSProperties} />
      <p>
        <span className="tape-time">{seconds} s</span> Google is opening the page in a real browser, once as a phone and once as a computer. This takes 10 to 40 seconds. Everything above is already final.
      </p>
    </div>
  );
}

function RulerRow({ ruler, results }: { ruler: Ruler; results: SpeedResult[] }) {
  const measured = results.flatMap((result) => (result[ruler.id] === null ? [] : [{ device: result.device, value: result[ruler.id] as number }]));
  return (
    <li className="ruler">
      <div className="ruler-line">
        {measured.map(({ device, value }) => (
          <span key={device} className="ruler-mark" data-device={device} data-over={value > ruler.good || undefined} style={{ "--at": placeOn(ruler, value) } as CSSProperties}>
            <span className="ruler-value">
              <DeviceSign device={device} />
              {ruler.text(value)}
              <span className="sr-only">{` on a ${device === "mobile" ? "phone" : "computer"}, ${wordFor(ruler, value)}`}</span>
            </span>
          </span>
        ))}
      </div>
      <div className="ruler-words">
        <h3>{ruler.name}</h3>
        <p>{ruler.about}</p>
        <p className="ruler-good">Good up to {unbroken(ruler.text(ruler.good))}</p>
        <p className="ruler-poor">Poor from {unbroken(ruler.text(ruler.poor))}</p>
      </div>
    </li>
  );
}

function Score({ device, answer }: { device: (typeof DEVICES)[number]; answer: SpeedAnswer | null }) {
  const score = answer?.state === "ready" ? answer.result.score : null;
  return (
    <div className="speed-score">
      <dt>
        <DeviceSign device={device.id} /> {device.name}
      </dt>
      <dd data-waiting={!answer || undefined}>{answer ? (score ?? "–") : "…"}</dd>
    </div>
  );
}

/** What Google measured in a real browser. It comes later than the survey and never changes the lean. */
export function SpeedSection({ state }: { state: SpeedState }) {
  const answers = [state.mobile, state.desktop].filter((answer) => answer !== null);
  const results = answers.flatMap((answer) => (answer.state === "ready" ? [answer.result] : []));
  const problem = answers.find((answer) => answer.state === "unavailable");
  const ideas = [...new Map(results.flatMap((result) => result.ideas).map((idea) => [idea.title, idea])).values()].slice(0, 5);
  const field = results.find(hasFieldData)?.field;

  return (
    <section className="section speed" data-field="a" data-band="" aria-labelledby="speed-title">
      <span className="hang" data-hang="0.94" />
      <Heading id="speed-title" wide={["In a real browser"]} narrow={["In a real", "browser"]} />
      <div className="speed-top">
        <p>
          The survey reads your page. Google&apos;s PageSpeed test loads it, with JavaScript, and watches the clock.
          {state.isSample ? " For the sample, the numbers are made up." : " These numbers change a little from run to run, so they do not count for the lean."}
        </p>
        {(results.length > 0 || !problem) && (
          <dl>
            {DEVICES.map((device) => (
              <Score key={device.id} device={device} answer={state[device.id]} />
            ))}
          </dl>
        )}
      </div>
      <div role="status" className="speed-status">
        {isWaiting(state) && !results.length && <Tape began={state.began} />}
        {problem && !isWaiting(state) && !results.length && (
          <div className="speed-problem box">
            <h3>{problem.title}</h3>
            <p>{problem.message}</p>
          </div>
        )}
      </div>
      {results.length > 0 && (
        <>
          <ul className="rulers">
            {RULERS.map((ruler) => (
              <RulerRow key={ruler.id} ruler={ruler} results={results} />
            ))}
          </ul>
          <div className="speed-more">
            {ideas.length > 0 && (
              <div>
                <h3>What Google would fix first</h3>
                <ul className="plain-list">
                  {ideas.map((idea) => (
                    <li key={idea.title}>
                      {idea.title}
                      {idea.saves && <span>saves about {idea.saves}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div>
              <h3>What real visitors got</h3>
              <p>
                {field
                  ? `Chrome users in the last 28 days: ${[field.lcp !== null && `main content after ${RULERS[0].text(field.lcp)}`, field.inp !== null && `answers a tap in ${Math.round(field.inp)} ms`, field.cls !== null && `movement ${RULERS[2].text(field.cls)}`].filter(Boolean).join(", ")}. Three out of four visits were at least this good.`
                  : "Not enough people with Chrome visited this page in the last 28 days, so Google has no numbers from real visits."}
              </p>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
