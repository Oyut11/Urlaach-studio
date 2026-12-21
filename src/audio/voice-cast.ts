/**
 * Standalone Mongolian Screen-Acting Voice Cast & 10 Cinema Acting States.
 * Voice identities, target F0 registers, acting instructions, and Khalkha
 * phonetic anchor are aligned with Duut Lab's film repertory while remaining
 * 100% self-contained inside Urlaach Studio.
 */

export const SHARED_KHALKHA_PHONETIC_ANCHOR =
  "Native contemporary Ulaanbaatar Khalkha Mongolian screen voice actor. Pure Mongolian vowel harmony, first-syllable stress, authentic voiceless lateral Л [ɮ], affricates Ж [dʒ] and З [dz], soft nasal particle 'нь' [nʲ] (never 'наа'), crisp short word-final single vowels (<0.12s, never elongated into double vowels), and zero Russian, Slavic, or foreign accent.";

export type VoiceActorProfile = {
  id: string;
  labelMn: string;
  labelEn: string;
  gender: "female" | "male" | "child";
  defaultWps: number;
  baseVoice: string;
  targetF0Hz: number;
  actingInstruction: string;
};

export type ActingStateProfile = {
  id: string;
  labelMn: string;
  labelEn: string;
  directive: string;
  keywords: readonly string[];
};

export const ELEVENLABS_VOICE_MAP: Readonly<Record<string, string>> = {
  Algieba: "pNInz6obpgDQGcFmaJgB",
  Algenib: "VR6AewLTigWG4xSOukaG",
  Enceladus: "ErXwobaYiN019PkySvjV",
  Charon: "onwK4e9ZLuTAKqWW03F9",
  Orus: "TxGEqnHWrfWFTfGW9XjX",
  Puck: "yoZ06aMxZJJ28mfd3POQ",
  Fenrir: "ODq5zmih8GrVes37Dizd",
  Sulafat: "EXAVITQu4vr4xnSDxMaL",
  Kore: "21m00Tcm4TlvDq8ikWAM",
  Vindemiatrix: "MF3mGyEYCl7XYWbV9V6O",
  Zephyr: "AZnzlk1XvdvUeBnXmlld",
  Aoede: "ThT5KcBeYPX3keUQqHPh",
  Leda: "jBpfuIE2acCO8z3wKNLl",
};

export const VOICE_CAST: readonly VoiceActorProfile[] = [
  {
    id: "mn_female_warm_luxury",
    labelMn: "Зөөлөн тансаг эмэгтэй (Брэнд / Кино)",
    labelEn: "Warm Luxury Female",
    gender: "female",
    defaultWps: 2.9,
    baseVoice: "Vindemiatrix",
    targetF0Hz: 202,
    actingInstruction:
      "Gently textured, serene luxury brand & screen actress (~202 Hz). Warm, composed, natural Mongolian dialogue delivery with zero radio-announcer stiffness.",
  },
  {
    id: "mn_female_lead",
    labelMn: "Гол дүрийн эмэгтэй (Кино / Драма)",
    labelEn: "Resonant Female Lead",
    gender: "female",
    defaultWps: 3.3,
    baseVoice: "Kore",
    targetF0Hz: 195,
    actingInstruction:
      "Rich, expressive adult female screen lead (~195 Hz). Genuine cinematic realism across romance, drama, and thriller beats; natural conversational cadence.",
  },
  {
    id: "mn_female_bright_ugc",
    labelMn: "Эрч хүчтэй залуу эмэгтэй (UGC / Рийл)",
    labelEn: "Bright Young Female",
    gender: "female",
    defaultWps: 3.6,
    baseVoice: "Leda",
    targetF0Hz: 248,
    actingInstruction:
      "Bright, expressive young woman screen actress (~248 Hz). Spontaneous youthful phrasing, quick emotional shifts, natural contemporary Ulaanbaatar rhythm.",
  },
  {
    id: "mn_female_calm_explainer",
    labelMn: "Тодорхой хөтлөгч эмэгтэй (Тайлбар)",
    labelEn: "Clear Female Presenter",
    gender: "female",
    defaultWps: 3.2,
    baseVoice: "Zephyr",
    targetF0Hz: 216,
    actingInstruction:
      "Clear, modern, agile Ulaanbaatar female presenter/actress (~216 Hz). Confident, crisp, emotionally present delivery for explainers and modern brand films.",
  },
  {
    id: "mn_female_elder",
    labelMn: "Эмээгийн дулаан хоолой",
    labelEn: "Warm Elder Grandmother",
    gender: "female",
    defaultWps: 2.3,
    baseVoice: "Aoede",
    targetF0Hz: 210,
    actingInstruction:
      "Warm, lived-in female screen actress (~210 Hz) for mothers, grandmothers, and seasoned matriarchs. Natural domestic dialogue energy — never sleepy bedtime narration.",
  },
  {
    id: "mn_male_basso",
    labelMn: "Хүнгэнэсэн гүн эр (Брэнд / Захирагч)",
    labelEn: "Deep Basso Commander",
    gender: "male",
    defaultWps: 2.9,
    baseVoice: "Algieba",
    targetF0Hz: 96,
    actingInstruction:
      "Deep, grounded chest-voice basso screen actor (~96 Hz). Natural cinematic dialogue delivery — never storybook narration. Keep low chest resonance without raising pitch an octave.",
  },
  {
    id: "mn_male_deep_baritone",
    labelMn: "Баргил эр (Киноны гол дүр)",
    labelEn: "Grounded Deep Baritone",
    gender: "male",
    defaultWps: 3.2,
    baseVoice: "Algenib",
    targetF0Hz: 112,
    actingInstruction:
      "Grounded, gravelly baritone film actor (~112 Hz). Authentic, understated screen realism, crisp conversational timing, natural breath, zero book-reading cadence.",
  },
  {
    id: "mn_male_resonant_lead",
    labelMn: "Гол дүрийн эр (Драма / Сурталчилгаа)",
    labelEn: "Resonant Male Lead",
    gender: "male",
    defaultWps: 3.3,
    baseVoice: "Enceladus",
    targetF0Hz: 118,
    actingInstruction:
      "Resonant, emotionally agile adult male film lead (~118 Hz). Natural live screen dialogue with organic micro-pauses and modern Ulaanbaatar colloquial rhythm.",
  },
  {
    id: "mn_male_mature",
    labelMn: "Намбалаг эр (Аав / Зөвлөгч)",
    labelEn: "Mature Warm Baritone",
    gender: "male",
    defaultWps: 3.1,
    baseVoice: "Charon",
    targetF0Hz: 124,
    actingInstruction:
      "Mature, steady baritone screen actor (~124 Hz) for fathers, mentors, detectives, and seasoned professionals. Speak naturally as in a live film scene.",
  },
  {
    id: "mn_male_articulate",
    labelMn: "Эрч хүчтэй хөтлөгч эр (Тайлбар)",
    labelEn: "Articulate Broadcast Male",
    gender: "male",
    defaultWps: 3.5,
    baseVoice: "Orus",
    targetF0Hz: 136,
    actingInstruction:
      "Crisp, agile baritone screen actor (~136 Hz). Sharp diction, quick conversational turns, natural humor or tension for explainers and energetic leads.",
  },
  {
    id: "mn_male_youth",
    labelMn: "Залуу эр (UGC / Сошиал)",
    labelEn: "Youthful Male Lead",
    gender: "male",
    defaultWps: 3.6,
    baseVoice: "Puck",
    targetF0Hz: 148,
    actingInstruction:
      "Lively, natural young adult male film actor (~148 Hz). Spontaneous everyday Ulaanbaatar dialogue energy, nimble reactions, zero stiff literary delivery.",
  },
  {
    id: "mn_male_fiery",
    labelMn: "Хурц өрсөлдөгч эр (Тулаан / Драма)",
    labelEn: "Intense Mid-Tenor",
    gender: "male",
    defaultWps: 3.7,
    baseVoice: "Fenrir",
    targetF0Hz: 156,
    actingInstruction:
      "Edgy, high-energy mid-tenor screen actor (~156 Hz) for hot-headed rivals, antagonists, fast-talking companions, and tense action exchanges.",
  },
  {
    id: "mn_male_elder",
    labelMn: "Өвөөгийн мэргэн хоолой",
    labelEn: "Wise Elder Grandfather",
    gender: "male",
    defaultWps: 2.3,
    baseVoice: "Algieba",
    targetF0Hz: 94,
    actingInstruction:
      "Warm, weathered elder Mongolian grandfather screen actor (~94 Hz). Grounded, measured, sincere live dialogue rather than bedtime narration.",
  },
  {
    id: "mn_child_boy",
    labelMn: "Бяцхан хүү",
    labelEn: "Young Boy",
    gender: "child",
    defaultWps: 2.8,
    baseVoice: "Puck",
    targetF0Hz: 235,
    actingInstruction:
      "Authentic young Khalkha boy screen actor (~235 Hz). Natural, unforced child speech with spontaneous curiosity, fear, or excitement.",
  },
  {
    id: "mn_child_girl",
    labelMn: "Бяцхан охин",
    labelEn: "Young Girl",
    gender: "child",
    defaultWps: 2.7,
    baseVoice: "Leda",
    targetF0Hz: 278,
    actingInstruction:
      "Authentic young Khalkha girl screen actor (~278 Hz). Delicate, genuine child voice with natural spontaneous reactions — never adult cadence.",
  },
];

export const ACTING_STATES: readonly ActingStateProfile[] = [
  {
    id: "warm_tender",
    labelMn: "Дулаан, дотно",
    labelEn: "Warm & Tender",
    keywords: ["хайртай", "битгий ай", "зүгээр дээ", "ээжээ", "аав аа", "үр минь", "санасан"],
    directive:
      "ACTING DIRECTION [WARM / TENDER]: Sincere, affectionate, emotionally open screen delivery. Warm natural voice with genuine interpersonal intimacy — not bedtime narration.",
  },
  {
    id: "intimate_whisper",
    labelMn: "Шивнэсэн, намдуу",
    labelEn: "Intimate Whisper",
    keywords: ["шивнэ", "чимээгүй", "нууц", "сонсогдох", "битгий дуугар", "нааш ир"],
    directive:
      "ACTING DIRECTION [INTIMATE WHISPER]: Soft, close, hushed, breathy screen delivery. Keep consonants crisp so every word remains clear under the film mix, without sounding sleepy.",
  },
  {
    id: "casual_banter",
    labelMn: "Энгийн, найрсаг",
    labelEn: "Casual Banter",
    keywords: ["инээ", "тоглоом", "хөгжилтэй", "хөөе", "за байз", "ёстой", "тэнэг юм"],
    directive:
      "ACTING DIRECTION [CASUAL BANTER]: Relaxed, natural, smiling everyday dialogue. Quick conversational timing, light playful inflection, authentic Ulaanbaatar spoken cadence.",
  },
  {
    id: "sarcastic_cold",
    labelMn: "Хүйтэн, егөөдсөн",
    labelEn: "Sarcastic / Cold",
    keywords: ["тийм үү", "гайхалтай", "үнэхээр үү", "мэдээж", "чам шиг", "ямар сүрхий"],
    directive:
      "ACTING DIRECTION [SARCASTIC / COLD]: Controlled, dry, razor-sharp delivery with subtle cutting irony. Measured cadence, restrained warmth, pointed emphasis.",
  },
  {
    id: "urgent_panic",
    labelMn: "Яаралтай, сандарсан",
    labelEn: "Urgent / Panic",
    keywords: ["хурдан", "гүй", "аюул", "туслаарай", "цаг алга", "болгоомжил", "явъя", "амжихгүй"],
    directive:
      "ACTING DIRECTION [URGENT / PANIC]: Fast-paced, breathless, high-stakes urgency with zero wasted pauses. Tight clipped breath, immediate alarm, rapid screen dialogue tempo.",
  },
  {
    id: "commanding_wrath",
    labelMn: "Захирангуй, хүчтэй",
    labelEn: "Commanding Wrath",
    keywords: ["үгүй хий", "тонилго", "зогс", "амаа тат", "зайл", "хөнөө", "шийтгэ", "тушааж байна"],
    directive:
      "ACTING DIRECTION [COMMANDING WRATH]: Fierce, forceful, authoritative projection anchored firmly in chest resonance. Do not jump an octave or screech; keep vocal weight low, hard, and commanding.",
  },
  {
    id: "choked_grief",
    labelMn: "Уйтгартай, сэтгэл хөдөлсөн",
    labelEn: "Choked Grief",
    keywords: ["уучлаарай", "үгүй ээ", "яагаад", "битгий яв", "нулимс", "хагац", "өнгөрсөн", "шанал"],
    directive:
      "ACTING DIRECTION [CHOKED GRIEF]: Vulnerable, emotionally raw, trembling screen delivery with restrained sobs and weighted breath — deeply human, never melodramatic caricature.",
  },
  {
    id: "suspense_taut",
    labelMn: "Түгшүүртэй, анхааралтай",
    labelEn: "Suspense / Taut",
    keywords: ["хэн бэ", "тэнд", "чимээ", "болгоомжтой", "нуугд", "мөрд", "сэжиг", "урва"],
    directive:
      "ACTING DIRECTION [SUSPENSE / TAUT]: Low, tense, guarded vocal tone. Tightly controlled breath, watchful cadence, heightened consonant clarity.",
  },
  {
    id: "breathless_action",
    labelMn: "Хөдөлгөөнтэй, эрчтэй",
    labelEn: "Breathless Action",
    keywords: ["бууд", "үсэр", "барь", "дайр", "цохь", "зугт", "тэсэл", "хөдөл"],
    directive:
      "ACTING DIRECTION [BREATHLESS ACTION]: Adrenaline-charged, physically exerted delivery with short punchy phrasing and zero artificial pauses.",
  },
  {
    id: "deadpan_dry",
    labelMn: "Тайван, төвийг сахисан",
    labelEn: "Deadpan / Neutral",
    keywords: ["ойлголоо", "мэдсэн", "хамаагүй", "тэгээд юу гэж", "за"],
    directive:
      "ACTING DIRECTION [DEADPAN / DRY]: Flat, understated, matter-of-fact realism. Zero theatrical flourish, clean concise conversational delivery.",
  },
];

export function resolveVoiceActor(id?: string): VoiceActorProfile {
  return VOICE_CAST.find((v) => v.id === id) ?? VOICE_CAST[0]!;
}

export function resolveActingState(id?: string): ActingStateProfile {
  return ACTING_STATES.find((a) => a.id === id) ?? ACTING_STATES[0]!;
}
