import { App } from "@/components/App";
import { SamePage } from "@/components/landing/SamePage";
import { PlumbLine } from "@/components/line/PlumbLine";
import { MathsSection } from "@/components/report/MathsSection";
import { Ground } from "@/components/site/Ground";
import { Header } from "@/components/site/Header";
import sample from "@/data/sample-report.json";
import { judge } from "@/lib/survey/score";
import type { Report } from "@/lib/survey/types";

export default function Home() {
  // The sample stays on the server. The wall on the first page only needs its seven scores.
  const { findings, passed, template } = sample as unknown as Report;
  return (
    <>
      <Header />
      <main id="main">
        <App>
          <SamePage looked={template.looked} />
          <MathsSection scores={judge(findings, passed).areas} isMine={false} />
        </App>
      </main>
      <Ground />
      <PlumbLine />
    </>
  );
}
