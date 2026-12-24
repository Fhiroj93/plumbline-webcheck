import { contactLinks, site } from "@/config/site";
import { HomeLink } from "./HomeLink";

/** The end of the page is the ground. The weight comes to rest on it, and everything is measured from there. */
export function Ground() {
  return (
    <footer className="ground" data-field="a" data-band="">
      <span className="hang" data-hang="" />
      <div className="ground-air">
        <HomeLink className="button button-solid box">Check an address</HomeLink>
        <span className="ground-zero" aria-hidden="true">
          <svg viewBox="0 0 30 26">
            <path d="M1 1h28L15 24.5z" />
          </svg>
          ±0.00
        </span>
      </div>
      <div className="ground-top" data-ground="" />
      <div className="ground-body">
        <div>
          <p className="ground-maker">Made by {site.author.name}</p>
          <p>Fhiroj teaches beginners to build with AI. Plumbline is free, needs no account, and its code is open under the MIT licence.</p>
        </div>
        <nav aria-label="Contact">
          {contactLinks.map(({ label, href }) => (
            <a key={href} className="link" href={href}>
              {label}
            </a>
          ))}
        </nav>
        <nav aria-label="Project">
          <a className="link" href={site.repo}>
            Read the code
          </a>
          <a className="link" href={`${site.repo}/issues`}>
            Report a problem
          </a>
          <a className="link" href={`${site.repo}/blob/main/LICENSE`}>
            MIT licence
          </a>
          <a className="link" href="/privacy">
            Privacy
          </a>
        </nav>
      </div>
    </footer>
  );
}
