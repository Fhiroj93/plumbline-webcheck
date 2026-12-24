"use client";

import { SimplePage } from "@/components/site/SimplePage";
import { site } from "@/config/site";

export default function ErrorPage({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <SimplePage wide={["The line", "got tangled"]} narrow={["The line", "got tangled"]}>
      <p className="simple-lead">Something broke on our side, not on your website. Try again. If it happens twice, tell us what you did and we will fix it.</p>
      <div className="simple-actions">
        <button type="button" className="button button-solid box" onClick={retry}>
          Try again
        </button>
        <a className="link" href={`${site.repo}/issues`}>
          Report the problem
        </a>
      </div>
    </SimplePage>
  );
}
