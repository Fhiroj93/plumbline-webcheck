import { Heading } from "@/components/ui/Heading";
import { count } from "@/lib/numbers";
import type { LinkState, Report, TechKind, TestedLink } from "@/lib/survey/types";

const WORDS: Record<LinkState, string> = { ok: "works", moved: "moved", broken: "leads nowhere", unsure: "could not check", untested: "not tested" };

const KINDS: Record<TechKind, string> = {
  framework: "Framework", cms: "Content system", shop: "Shop", builder: "Website builder", "ai-builder": "AI website builder", hosting: "Hosting and delivery", language: "Language",
  analytics: "Visitor statistics", ads: "Advertising and email", fonts: "Fonts and icons", styling: "Styling", library: "Library", support: "Help and booking", payments: "Payments",
  media: "Media and maps", consent: "Cookie consent", security: "Protection", monitoring: "Error tracking",
};

function LinkRow({ link }: { link: TestedLink }) {
  return (
    <li data-state={link.state}>
      <span className="link-answer">{link.answer || WORDS[link.state]}</span>
      <span className="link-name">{link.text || "Link without words"}</span>
      <span className="link-url">
        {link.url}
        {link.line > 0 && `, line ${link.line}`}
      </span>
    </li>
  );
}

/** Every tested link as one mark on a ruler, and what the page is built with. */
export function LinksSection({ report }: { report: Report }) {
  const { links, linkTotal, technologies } = report;
  const tested = links.filter((link) => link.state !== "untested");
  const number = (state: LinkState) => tested.filter((link) => link.state === state).length;
  const rest = tested.filter((link) => link.state === "broken" || link.state === "moved" || link.state === "unsure");
  const summary = [`${count(tested.length, "link")} tested`, linkTotal > tested.length ? `of ${linkTotal} on the page` : "", `${number("ok")} ${number("ok") === 1 ? "works" : "work"}`, number("moved") ? `${number("moved")} moved` : "", number("broken") ? `${number("broken")} ${number("broken") === 1 ? "leads" : "lead"} nowhere` : "", number("unsure") ? `${number("unsure")} could not be checked` : ""].filter(Boolean).join(", ");

  return (
    <section className="section links" data-field="a" data-band="" aria-labelledby="links-title">
      <span className="hang" data-hang="" />
      <Heading id="links-title" wide={["Where the links lead"]} narrow={["Where the", "links lead"]} />
      <p className="links-summary">{tested.length ? `${summary}.` : "There was no link we could test."}</p>
      <div className="link-ruler" aria-hidden="true">
        {tested.map((link, index) => (
          <i key={index} data-state={link.state} title={`${link.text || link.url}: ${link.answer || WORDS[link.state]}`} />
        ))}
      </div>
      {rest.length > 0 && (
        <ul className="link-list">
          {rest.slice(0, 14).map((link, index) => (
            <LinkRow key={index} link={link} />
          ))}
        </ul>
      )}
      <div className="parts">
        <h3>What it is built with</h3>
        {technologies.length ? (
          <dl>
            {technologies.map((item) => (
              <div key={item.name}>
                <dt>
                  {item.name}
                  {item.version && ` ${item.version}`}
                </dt>
                <dd>{KINDS[item.kind]}</dd>
                <dd className="parts-evidence">{item.evidence}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p>We recognised nothing in the headers, the markup or the file names. It may be made by hand.</p>
        )}
      </div>
    </section>
  );
}
