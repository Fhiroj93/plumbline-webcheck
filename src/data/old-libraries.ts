/**
 * Old versions of popular libraries with publicly known security holes. Only versions that can be
 * read from a file name count, so the check never guesses.
 */
export interface OldLibrary {
  name: string;
  /** Finds the version in the address of a script. The first group must be the version number. */
  pattern: RegExp;
  /** The first version without the known holes. */
  safeFrom: string;
  reason: string;
}

export const OLD_LIBRARIES: OldLibrary[] = [
  {
    name: "jQuery",
    pattern: /(?:\/jquery@|\/jquery\/|\/jquery[-.])(\d+\.\d+\.\d+)(?=\/|[-.](?:slim|min|js)|$)/i,
    safeFrom: "3.5.0",
    reason: "Versions before 3.5.0 can run code hidden in HTML (CVE-2020-11022 and CVE-2020-11023).",
  },
  {
    name: "jQuery UI",
    pattern: /(?:\/jquery-ui@|\/jqueryui\/|\/jquery-ui[-.\/])(\d+\.\d+\.\d+)/i,
    safeFrom: "1.13.2",
    reason: "Versions before 1.13.2 can run code from texts they should only show (CVE-2022-31160 and others).",
  },
  {
    name: "Bootstrap 3",
    pattern: /(?:\/bootstrap@|\/bootstrap\/|\/bootstrap[-.])(3\.\d+\.\d+)(?=\/|[-.](?:min|js)|$)/i,
    safeFrom: "3.4.1",
    reason: "Versions of Bootstrap 3 before 3.4.1 can run code hidden in tooltips (CVE-2019-8331).",
  },
  {
    name: "Bootstrap 4",
    pattern: /(?:\/bootstrap@|\/bootstrap\/|\/bootstrap[-.])(4\.\d+\.\d+)(?=\/|[-.](?:min|js|bundle)|$)/i,
    safeFrom: "4.3.1",
    reason: "Versions of Bootstrap 4 before 4.3.1 can run code hidden in tooltips (CVE-2019-8331).",
  },
  {
    name: "AngularJS",
    pattern: /(?:\/angularjs\/|\/angular(?:js)?@|\/angular[-.])(1\.\d+\.\d+)(?=\/|[-.](?:min|js)|$)/i,
    safeFrom: "2.0.0",
    reason: "AngularJS 1 has had no security updates since January 2022.",
  },
  {
    name: "Moment.js",
    pattern: /(?:\/moment@|\/moment(?:\.js)?\/)(\d+\.\d+\.\d+)(?=\/)/i,
    safeFrom: "2.29.4",
    reason: "Versions before 2.29.4 can be frozen by a very long date (CVE-2022-31129).",
  },
];

export function isOlder(version: string, than: string): boolean {
  const [a, b] = [version, than].map((text) => text.split(".").map(Number));
  for (let i = 0; i < 3; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) < (b[i] ?? 0);
  return false;
}
