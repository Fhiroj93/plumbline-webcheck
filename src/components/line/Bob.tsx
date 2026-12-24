import { BOB } from "@/lib/drawing/bob";

export function Bob({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 150" className={className} aria-hidden="true" focusable="false">
      <path d={BOB.body} fill="var(--brass)" />
      <path d={BOB.shade} fill="var(--brass-deep)" />
      <path d={BOB.shine} fill="var(--brass-light)" />
      <path d={BOB.knurl} stroke="var(--brass-deep)" strokeWidth="1.4" />
      <path d={BOB.rings} stroke="var(--night)" strokeWidth="1" opacity="0.55" />
      <path d={BOB.point} fill="var(--bob-point)" />
      <path d={`${BOB.body}${BOB.point}`} fill="none" stroke="var(--bob-edge)" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}
