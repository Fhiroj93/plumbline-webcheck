/** Everything you need to change to make this project your own is in this file. */
export const site = {
  name: "Plumbline",
  title: "Plumbline: is your website straight?",
  description: "A free website checker. Paste an address to see what leans in search, speed, safety and access, and how to fix it.",
  /** The address of the live site, used for link previews and the sitemap. */
  url: "https://plumbline-webcheck.vercel.app",
  repo: "https://github.com/Fhiroj93/plumbline-webcheck",
  author: {
    name: "Fhiroj Shaik",
    brand: "Learn with Fhiroj",
    github: "https://github.com/Fhiroj93",
    email: "fhirojshaik231@gmail.com",
    courses: "https://learn-with-fhiroj-courses.netlify.app/",
    youtube: "https://www.youtube.com/@lwf_123f",
    instagram: "https://www.instagram.com/learn.with.fhiroj/",
  },
} as const;

export const contactLinks = [
  { label: "GitHub", href: site.author.github },
  { label: "Email", href: `mailto:${site.author.email}` },
  { label: "Free AI courses", href: site.author.courses },
  { label: "YouTube", href: site.author.youtube },
  { label: "Instagram", href: site.author.instagram },
] as const;
