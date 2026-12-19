"use client";

import type { ContentFormat } from "@/generation/stores/projects";
import type { StoryboardShot } from "@/generation/stores/storyboard";
import { useLocale, useT } from "@/i18n";

export type StarterTemplate = {
  id: string;
  num: string;
  format: ContentFormat;
  aspectRatio: string;
  titleMn: string;
  titleEn: string;
  metaMn: string;
  metaEn: string;
  segs: number[];
  shots: Array<Pick<StoryboardShot, "title" | "duration" | "prompt" | "subtitle">>;
};

export const STARTER_TEMPLATES: readonly StarterTemplate[] = [
  {
    id: "ad",
    num: "I",
    format: "brand_ad",
    aspectRatio: "16:9",
    titleMn: "Богино реклам",
    titleEn: "Short Brand Ad",
    metaMn: "3 үзэгдэл · 00:12",
    metaEn: "3 shots · 00:12",
    segs: [34, 30, 36],
    shots: [
      {
        title: "Эхлэл",
        duration: 4,
        prompt: "Дулаан гэрэлтэй орчинд бүтээгдэхүүн ойрын хүрээнээс тодорч гарна.",
        subtitle: "Шинэ өдрийн тайван эхлэл.",
      },
      {
        title: "Хэрэглээ",
        duration: 4,
        prompt: "Гол дүр инээмсэглэн бүтээгдэхүүнийг ашиглаж буй амьд мөч.",
        subtitle: "Өдөр бүр таньд ойр.",
      },
      {
        title: "Төгсгөл",
        duration: 4,
        prompt: "Цэвэр дэвсгэр дээр брэндийн лого зөөлөн тодорно.",
        subtitle: "Таны сонголт.",
      },
    ],
  },
  {
    id: "anime",
    num: "II",
    format: "short_animation",
    aspectRatio: "16:9",
    titleMn: "Анимэ үзэгдэл",
    titleEn: "Anime Scene",
    metaMn: "2 дүр · Диалог",
    metaEn: "2 cast · Dialogue",
    segs: [48, 52],
    shots: [
      {
        title: "Уулзалт",
        duration: 5,
        prompt: "Нар жаргах цонхны дэргэд хоёр дүр чимээгүй өөд өөдөөсөө харна.",
        subtitle: "Чи энд ирнэ гэж мэдэж байлаа.",
      },
      {
        title: "Хариулт",
        duration: 5,
        prompt: "Ойрын дүрс, салхинд үс нь зөөлөн хөдөлнө, дулаан гэрэл.",
        subtitle: "Би амлалтаа мартдаггүй.",
      },
    ],
  },
  {
    id: "reel",
    num: "III",
    format: "social_content",
    aspectRatio: "9:16",
    titleMn: "Сошиал рийл",
    titleEn: "Social Reel",
    metaMn: "Босоо · 9:16",
    metaEn: "Vertical · 9:16",
    segs: [24, 24, 24, 28],
    shots: [
      {
        title: "Анхаарал татах",
        duration: 3,
        prompt: "Эрч хүчтэй нээлтийн дүрс, босоо хүрээ, цэвэр гэрэлтүүлэг.",
        subtitle: "Энэ аргыг мэдэх үү?",
      },
      {
        title: "Гол санаа",
        duration: 4,
        prompt: "Үндсэн алхмыг тодорхой, ойлгомжтой харуулсан дунд дүрс.",
        subtitle: "Ердөө ганц минутад бэлэн.",
      },
      {
        title: "Дүгнэлт",
        duration: 3,
        prompt: "Эцсийн үр дүнг ойрын хүрээнээс тод харуулж төгсгөнө.",
        subtitle: "Хадгалаад туршаарай.",
      },
    ],
  },
  {
    id: "micro",
    num: "IV",
    format: "microdrama",
    aspectRatio: "9:16",
    titleMn: "Микродрама",
    titleEn: "Microdrama",
    metaMn: "Хадмал · Дуу бэлэн",
    metaEn: "Subtitled · Voiced",
    segs: [38, 30, 32],
    shots: [
      {
        title: "Зөрчил",
        duration: 5,
        prompt: "Оройн хотын гэрэлтэй гудамж, гол дүр гайхширсан харцтай зогсоно.",
        subtitle: "Тэр захиа энд байх ёсгүй байсан.",
      },
      {
        title: "Нууц",
        duration: 4,
        prompt: "Ширээн дээрх хуучин зургийг гараараа зөөлөн эргүүлэн харна.",
        subtitle: "Бүх зүйл одоо ойлгомжтой боллоо.",
      },
      {
        title: "Дараагийн анги",
        duration: 4,
        prompt: "Хаалга аажмаар нээгдэж гэрэл тусах драматик төгсгөл.",
        subtitle: "Маргааш үргэлжилнэ.",
      },
    ],
  },
];

function Icon({ d, size = 13 }: { d: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

export function StarterTemplates({
  onSelectTemplate,
  onAddFirstShot,
  onOpenDirector,
}: {
  onSelectTemplate: (tpl: StarterTemplate) => void;
  onAddFirstShot: () => void;
  onOpenDirector: () => void;
}) {
  const t = useT();
  const locale = useLocale((s) => s.locale);

  return (
    <div className="cm-empty-wrap">
      <h2 className="cm-display-title">{t.canvas.starterTitle}</h2>
      <p className="cm-empty-sub">{t.canvas.starterSubtitle}</p>
      <div className="cm-template-grid">
        {STARTER_TEMPLATES.map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            className="cm-template-card"
            onClick={() => onSelectTemplate(tpl)}
          >
            <div className="cm-tpl-top">
              <span className="cm-tpl-num">{tpl.num}</span>
              <span className="cm-mono">{locale === "mn" ? tpl.metaMn : tpl.metaEn}</span>
            </div>
            <div className="cm-tpl-bars" aria-hidden="true">
              {tpl.segs.map((w, idx) => (
                <div
                  key={idx}
                  className="cm-tpl-bar"
                  data-first={idx === 0}
                  style={{ width: `${w}%` }}
                />
              ))}
            </div>
            <div className="cm-tpl-foot">
              <span className="cm-tpl-name">{locale === "mn" ? tpl.titleMn : tpl.titleEn}</span>
              <Icon d="m9 18 6-6-6-6" size={14} />
            </div>
          </button>
        ))}
      </div>
      <div className="cm-empty-actions">
        <button type="button" className="cm-btn-surface" onClick={onAddFirstShot}>
          <Icon d="M12 5v14M5 12h14" />
          <span>{t.canvas.addFirstShot}</span>
        </button>
        <button type="button" className="cm-btn-accent-soft" onClick={onOpenDirector}>
          <Icon d="m12 3 1.8 5.6a2 2 0 0 0 1.3 1.3L21 12l-5.9 2a2 2 0 0 0-1.3 1.3L12 21l-1.8-5.7a2 2 0 0 0-1.3-1.3L3 12l5.9-2a2 2 0 0 0 1.3-1.3z" />
          <span>{t.canvas.planWithDirector}</span>
        </button>
      </div>
    </div>
  );
}
