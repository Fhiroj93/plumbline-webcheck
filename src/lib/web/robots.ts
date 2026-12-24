/**
 * Reads robots.txt by the rules in RFC 9309, the same way Google does: the group with the most
 * specific name wins, and inside a group the longest matching path wins.
 */
export interface RobotsRule {
  allow: boolean;
  path: string;
  line: number;
}

export interface RobotsGroup {
  agents: string[];
  rules: RobotsRule[];
}

export interface Robots {
  groups: RobotsGroup[];
  sitemaps: string[];
}

export function parseRobots(text: string): Robots {
  const robots: Robots = { groups: [], sitemaps: [] };
  let group: RobotsGroup | null = null;
  let collectingNames = false;

  text
    .replace(/^\uFEFF/, "")
    .split(/\r\n|\r|\n/)
    .forEach((raw, index) => {
      const line = raw.replace(/#.*$/, "");
      const colon = line.indexOf(":");
      if (colon === -1) return;
      const field = line.slice(0, colon).trim().toLowerCase();
      const value = line.slice(colon + 1).trim();
      if (field === "sitemap") {
        if (value) robots.sitemaps.push(value);
      } else if (field === "user-agent") {
        // Several names in a row share the rules that follow them.
        if (!group || !collectingNames) robots.groups.push((group = { agents: [], rules: [] }));
        group.agents.push(value.toLowerCase());
        collectingNames = true;
      } else if (field === "allow" || field === "disallow") {
        collectingNames = false;
        // An empty Disallow means "nothing is off limits", so there is no rule to store.
        if (group && value) group.rules.push({ allow: field === "allow", path: value, line: index + 1 });
      }
    });
  return robots;
}

function pathMatches(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith("$");
  const parts = (anchored ? pattern.slice(0, -1) : pattern).split("*");
  if (!path.startsWith(parts[0])) return false;
  let at = parts[0].length;
  for (let i = 1; i < parts.length; i++) {
    const last = i === parts.length - 1;
    const found = last && anchored ? path.length - parts[i].length : path.indexOf(parts[i], at);
    if (found < at || (last && anchored && !path.endsWith(parts[i]))) return false;
    at = found + parts[i].length;
  }
  return !anchored || at === path.length;
}

export interface RobotsAnswer {
  allowed: boolean;
  /** The rule that decided it, if any rule matched. */
  rule?: RobotsRule;
  /** The name the rule was written for: the crawler itself or "*". */
  agent?: string;
}

export function robotsAnswer(robots: Robots, crawler: string, path: string): RobotsAnswer {
  const name = crawler.toLowerCase();
  const named = robots.groups.filter((group) => group.agents.includes(name));
  const groups = named.length ? named : robots.groups.filter((group) => group.agents.includes("*"));
  if (!groups.length) return { allowed: true };

  let best: RobotsRule | undefined;
  for (const rule of groups.flatMap((group) => group.rules)) {
    if (!pathMatches(rule.path, path)) continue;
    const longer = !best || rule.path.length > best.path.length;
    if (longer || (best && rule.path.length === best.path.length && rule.allow)) best = rule;
  }
  return { allowed: best?.allow ?? true, rule: best, agent: named.length ? name : "*" };
}
