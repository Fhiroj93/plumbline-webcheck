import { Heading } from "@/components/ui/Heading";
import { AREAS } from "@/data/areas";
import { LIMITS_NOTE } from "@/lib/report/text";
import type { Report } from "@/lib/survey/types";

/** What is already good, and what this survey could not see. */
export function RestSection({ report }: { report: Report }) {
  const { passed, skipped, notices } = report;
  return (
    <section className="section rest" data-field="a" data-band="" aria-labelledby="rest-title">
      <span className="hang" data-hang="" />
      <Heading id="rest-title" wide={[`${passed.length} things stand straight`]} narrow={[`${passed.length} things`, "stand straight"]} />
      <details className="passed">
        <summary>Show them all</summary>
        <div>
          {AREAS.map(({ id, name }) => {
            const mine = passed.filter((check) => check.area === id);
            return mine.length ? (
              <section key={id}>
                <h3>{name}</h3>
                <ul>
                  {mine.map((check) => (
                    <li key={check.id}>{check.text}</li>
                  ))}
                </ul>
              </section>
            ) : null;
          })}
        </div>
      </details>
      <div className="unseen">
        <h3>What this survey did not see</h3>
        <p>{LIMITS_NOTE} Only the test with Google uses a real browser. And nobody can promise that an AI tool will quote a page.</p>
        {(skipped.length > 0 || notices.length > 0) && (
          <ul>
            {notices.map((notice) => (
              <li key={notice}>{notice}</li>
            ))}
            {skipped.map((check) => (
              <li key={check.id}>
                <strong>{check.text}.</strong> {check.reason}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
