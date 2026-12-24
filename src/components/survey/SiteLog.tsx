import type { StepState } from "@/lib/app/survey-store";
import { count, timeText } from "@/lib/numbers";
import type { StepId } from "@/lib/survey/types";

const NAMES: Record<StepId, { doing: string; done: string }> = {
  address: { doing: "Looking up the address", done: "Address" },
  page: { doing: "Opening the page", done: "Page" },
  headers: { doing: "Reading the headers", done: "Headers" },
  structure: { doing: "Taking the page apart", done: "Structure" },
  site: { doing: "Looking for robots.txt and the sitemap", done: "Rules for robots" },
  files: { doing: "Weighing the files", done: "Files" },
  links: { doing: "Testing the links", done: "Links" },
  checks: { doing: "Measuring everything", done: "Checks" },
};

/** What the server is doing right now, in one line. */
export function nowText(steps: StepState[]): string {
  const now = steps.find((step) => step.state === "running") ?? steps.find((step) => step.state === "waiting");
  if (!now) return "Drawing the last lines";
  return `${NAMES[now.id].doing}${now.total ? `, ${now.done} of ${now.total}` : ""}`;
}

function StepRow({ step }: { step: StepState }) {
  const { state, total = 0, done = 0 } = step;
  return (
    <li className="log-step" data-state={state}>
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="10" cy="10" r="7.5" />
        <path d="M5.6 10.4 9 14l6-8" pathLength={1} />
      </svg>
      <span className="log-name">{state === "running" ? NAMES[step.id].doing : NAMES[step.id].done}</span>
      <span className="log-detail">{state === "done" ? step.detail : total ? `${done} of ${count(total, step.id === "links" ? "link" : "file")}` : ""}</span>
      <span className="log-time">{state === "done" && step.ms ? timeText(step.ms) : ""}</span>
      {total > 0 && state === "running" && (
        <span className="log-ruler" aria-hidden="true">
          {Array.from({ length: total }, (_, index) => (
            <i key={index} data-on={index < done || undefined} />
          ))}
        </span>
      )}
    </li>
  );
}

/** Every step the server takes, with what it found and how long it took. */
export function SiteLog({ steps }: { steps: StepState[] }) {
  return (
    <div className="log">
      <h2 className="log-title">Site log</h2>
      <ol>
        {steps.map((step) => (
          <StepRow key={step.id} step={step} />
        ))}
      </ol>
    </div>
  );
}
