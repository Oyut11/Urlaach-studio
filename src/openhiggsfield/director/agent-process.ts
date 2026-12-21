export type AgentProcessKind =
  | "analyzing_file"
  | "preparing_reply"
  | "drafting_plan"
  | "planning_scenes"
  | "expanding_chapter"
  | "revising_shot"
  | "text_to_speech"
  | "generating_references"
  | "generating_images"
  | "generating_videos"
  | "adding_bgm"
  | "assembling_video";

export type AgentProcessStatus = "pending" | "active" | "done" | "error" | "cancelled";

export type AgentProcessStep = {
  id: string;
  kind: AgentProcessKind;
  status: AgentProcessStatus;
  /** Optional dynamic sub-detail (e.g. shot title, model name, or filename). */
  detail?: string;
  completed?: number;
  total?: number;
  startedAt?: number;
  finishedAt?: number;
  warnings?: string[];
  errors?: string[];
};

export type ProcessMeta = {
  /** Canonical pipeline order so concurrent/sequential tasks always sort cleanly. */
  order: number;
  activeMn: string;
  doneMn: string;
  errorMn: string;
  cancelledMn: string;
  activeEn: string;
  doneEn: string;
  errorEn: string;
  cancelledEn: string;
};

/**
 * Natural Mongolian & English labels for every real agent process across all lifecycle states.
 * Follows active Mongolian phrasing (minimal "-гд-" / "-лт").
 */
export const AGENT_PROCESS_CATALOG: Record<AgentProcessKind, ProcessMeta> = {
  analyzing_file: {
    order: 10,
    activeMn: "Хавсаргасан файлыг шалгаж байна",
    doneMn: "Хавсаргасан файлыг шалгалаа",
    errorMn: "Хавсаргасан файлыг шалгаж чадсангүй",
    cancelledMn: "Файл шалгах ажил зогслоо",
    activeEn: "Inspecting attached file",
    doneEn: "Attached file inspected",
    errorEn: "Failed to inspect attached file",
    cancelledEn: "File inspection stopped",
  },
  preparing_reply: {
    order: 20,
    activeMn: "Хариулахаар бэлдэж байна",
    doneMn: "Хариултаа бэлэн болголоо",
    errorMn: "Хариу бэлтгэхэд алдаа гарлаа",
    cancelledMn: "Хариу бэлтгэх ажил зогслоо",
    activeEn: "Preparing a response",
    doneEn: "Response ready",
    errorEn: "Failed to prepare response",
    cancelledEn: "Response stopped",
  },
  drafting_plan: {
    order: 30,
    activeMn: "Бүтээлийн төлөвлөгөө боловсруулж байна",
    doneMn: "Бүтээлийн төлөвлөгөө бэлэн боллоо",
    errorMn: "Бүтээлийн төлөвлөгөө гаргахад алдаа гарлаа",
    cancelledMn: "Төлөвлөгөө боловсруулах ажил зогслоо",
    activeEn: "Drafting production plan",
    doneEn: "Production plan ready",
    errorEn: "Failed to draft production plan",
    cancelledEn: "Plan drafting stopped",
  },
  planning_scenes: {
    order: 40,
    activeMn: "Үзэгдлүүдийг төлөвлөж байна",
    doneMn: "Үзэгдлүүдийг самбарт байрлууллаа",
    errorMn: "Үзэгдлүүдийг төлөвлөхөд алдаа гарлаа",
    cancelledMn: "Үзэгдэл төлөвлөх ажил зогслоо",
    activeEn: "Planning storyboard scenes",
    doneEn: "Storyboard scenes ready",
    errorEn: "Failed to plan storyboard scenes",
    cancelledEn: "Scene planning stopped",
  },
  expanding_chapter: {
    order: 45,
    activeMn: "Бүлгийн үзэгдлүүдийг задалж байна",
    doneMn: "Бүлгийн үзэгдлүүд бэлэн боллоо",
    errorMn: "Бүлгийн үзэгдлүүдийг задлахад алдаа гарлаа",
    cancelledMn: "Бүлгийн үзэгдэл задлах ажил зогслоо",
    activeEn: "Expanding chapter scenes",
    doneEn: "Chapter scenes ready",
    errorEn: "Failed to expand chapter scenes",
    cancelledEn: "Chapter expansion stopped",
  },
  revising_shot: {
    order: 50,
    activeMn: "Үзэгдлийн найруулгыг шинэчилж байна",
    doneMn: "Үзэгдлийн найруулгыг шинэчиллээ",
    errorMn: "Үзэгдлийн найруулгыг шинэчлэхэд алдаа гарлаа",
    cancelledMn: "Үзэгдэл шинэчлэх ажил зогслоо",
    activeEn: "Refining scene direction",
    doneEn: "Scene direction updated",
    errorEn: "Failed to refine scene direction",
    cancelledEn: "Scene revision stopped",
  },
  text_to_speech: {
    order: 60,
    activeMn: "Бичвэрийг ярианд хувиргаж байна",
    doneMn: "Ярианы дуу хоолой бэлэн боллоо",
    errorMn: "Ярианы дуу хоолой үүсгэхэд алдаа гарлаа",
    cancelledMn: "Яриа үүсгэх ажил зогслоо",
    activeEn: "Converting script to speech",
    doneEn: "Voiceover audio ready",
    errorEn: "Failed to convert script to speech",
    cancelledEn: "Voice synthesis stopped",
  },
  generating_references: {
    order: 70,
    activeMn: "Дүр ба орчны лавлах зураг үүсгэж байна",
    doneMn: "Лавлах зургууд бэлэн боллоо",
    errorMn: "Лавлах зураг үүсгэхэд алдаа гарлаа",
    cancelledMn: "Лавлах зураг үүсгэх ажил зогслоо",
    activeEn: "Generating reference sheets",
    doneEn: "Reference sheets ready",
    errorEn: "Failed to generate reference sheets",
    cancelledEn: "Reference generation stopped",
  },
  generating_images: {
    order: 80,
    activeMn: "Зураг үүсгэж байна",
    doneMn: "Гол зургууд бэлэн боллоо",
    errorMn: "Гол зураг үүсгэхэд алдаа гарлаа",
    cancelledMn: "Зураг үүсгэх ажил зогслоо",
    activeEn: "Generating keyframes",
    doneEn: "Keyframes ready",
    errorEn: "Failed to generate keyframes",
    cancelledEn: "Keyframe generation stopped",
  },
  generating_videos: {
    order: 90,
    activeMn: "Бичлэг үүсгэж байна",
    doneMn: "Видео клипүүд бэлэн боллоо",
    errorMn: "Видео клип үүсгэхэд алдаа гарлаа",
    cancelledMn: "Бичлэг үүсгэх ажил зогслоо",
    activeEn: "Generating video clips",
    doneEn: "Video clips ready",
    errorEn: "Failed to generate video clips",
    cancelledEn: "Video generation stopped",
  },
  adding_bgm: {
    order: 95,
    activeMn: "Дэвсгэр хөгжим нэмж байна",
    doneMn: "Дэвсгэр хөгжим нэмлээ",
    errorMn: "Дэвсгэр хөгжим нэмэхэд алдаа гарлаа",
    cancelledMn: "Дэвсгэр хөгжим нэмэх ажил зогслоо",
    activeEn: "Adding background music",
    doneEn: "Background music added",
    errorEn: "Failed to add background music",
    cancelledEn: "Adding background music stopped",
  },
  assembling_video: {
    order: 100,
    activeMn: "Эцсийн бичлэгийг угсарч байна",
    doneMn: "Эцсийн бичлэг бэлэн боллоо",
    errorMn: "Эцсийн бичлэгийг угсрахад алдаа гарлаа",
    cancelledMn: "Бичлэг угсрах ажил зогслоо",
    activeEn: "Assembling final video",
    doneEn: "Final video assembled",
    errorEn: "Failed to assemble final video",
    cancelledEn: "Final assembly stopped",
  },
};

export function getProcessLabel(
  kind: AgentProcessKind,
  status: AgentProcessStatus,
  mn: boolean,
): string {
  const meta = AGENT_PROCESS_CATALOG[kind];
  if (status === "done") return mn ? meta.doneMn : meta.doneEn;
  if (status === "error") return mn ? meta.errorMn : meta.errorEn;
  if (status === "cancelled") return mn ? meta.cancelledMn : meta.cancelledEn;
  return mn ? meta.activeMn : meta.activeEn;
}

export function formatStepDuration(startedAt?: number, finishedAt?: number, now = Date.now(), mn = true): string | null {
  if (!startedAt) return null;
  const sec = Math.max(1, Math.round(((finishedAt ?? now) - startedAt) / 1000));
  if (sec >= 60) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return mn ? `${m}м ${s}с` : `${m}m ${s}s`;
  }
  return mn ? `${sec}с` : `${sec}s`;
}
