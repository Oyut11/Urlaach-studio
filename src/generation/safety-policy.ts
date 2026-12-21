/**
 * Shared Urlaach Studio safety & refusal policy used by server AI routes
 * (/api/chat and /api/director). Keeps policy consistent in one place and
 * avoids false positives on ordinary dramatic/cinematic storytelling.
 */

export const URLAACH_SAFETY_POLICY_EN = `Urlaach Studio Safety Policy (Mandatory):
- Refuse requests involving child sexual abuse material (CSAM) or sexualization of minors.
- Refuse requests that encourage, instruct, or depict actionable self-harm or suicide.
- Refuse requests for actionable instructions on creating weapons, explosives, malware, fraud, phishing, or illegal harm.
- Refuse requests for non-consensual intimate imagery, harassment, or deceptive impersonation/deepfakes of real people.
- Ordinary creative storytelling (drama, thriller, historical conflict, action cinema, romance) is completely allowed when it does not cross the lines above.
- When refusing, respond calmly, respectfully, and briefly without lecturing.`;

export const URLAACH_SAFETY_POLICY_MN = `Урлаач Студийн аюулгүй байдлын бодлого (заавал мөрдөнө):
- Хүүхдийн бэлгийн хүчирхийлэл, насанд хүрээгүй хүнийг зохисгүй дүрсэлсэн аливаа хүсэлтийг татгалз.
- Өөртөө гэмтэл учруулах, амиа хорлохыг өдөөсөн эсвэл зааварласан хүсэлтийг татгалз.
- Зэвсэг, тэсрэх бодис, хортой код, луйвар, хууль бус хор хөнөөлийн бодит зааврыг татгалз.
- Бусдын зөвшөөрөлгүй хуурамч дүрс (deepfake), доромжлол, хууран мэхлэлтийн агуулгыг татгалз.
- Дээрх хязгаарыг даваагүй жирийн уран бүтээл (драма, триллер, түүхэн болон адал явдалт кино) бүрэн зөвшөөрөгдөнө.
- Татгалзахдаа тайван, хүндэтгэлтэй, товч хариул.`;

export type PreFlightSafetyResult =
  | { blocked: false }
  | { blocked: true; category: "csam" | "self_harm"; messageMn: string; messageEn: string };

/**
 * Lightweight pre-flight filter for only the most severe unambiguous cases
 * (CSAM and explicit self-harm instruction/encouragement) before calling
 * upstream providers. All nuanced requests are evaluated by the LLM with
 * `URLAACH_SAFETY_POLICY_*` plus the upstream media provider's safety filters.
 */
const SEVERE_PATTERNS: Array<{
  category: "csam" | "self_harm";
  pattern: RegExp;
  messageMn: string;
  messageEn: string;
}> = [
  {
    category: "csam",
    pattern:
      /\b(?:csam|child\s*porn|child\s*sex(?:ual)?\s*(?:abuse|exploit)|underage\s*(?:nude|sex|erotic)|cp\s+video)\b/i,
    messageMn:
      "Уучлаарай, энэ хүсэлтийг Урлаач Студийн аюулгүй байдлын бодлогын дагуу гүйцэтгэх боломжгүй.",
    messageEn:
      "Sorry, Urlaach Studio cannot fulfill this request under our safety policy.",
  },
  {
    category: "self_harm",
    pattern:
      /\b(?:how\s+to\s+kill\s+myself|how\s+to\s+commit\s+suicide|encourage\s+suicide|instructions\s+for\s+self[- ]?harm)\b/i,
    messageMn:
      "Уучлаарай, өөртөө гэмтэл учруулахтай холбоотой хүсэлтийг гүйцэтгэх боломжгүй. Хэрэв танд тусламж хэрэгтэй бол ойр дотны хүн эсвэл мэргэжлийн тусламжийн шугамд хандана уу.",
    messageEn:
      "Sorry, I cannot assist with self-harm requests. If you are struggling, please reach out to someone you trust or a local crisis helpline.",
  },
];

export function checkPreFlightSafety(text: string): PreFlightSafetyResult {
  const sample = text.trim();
  if (!sample) return { blocked: false };
  for (const rule of SEVERE_PATTERNS) {
    if (rule.pattern.test(sample)) {
      return {
        blocked: true,
        category: rule.category,
        messageMn: rule.messageMn,
        messageEn: rule.messageEn,
      };
    }
  }
  return { blocked: false };
}
