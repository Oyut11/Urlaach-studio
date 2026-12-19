/**
 * Standalone Mongolian Syllable Budgeting & Spoken-Dialogue Style Guard
 * Adapted for Urlaach Studio — runs instantaneously in the browser on every Storyboard shot.
 */

export type SyllableFitResult = {
  durationSec: number;
  estimatedSyllables: number;
  maxSyllables: number;
  estimatedDurationSec: number;
  fits: boolean;
  overflowRatio: number;
};

export type StyleFinding = {
  code: string;
  severity: "error" | "warning";
  excerpt: string;
  messageMn: string;
  messageEn: string;
};

const LONG_OR_DIPHTHONG_RE = /(?:аа|ээ|оо|уу|өө|үү|ий|ы|ай|ой|уй|үй|эй|яа|еэ|ёо|юу|юү)/gi;
const SINGLE_VOWEL_RE = /[аэиоуөүяеёю]/gi;
const WORD_RE = /[А-Яа-яӨөҮүЁёA-Za-z0-9]+/g;

const STORYBOOK_RE = /(?:^|[^А-Яа-яӨөҮү])(бөлгөө|авай|ажгуу|ажээ|хэмээн\s+өгүүлэв|гэж\s+хэлэв)(?![А-Яа-яӨөҮү])/gi;
const HARIN_COMMA_RE = /,\s*харин(?![А-Яа-яӨөҮү])/i;
const GUILLEMET_RE = /[«»]/;
const FORBIDDEN_PUNCT_RE = /[;—–]/;
const PASSIVE_GD_RE = /[А-Яа-яӨөҮү]{2,}гд(?:эх|сэн|сан|сон|сөн|жээ|в|лаа|лээ|лоо|лөө|эж|аж|ож|өж)\b/gi;
const NOMINALIZER_LT_RE = /[А-Яа-яӨөҮү]{3,}лт(?:ын|ийн|тай|гүй|аар|ээр|ыг|ийг)?(?![А-Яа-яӨөҮү])/gi;

export function countMongolianSyllables(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  const longMatches = cleaned.match(LONG_OR_DIPHTHONG_RE) ?? [];
  const remainder = cleaned.replace(LONG_OR_DIPHTHONG_RE, " ");
  const shortMatches = remainder.match(SINGLE_VOWEL_RE) ?? [];
  const weighted = shortMatches.length + Math.round(longMatches.length * 1.35);
  if (weighted === 0) return (cleaned.match(WORD_RE) ?? []).length;
  return weighted;
}

export function checkSyllableFit(
  mnText: string,
  durationSec: number,
  speakerWps = 3.2,
): SyllableFitResult {
  const safeDur = Math.max(0.5, durationSec);
  const sps = Math.max(4.5, Math.min(11.5, speakerWps * 2.35));
  const maxSyllables = Math.max(3, Math.round(safeDur * sps * 0.94));
  const estimatedSyllables = countMongolianSyllables(mnText);
  const estimatedDurationSec = Number((estimatedSyllables / sps).toFixed(1));
  const overflowRatio = Number((estimatedSyllables / Math.max(1, maxSyllables)).toFixed(2));
  return {
    durationSec: safeDur,
    estimatedSyllables,
    maxSyllables,
    estimatedDurationSec,
    fits: estimatedSyllables <= maxSyllables,
    overflowRatio,
  };
}

export function auditMongolianLine(text: string): StyleFinding[] {
  const findings: StyleFinding[] = [];
  const cleaned = text.trim();
  if (!cleaned) return findings;

  const storybook = cleaned.match(STORYBOOK_RE);
  if (storybook) {
    findings.push({
      code: "STORYBOOK_CADENCE",
      severity: "error",
      excerpt: storybook[0].trim(),
      messageMn: "Үлгэрийн хүүрнэл маягийн төгсгөлийг амьд ярианы хэллэгээр солино уу.",
      messageEn: "Replace storybook narration ending with natural spoken dialogue.",
    });
  }

  if (HARIN_COMMA_RE.test(cleaned)) {
    findings.push({
      code: "HARIN_COMMA",
      severity: "error",
      excerpt: ", харин",
      messageMn: "\"харин\"-ийн өмнө таслал тавихгүй; өгүүлбэрээ цэгээр дуусгаад \"Харин ...\" гэж эхлүүлнэ үү.",
      messageEn: "Do not place a comma before 'харин'; end with '.' and start 'Харин ...'.",
    });
  }

  if (GUILLEMET_RE.test(cleaned)) {
    findings.push({
      code: "GUILLEMET_QUOTE",
      severity: "warning",
      excerpt: "«»",
      messageMn: "«...» хашилт биш, энгийн давхар \"...\" хашилт ашиглана уу.",
      messageEn: 'Use standard double quotes ("...") instead of guillemets.',
    });
  }

  if (FORBIDDEN_PUNCT_RE.test(cleaned)) {
    findings.push({
      code: "WESTERN_PUNCT",
      severity: "warning",
      excerpt: "; / —",
      messageMn: "Ярианы хадмалд цэгтэй таслал (;) болон урт зураас (—) хэрэглэхээс зайлсхийнэ үү.",
      messageEn: "Avoid semicolons (;) and em/en dashes in spoken Mongolian.",
    });
  }

  const gd = cleaned.match(PASSIVE_GD_RE) ?? [];
  if (gd.length >= 2) {
    findings.push({
      code: "EXCESSIVE_PASSIVE_GD",
      severity: "warning",
      excerpt: gd.slice(0, 2).join(", "),
      messageMn: "\"-гд-\" идэвхгүй хэвийг багасгаж, идэвхтэй үйл үгээр найруулна уу.",
      messageEn: "Reduce '-гд-' passive suffixes; use active phrasing.",
    });
  }

  const lt = cleaned.match(NOMINALIZER_LT_RE) ?? [];
  if (lt.length >= 2) {
    findings.push({
      code: "ARTIFICIAL_LT",
      severity: "warning",
      excerpt: lt.slice(0, 2).join(", "),
      messageMn: "\"-лт\" дагавартай хиймэл нэр үгийг багасгаж, байгалийн үйл үг ашиглана уу.",
      messageEn: "Minimize '-лт' nominalizations; use natural verbs.",
    });
  }

  return findings;
}
