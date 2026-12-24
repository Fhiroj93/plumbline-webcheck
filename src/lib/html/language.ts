import { countWords } from "./page";

/** Scripts that point to one language almost for certain. */
const SCRIPTS: [RegExp, string, string][] = [
  [/[\u0900-\u097f]/g, "hi", "Hindi"],
  [/[\u0980-\u09ff]/g, "bn", "Bengali"],
  [/[\u0a00-\u0a7f]/g, "pa", "Punjabi"],
  [/[\u0a80-\u0aff]/g, "gu", "Gujarati"],
  [/[\u0b80-\u0bff]/g, "ta", "Tamil"],
  [/[\u0c00-\u0c7f]/g, "te", "Telugu"],
  [/[\u0c80-\u0cff]/g, "kn", "Kannada"],
  [/[\u0d00-\u0d7f]/g, "ml", "Malayalam"],
  [/[\u0e00-\u0e7f]/g, "th", "Thai"],
  [/[\u0590-\u05ff]/g, "he", "Hebrew"],
  [/[\u0600-\u06ff]/g, "ar", "Arabic"],
  [/[\u0370-\u03ff]/g, "el", "Greek"],
  [/[\u0400-\u04ff]/g, "ru", "Russian"],
  [/[\uac00-\ud7af]/g, "ko", "Korean"],
  [/[\u3040-\u30ff]/g, "ja", "Japanese"],
  [/[\u4e00-\u9fff]/g, "zh", "Chinese"],
];

/** Other languages that use the same letters, so that Marathi or Ukrainian is not reported as a mistake. */
const SHARED: Record<string, string[]> = {
  hi: ["hi", "mr", "ne", "sa", "bho", "mai", "kok"],
  bn: ["bn", "as"],
  ar: ["ar", "fa", "ur", "ps", "sd", "ckb", "ug"],
  he: ["he", "iw", "yi"],
  ru: ["ru", "uk", "be", "bg", "sr", "mk", "kk", "ky", "mn", "tg"],
  ja: ["ja"],
  zh: ["zh", "yue"],
};

const COMMON_WORDS: Record<string, [string, string]> = {
  en: ["English", "the and of to is for with you this that are from your have not"],
  es: ["Spanish", "el los las una que para con por del más está como su sus pero"],
  fr: ["French", "le les des une est pour dans vous nous avec sur pas qui cette aux"],
  de: ["German", "der die das und ist für mit nicht ein eine auf den von zu sie"],
  pt: ["Portuguese", "os uma que para com não por mais são você como dos das seu ao"],
  it: ["Italian", "il gli una che per con non sono della più nel questo alla di è"],
  nl: ["Dutch", "het een van en voor met niet zijn op dat wij deze naar ook je"],
  id: ["Indonesian", "yang dan di untuk dengan ini dari anda adalah pada tidak akan kami itu bisa"],
};

export interface LanguageGuess {
  code: string;
  name: string;
  /** Codes that would also be right. */
  accepts: string[];
  certain: boolean;
}

/** Guesses the main language of a text. Returns null when there is too little to go on. */
export function guessLanguage(text: string): LanguageGuess | null {
  const sample = text.slice(0, 60_000);
  const letters = sample.match(/\p{L}/gu)?.length ?? 0;
  if (letters < 80) return null;
  const counts = SCRIPTS.map(([pattern, code, name]) => ({ code, name, share: (sample.match(pattern)?.length ?? 0) / letters }));
  // Japanese mixes its own letters with Chinese characters, so a fair share of kana settles it.
  const kana = counts.find((item) => item.code === "ja");
  const best = kana && kana.share > 0.1 ? kana : counts.reduce((a, b) => (b.share > a.share ? b : a));
  if (best.share > (best.code === "ja" ? 0.1 : 0.5)) return { code: best.code, name: best.name, accepts: SHARED[best.code] ?? [best.code], certain: true };

  if (countWords(sample) < 60) return null;
  const words = sample.toLowerCase().match(/[\p{L}]+/gu) ?? [];
  const hits = Object.entries(COMMON_WORDS)
    .map(([code, [name, list]]) => {
      const known = new Set(list.split(" "));
      return { code, name, hits: words.filter((word) => known.has(word)).length };
    })
    .sort((a, b) => b.hits - a.hits);
  const [first, second] = hits;
  if (first.hits < 15 || first.hits < second.hits * 2) return null;
  return { code: first.code, name: first.name, accepts: [first.code], certain: false };
}
