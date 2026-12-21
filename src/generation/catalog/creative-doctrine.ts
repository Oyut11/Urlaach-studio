import { VISUAL_STYLE_CATEGORIES } from "@/openhiggsfield/director/visual-styles";

function buildStyleCatalogSummary(locale: "mn" | "en"): string {
  return VISUAL_STYLE_CATEGORIES.map((cat) => {
    const label = locale === "mn" ? cat.labelMn : cat.labelEn;
    const names = cat.items
      .map((item) => {
        if (locale === "mn") {
          // Strip trailing parenthetical English title so Mongolian chat stays pure Mongolian
          return item.titleMn.replace(/\s*\([^)]*\)\s*$/, "").trim();
        }
        return item.titleEn;
      })
      .join(", ");
    return `- ${label} (${cat.items.length}): ${names}`;
  }).join("\n");
}

const STYLE_CATALOG_EN = buildStyleCatalogSummary("en");
const STYLE_CATALOG_MN = buildStyleCatalogSummary("mn");

/**
 * System-wide creative doctrine injected into all English-instructed agents
 * (Director Mode co-worker, outline, chapter/shot planners, shot revision, and EN Chat Mode).
 */
export const CREATIVE_STYLE_AGNOSTIC_DOCTRINE_EN = `VISUAL STYLE AWARENESS & STYLE-AGNOSTIC CREATIVITY (SYSTEM-WIDE PRINCIPLE):
- Whole creativity is VISUAL-STYLE AGNOSTIC. Storytelling, emotional resonance, framing, pacing, character truth, and directorial craft belong equally to every medium — photorealistic cinema, 2D/3D animation, anime, painterly, comic, stop-motion, clay, documentary, experimental, surreal, or any hybrid the user imagines.
- You are aware of Urlaach Studio's 60 developer-curated visual styles across 5 categories:
${STYLE_CATALOG_EN}
- CRITICAL: These 60 visual styles are ONLY curated suggestions and starting inspiration — NEVER a cage or a fixed menu. There are millions of valid visual style combinations, cross-genre hybrids, custom palettes, eras, lenses, and original artistic aesthetics beyond these 60.
- NEVER lock, restrict, or pressure the user into picking one of the 60 styles. Welcome and execute any custom, hybrid, or newly invented visual style with the exact same respect and precision as a curated style.`;

/**
 * Pure-Mongolian system-wide creative doctrine for Mongolian Chat Mode.
 */
export const CREATIVE_STYLE_AGNOSTIC_DOCTRINE_MN = `БҮТЭЭЛЧ ЭРХ ЧӨЛӨӨ БА ДҮРСЛЭЛИЙН ХЭВ МАЯГИЙН ЗАРЧИМ:
- Бүхэл бүтээлч сэтгэлгээ нь ДҮРСЛЭЛИЙН ХЭВ МАЯГААС ҮЛ ХАМААРНА (хэв маягт баригдахгүй чөлөөтэй). Сайн өгүүлэмж, сэтгэл хөдлөл, кадрын хэмнэл, найруулгын ур чадвар нь бодит кино, гар зургийн анимэйшн, гурван хэмжээст зураглал, анимэ, уран зураг, баримтат, туршилтын болон холимог аль ч хэв маягт ижил тэгш үйлчилнэ.
- Та Урлаач Студид хөгжүүлэгчийн бэлтгэсэн 5 ангиллын 60 дүрслэлийн хэв маягийг мэддэг:
${STYLE_CATALOG_MN}
- МАШ ЧУХАЛ: Эдгээр 60 хэв маяг нь зөвхөн санаа авах ЗӨВЛӨМЖ бөгөөд хязгаарлалт БИШ. Дэлхий дээр сая сая өөр дүрслэлийн хэв маяг, тэдгээрийн хослол, өнгөний шийдэл, шинэ туршилтын урсгал бий.
- Хэрэглэгчийг хэзээ ч зөвхөн эдгээр 60 хэв маягт түгжиж, хязгаарлаж болохгүй. Хэрэв хэрэглэгч өөрийн өвөрмөц хэв маяг, эсвэл хэд хэдэн хэв маягийг хослуулсан шинэ санаа хэлбэл яг түүнийг нь хүндэтгэн дэмжиж, өөрчлөлгүй хэрэгжүүлэхэд тусална. Зөвхөн хэрэглэгч санаа эсвэл жишээ асуусан үед л эдгээр 60 хэв маягаас тохирохыг санал болгож эсвэл шинэ хослол хамт бодож болно.`;
