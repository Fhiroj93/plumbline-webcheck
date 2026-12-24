import type { SpeedAnswer } from "@/lib/speed/types";

/** Made-up results for the made-up bakery, so that the sample shows this part of the report as well. */
export const SAMPLE_SPEED: { mobile: SpeedAnswer; desktop: SpeedAnswer } = {
  mobile: {
    state: "ready",
    result: {
      device: "mobile",
      score: 58,
      lcp: 6100,
      tbt: 340,
      cls: 0.04,
      field: null,
      ideas: [
        { title: "Improve image delivery", saves: "1.2 MB" },
        { title: "Render-blocking requests", saves: "0.9 s" },
        { title: "Use efficient cache lifetimes", saves: "1.4 MB" },
      ],
    },
  },
  desktop: { state: "ready", result: { device: "desktop", score: 84, lcp: 1900, tbt: 40, cls: 0.01, field: null, ideas: [{ title: "Improve image delivery", saves: "1.2 MB" }] } },
};
