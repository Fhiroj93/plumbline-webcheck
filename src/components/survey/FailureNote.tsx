"use client";

import { useState, type FormEvent } from "react";
import { app } from "@/lib/app/app-store";
import type { Failure } from "@/lib/survey/types";

/** What went wrong, what to do now, and a field to try the next address at once. */
export function FailureNote({ failure, address }: { failure: Failure; address: string }) {
  const [next, setNext] = useState(address);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (next.trim()) app.check(next.trim());
  };
  return (
    <div className="failure" role="alert">
      <h1>{failure.title}</h1>
      <p>{failure.message}</p>
      {failure.next.length > 0 && (
        <ul>
          {failure.next.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ul>
      )}
      {failure.tryInstead && (
        <button type="button" className="button button-solid box" onClick={() => app.check(failure.tryInstead!)}>
          Try {failure.tryInstead.replace(/^https?:\/\//, "").replace(/\/$/, "")}
        </button>
      )}
      <form onSubmit={submit}>
        <label htmlFor="next-address">Another address</label>
        <div className="field-row">
          <input id="next-address" className="field" value={next} onChange={(event) => setNext(event.target.value)} inputMode="url" autoComplete="url" autoCapitalize="none" spellCheck={false} maxLength={2000} />
          <button type="submit" className="button box">
            Drop the line
          </button>
        </div>
      </form>
      {failure.detail && (
        <details>
          <summary>Technical detail</summary>
          <code>{failure.detail}</code>
        </details>
      )}
    </div>
  );
}
