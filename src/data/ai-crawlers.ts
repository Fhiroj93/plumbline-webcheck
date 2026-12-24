/** Crawlers of well-known AI tools, as named by the companies in their own documentation. */
export interface AiCrawler {
  name: string;
  company: string;
  /** "answers": finds pages to quote or link in answers. "training": collects text to build models. */
  use: "answers" | "training";
}

export const AI_CRAWLERS: AiCrawler[] = [
  { name: "OAI-SearchBot", company: "OpenAI (search in ChatGPT)", use: "answers" },
  { name: "ChatGPT-User", company: "OpenAI (when someone asks ChatGPT about a page)", use: "answers" },
  { name: "Claude-SearchBot", company: "Anthropic (search in Claude)", use: "answers" },
  { name: "Claude-User", company: "Anthropic (when someone asks Claude about a page)", use: "answers" },
  { name: "PerplexityBot", company: "Perplexity", use: "answers" },
  { name: "Perplexity-User", company: "Perplexity (when someone asks about a page)", use: "answers" },
  { name: "Bingbot", company: "Microsoft (Bing and Copilot)", use: "answers" },
  { name: "DuckAssistBot", company: "DuckDuckGo", use: "answers" },
  { name: "MistralAI-User", company: "Mistral", use: "answers" },
  { name: "GPTBot", company: "OpenAI", use: "training" },
  { name: "ClaudeBot", company: "Anthropic", use: "training" },
  { name: "Google-Extended", company: "Google (Gemini)", use: "training" },
  { name: "Applebot-Extended", company: "Apple", use: "training" },
  { name: "meta-externalagent", company: "Meta", use: "training" },
  { name: "Amazonbot", company: "Amazon", use: "training" },
  { name: "CCBot", company: "Common Crawl", use: "training" },
  { name: "Bytespider", company: "ByteDance", use: "training" },
];
