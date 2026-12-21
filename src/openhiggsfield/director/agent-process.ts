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
  activeEn: string;
  doneEn: string;
};

/**
 * Natural Mongolian & English labels for every real agent process.
 * Follows active Mongolian phrasing (minimal "-гд-" / "-лт").
 */
export const AGENT_PROCESS_CATALOG: Record<AgentProcessKind, ProcessMeta> = {
  analyzing_file: {
    order: 10,
    activeMn: "Хавсаргасан файлыг шалгаж байна",
    doneMn: "Хавсаргасан файлыг шалгалаа",
    activeEn: "Inspecting attached file",
    doneEn: "Attached file inspected",
  },
  preparing_reply: {
    order: 20,
    activeMn: "Хариулахаар бэлдэж байна",
    doneMn: "Хариултаа бэлэн болголоо",
    activeEn: "Preparing a response",
    doneEn: "Response ready",
  },
  drafting_plan: {
    order: 30,
    activeMn: "Бүтээлийн төлөвлөгөө боловсруулж байна",
    doneMn: "Бүтээлийн төлөвлөгөө бэлэн боллоо",
    activeEn: "Drafting production plan",
    doneEn: "Production plan ready",
  },
  planning_scenes: {
    order: 40,
    activeMn: "Үзэгдлүүдийг төлөвлөж байна",
    doneMn: "Үзэгдлүүдийг самбарт байрлууллаа",
    activeEn: "Planning storyboard scenes",
    doneEn: "Storyboard scenes ready",
  },
  expanding_chapter: {
    order: 45,
    activeMn: "Бүлгийн үзэгдлүүдийг задалж байна",
    doneMn: "Бүлгийн үзэгдлүүд бэлэн боллоо",
    activeEn: "Expanding chapter scenes",
    doneEn: "Chapter scenes ready",
  },
  revising_shot: {
    order: 50,
    activeMn: "Үзэгдлийн найруулгыг шинэчилж байна",
    doneMn: "Үзэгдлийн найруулгыг шинэчиллээ",
    activeEn: "Refining scene direction",
    doneEn: "Scene direction updated",
  },
  text_to_speech: {
    order: 60,
    activeMn: "Бичвэрийг ярианд хувиргаж байна",
    doneMn: "Ярианы дуу хоолой бэлэн боллоо",
    activeEn: "Converting script to speech",
    doneEn: "Voiceover audio ready",
  },
  generating_references: {
    order: 70,
    activeMn: "Дүр ба орчны лавлах зураг үүсгэж байна",
    doneMn: "Лавлах зургууд бэлэн боллоо",
    activeEn: "Generating reference sheets",
    doneEn: "Reference sheets ready",
  },
  generating_images: {
    order: 80,
    activeMn: "Зураг үүсгэж байна",
    doneMn: "Гол зургууд бэлэн боллоо",
    activeEn: "Generating keyframes",
    doneEn: "Keyframes ready",
  },
  generating_videos: {
    order: 90,
    activeMn: "Бичлэг үүсгэж байна",
    doneMn: "Видео клипүүд бэлэн боллоо",
    activeEn: "Generating video clips",
    doneEn: "Video clips ready",
  },
  adding_bgm: {
    order: 95,
    activeMn: "Дэвсгэр хөгжим нэмж байна",
    doneMn: "Дэвсгэр хөгжим нэмлээ",
    activeEn: "Adding background music",
    doneEn: "Background music added",
  },
  assembling_video: {
    order: 100,
    activeMn: "Эцсийн бичлэгийг угсарч байна",
    doneMn: "Эцсийн бичлэг бэлэн боллоо",
    activeEn: "Assembling final video",
    doneEn: "Final video assembled",
  },
};

export function getProcessLabel(
  kind: AgentProcessKind,
  status: AgentProcessStatus,
  mn: boolean,
): string {
  const meta = AGENT_PROCESS_CATALOG[kind];
  if (status === "done") return mn ? meta.doneMn : meta.doneEn;
  if (status === "error") {
    return mn ? `${meta.doneMn.replace(/лоо$|лээ$|лаа$|ло$/, "")} — алдаа гарлаа` : `${meta.activeEn} failed`;
  }
  if (status === "cancelled") {
    return mn ? `${meta.activeMn.replace(/ж байна$/, "")} — зогслоо` : `${meta.activeEn} stopped`;
  }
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
