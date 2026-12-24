import { site } from "@/config/site";
import { HomeLink } from "./HomeLink";
import { ThemeCord } from "./ThemeCord";

/** Lies on the first screen and scrolls away with it. The name is on the drawing side, the rest on the reading side. */
export function Header() {
  return (
    <header className="site-header">
      <a href="#main" className="skip button button-solid box" data-field="b">
        Skip to the content
      </a>
      <div data-field="a">
        <HomeLink className="wordmark">{site.name}</HomeLink>
      </div>
      <div data-field="b">
        <a className="link" href={site.repo} aria-label="Code on GitHub">
          Code<span className="header-long"> on GitHub</span>
        </a>
        <ThemeCord />
      </div>
    </header>
  );
}
