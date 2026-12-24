import type { Metadata } from "next";
import { HomeLink } from "@/components/site/HomeLink";
import { SimplePage } from "@/components/site/SimplePage";

export const metadata: Metadata = { title: "No page here" };

export default function NotFound() {
  return (
    <SimplePage wide={["No page", "here"]} narrow={["No page", "here"]}>
      <p className="simple-lead">The line hangs over an empty spot. This address leads to nothing, so the link you followed is old or has a typing error.</p>
      <HomeLink className="button button-solid box">Go to the first page</HomeLink>
    </SimplePage>
  );
}
