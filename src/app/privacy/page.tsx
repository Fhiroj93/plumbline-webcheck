import type { Metadata } from "next";
import { SimplePage } from "@/components/site/SimplePage";
import { site } from "@/config/site";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What happens to the address you type into Plumbline.",
  alternates: { canonical: "/privacy" },
};

export default function Privacy() {
  return (
    <SimplePage wide={["What happens", "to your", "address"]} narrow={["What happens", "to your address"]}>
      <h2>Our server reads the page</h2>
      <p>When you type an address, our server asks for that page, its files and some of its links, like a browser would. The owner of that site sees a visit from “Plumbline”, not from you. The report goes back to your browser. We do not store the address, the page or the report.</p>
      <h2>Google tests it too</h2>
      <p>After the check, our server gives the same address to Google PageSpeed Insights and shows you the answer. Google learns the address, but not who asked.</p>
      <h2>What stays in your browser</h2>
      <p>One word: light or dark, if you have pulled the cord. There are no cookies, no accounts, no ads and no tracking.</p>
      <h2>What the hosting company sees</h2>
      <p>
        This site runs on Vercel, which keeps technical logs for a short time. They can hold your IP address and the page you asked for, as with every website. Our own code keeps your IP address in memory for ten minutes, only to stop somebody from running hundreds of checks. If a report is open, the
        address you checked is part of the link in your address bar. Whoever gets that link can see it.
      </p>
      <h2>Private pages</h2>
      <p>Do not check addresses with secrets in them, such as links to reset a password. Pages behind a login cannot be checked.</p>
      <h2>Questions</h2>
      <p>
        Write to{" "}
        <a className="link" href={`mailto:${site.author.email}`}>
          {site.author.email}
        </a>
        , or{" "}
        <a className="link" href={site.repo}>
          read the code
        </a>
        . Everything on this page can be looked up there.
      </p>
    </SimplePage>
  );
}
