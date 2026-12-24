import type { CSSProperties } from "react";
import { Heading } from "@/components/ui/Heading";
import { TEMPLATE_NOTE } from "@/lib/report/text";
import type { TemplateLook } from "@/lib/survey/types";

/** The signs of a common template look, as tags tied to the string. */
export function TemplateSection({ look }: { look: TemplateLook }) {
  const { score, signs, looked } = look;
  return (
    <section className="section template" data-empty={signs.length === 0 || undefined} data-field="b" data-band="" aria-labelledby="template-title">
      <span className="hang" data-hang="" />
      <div className="template-words">
        <Heading id="template-title" wide={signs.length ? ["Does it look", "like all the", "others?"] : ["Does it look like", "all the others?"]} narrow={["Does it look", "like all the", "others?"]} />
        <p className="template-score">
          <strong>{score}</strong>
          <span>of 100. 0 means no signs at all, 100 means every common sign at once.</span>
        </p>
        <p>{signs.length ? `We looked for ${looked} signs and found ${signs.length}.` : `We looked for ${looked} signs and found none. Somebody made decisions here.`}</p>
        <p>
          <strong>{TEMPLATE_NOTE}</strong> They do not change the lean.
        </p>
      </div>
      <ul className="tags">
        {signs.map((sign, index) => (
          <li key={sign.id} className="tag" style={{ "--turn": `${[-1.2, 0.9, -0.6, 1.4][index % 4]}deg` } as CSSProperties}>
            <div>
              <h3>{sign.title}</h3>
              <ul className="evidence">
                {sign.evidence.slice(0, 2).map((item, at) => (
                  <li key={at}>
                    {item.code ? <code>{item.text}</code> : <q>{item.text}</q>}
                    {item.note && <span className="evidence-note">{item.note}</span>}
                  </li>
                ))}
              </ul>
              <p>{sign.idea}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
