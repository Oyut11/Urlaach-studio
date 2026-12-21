import type { ContentFormat } from "@/generation/stores/projects";

export type VisualStyleCategoryId =
  | "animation"
  | "film"
  | "commercial"
  | "social"
  | "explainer";

export type VisualStyleItem = {
  id: string;
  number: number;
  category: VisualStyleCategoryId;
  titleMn: string;
  titleEn: string;
  descMn: string;
  descEn: string;
  bestForMn: string;
  bestForEn: string;
  references?: string;
  image: string;
  format: ContentFormat;
  defaultDur: number;
  promptDirectiveMn: string;
  promptDirectiveEn: string;
};

export type VisualStyleCategory = {
  id: VisualStyleCategoryId;
  labelMn: string;
  labelEn: string;
  subtitleMn: string;
  subtitleEn: string;
  items: VisualStyleItem[];
};

export const VISUAL_STYLE_CATEGORIES: VisualStyleCategory[] = [
  {
    id: "animation",
    labelMn: "Анимэйшн дүрслэл",
    labelEn: "Animation Styles",
    subtitleMn: "Уламжлалт 2D, Пиксар 3D, комик хослол, анимэ, стоп-моушн, диорама ба туршилтын 12 хэв маяг",
    subtitleEn: "12 signature animation visual languages from hand-drawn 2D to stylized 3D & surreal",
    items: [
      {
        id: "anim-01",
        number: 1,
        category: "animation",
        titleMn: "Уламжлалт 2D гар зургийн анимэйшн (Traditional 2D Hand-Drawn)",
        titleEn: "Traditional 2D Hand-Drawn",
        descMn:
          "Гараар зурсан дулаан дүрс, амьд зураас, усан будгийн дэвсгэр, уян хатан хөдөлгөөн, сонгодог сэтгэл татам уур амьсгал.",
        descEn:
          "Hand-drawn frames, expressive organic linework, painted backgrounds, fluid motion and timeless emotional warmth.",
        bestForMn: "Үлгэр домог, гэр бүлийн бүтээл, сэтгэл хөдөлгөсөн түүх, байгалийн сэдэв.",
        bestForEn: "Folklore, family films, heartfelt storytelling and nostalgic tales.",
        references: "Studio Ghibli, Classic Disney",
        image: "/visual-styles/animation/01.jpg",
        format: "short_animation",
        defaultDur: 60,
        promptDirectiveMn:
          "Уламжлалт 2D гар зургийн анимэйшн (Traditional 2D Hand-Drawn): гараар зурсан амьд зураас, усан будгийн дулаан дэвсгэртэй богино анимэйшн найруулъя.",
        promptDirectiveEn:
          "Direct in Traditional 2D Hand-Drawn animation style with painted backgrounds, expressive linework and fluid classical motion.",
      },
      {
        id: "anim-02",
        number: 2,
        category: "animation",
        titleMn: "Минималист 2D хүүхэлдэйн хэв маяг (Minimalist 2D Cartoon)",
        titleEn: "Minimalist 2D Cartoon",
        descMn:
          "Энгийн цэвэр хэлбэр, тод хавтгай өнгөний зохицол, ойлгомжтой дүрийн загвар, хөгжилтэй хөнгөн хэмнэл.",
        descEn:
          "Simplified geometric silhouettes, clean flat colours, charming character shapes and playful modern rhythm.",
        bestForMn: "Хөгжилтэй богино цуврал, брэнд түүх, боловсролын контент, залуучуудын видео.",
        bestForEn: "Playful shorts, brand stories, educational videos and light comedy.",
        references: "Adventure Time, UPA Modern",
        image: "/visual-styles/animation/02.jpg",
        format: "short_animation",
        defaultDur: 30,
        promptDirectiveMn:
          "Минималист 2D хүүхэлдэйн хэв маяг (Minimalist 2D Cartoon): цэвэрхэн энгийн дүрүүд, тод хавтгай өнгө, хөгжилтэй хэмнэлтэй анимэйшн найруулъя.",
        promptDirectiveEn:
          "Direct in Minimalist 2D Cartoon style with clean geometric silhouettes, crisp flat colours and lively comedic pacing.",
      },
      {
        id: "anim-03",
        number: 3,
        category: "animation",
        titleMn: "Пиксар хэв маягийн 3D CGI (Pixar-Inspired 3D CGI)",
        titleEn: "Pixar-Inspired 3D CGI",
        descMn:
          "Амьд сэтгэл хөдлөлтэй 3D дүрүүд, зөөлөн кино гэрэлтүүлэг, нарийн бүтэцтэй орчин, дулаан гэр бүлийн өгүүлэмж.",
        descEn:
          "Expressive stylized 3D characters, lush subsurface lighting, tactile materials and cinema-grade storytelling.",
        bestForMn: "Богино хэмжээний кино, гэр бүлийн түүх, брэндийн дүр бүтээх төсөл.",
        bestForEn: "Animated shorts, family storytelling and signature character campaigns.",
        references: "Pixar, DreamWorks",
        image: "/visual-styles/animation/03.jpg",
        format: "short_animation",
        defaultDur: 60,
        promptDirectiveMn:
          "Пиксар хэв маягийн 3D CGI (Pixar-Inspired 3D CGI): амьд илэрхийлэлтэй 3D дүрүүд, дулаан кино гэрэлтүүлэгтэй богино түүх найруулъя.",
        promptDirectiveEn:
          "Direct in Pixar-Inspired 3D CGI style with heartwarming stylized characters, soft cinematic lighting and rich environments.",
      },
      {
        id: "anim-04",
        number: 4,
        category: "animation",
        titleMn: "Уран зургийн бийрийн 3D анимэйшн (Painterly 3D Animation)",
        titleEn: "Painterly 3D Animation",
        descMn:
          "Гурван хэмжээст хэлбэр дээр уран зургийн бийрийн мөрийг шингээсэн бүтэц, гүн сүүдэр, сүрлэг гэрлийн тоглолт.",
        descEn:
          "Hand-painted oil brushstrokes layered onto sculpted 3D forms, dramatic chiaroscuro shadows and rich atmosphere.",
        bestForMn: "Драмын цуврал, уран зөгнөлт ертөнц, тоглоомын танилцуулга, богино кино.",
        bestForEn: "Dramatic series, dark fantasy worlds, game trailers and art shorts.",
        references: "Arcane, Fortiche",
        image: "/visual-styles/animation/04.jpg",
        format: "short_animation",
        defaultDur: 60,
        promptDirectiveMn:
          "Уран зургийн бийрийн 3D анимэйшн (Painterly 3D / Arcane хэв маяг): тосон будгийн бүтэц, гүн сүүдэр, сүрлэг гэрэлтэй дүрслэлээр найруулъя.",
        promptDirectiveEn:
          "Direct in Painterly 3D Animation style with visible brushwork textures, moody rim lighting and sculptural depth.",
      },
      {
        id: "anim-05",
        number: 5,
        category: "animation",
        titleMn: "Комик ба 3D хосолсон хэв маяг (Comic-Book 3D Hybrid)",
        titleEn: "Comic-Book 3D Hybrid",
        descMn:
          "Комик номын бэхэн хүрээ, цэгэн сүүдэр, тод өнгөний зөрүү, хурдан эрчтэй хөдөлгөөнт зохиомж.",
        descEn:
          "Inked graphic-novel outlines, Ben-Day halftone dots, vibrant colour offsets and punchy stepped 3D motion.",
        bestForMn: "Залуучуудын контент, экшн түүх, бүтээлч сурталчилгаа, хөгжимт клип.",
        bestForEn: "Youth campaigns, action stories, energetic commercials and music videos.",
        references: "Spider-Verse, Teenage Mutant Ninja Turtles",
        image: "/visual-styles/animation/05.jpg",
        format: "short_animation",
        defaultDur: 30,
        promptDirectiveMn:
          "Комик ба 3D хосолсон хэв маяг (Comic-Book 3D Hybrid / Spider-Verse): бэхэн хүрээ, цэгэн сүүдэр, эрч хүчтэй өнгөний ялгаралтай видео найруулъя.",
        promptDirectiveEn:
          "Direct in Comic-Book 3D Hybrid style with inked outlines, halftone shadow textures and kinetic stepped motion.",
      },
      {
        id: "anim-06",
        number: 6,
        category: "animation",
        titleMn: "Япон анимэ дүрслэл (Japanese Anime)",
        titleEn: "Japanese Anime",
        descMn:
          "Хурц нарийн зураас, тод гэрлийн цацраг, илэрхийлэлтэй дүрийн харц, сэтгэл хөдөлгөм тэнгэр ба өрнөлтэй зураглал.",
        descEn:
          "Crisp cel-shaded linework, luminous skies, expressive character eyes and dramatic kinetic camera angles.",
        bestForMn: "Өсвөр залуучуудын түүх, адал явдал, уран зөгнөл, хөгжимт клип.",
        bestForEn: "Youth drama, adventure, fantasy narratives and music visuals.",
        references: "Makoto Shinkai, Kyoto Animation",
        image: "/visual-styles/animation/06.jpg",
        format: "short_animation",
        defaultDur: 60,
        promptDirectiveMn:
          "Япон анимэ дүрслэл (Japanese Anime): тод гэрлийн цацраг, хурц зураас, илэрхийлэлтэй дүртэй анимэ богино кино найруулъя.",
        promptDirectiveEn:
          "Direct in Japanese Anime style with luminous skies, razor-sharp cel shading and dynamic emotional framing.",
      },
      {
        id: "anim-07",
        number: 7,
        category: "animation",
        titleMn: "Европын үлгэрийн номын дүрслэл (European Storybook Illustration)",
        titleEn: "European Storybook Illustration",
        descMn:
          "Нарийн чимэглэлтэй номын зураг, зөөлөн харандаа ба усан будгийн бүтэц, яруу найраглаг тайван уур амьсгал.",
        descEn:
          "Delicate illustrated book art, soft pencil and watercolour grain, ornate folklore framing and poetic charm.",
        bestForMn: "Үлгэр, хүүхдийн бүтээл, түүхэн домог, уран зохиолын өгүүлэмж.",
        bestForEn: "Fairy tales, children's stories, literary adaptations and cultural folklore.",
        references: "Cartoon Saloon, Ernest & Celestine",
        image: "/visual-styles/animation/07.jpg",
        format: "short_animation",
        defaultDur: 60,
        promptDirectiveMn:
          "Европын үлгэрийн номын дүрслэл (European Storybook Illustration): зөөлөн усан будаг, нарийн чимэг зурагтай үлгэрийн өгүүлэмж найруулъя.",
        promptDirectiveEn:
          "Direct in European Storybook Illustration style with delicate watercolour paper textures and poetic folklore art direction.",
      },
      {
        id: "anim-08",
        number: 8,
        category: "animation",
        titleMn: "Стоп-моушн ба баримлын анимэйшн (Stop-Motion / Claymation)",
        titleEn: "Stop-Motion / Claymation",
        descMn:
          "Гар аргаар урласан баримал ба эсгий дүрс, биет жижигрүүлсэн тайз, дулаан студийн гэрэл, амьд гараар бүтсэн мэдрэмж.",
        descEn:
          "Tactile sculpted clay and miniature sets animated frame by frame with warm practical studio lighting.",
        bestForMn: "Хөгжилтэй түүх, хүүхдийн бүтээл, өвөрмөц гар хийцийн сурталчилгаа.",
        bestForEn: "Playful tales, children's programming and memorable artisanal campaigns.",
        references: "Aardman, Laika",
        image: "/visual-styles/animation/08.jpg",
        format: "short_animation",
        defaultDur: 30,
        promptDirectiveMn:
          "Стоп-моушн ба баримлын анимэйшн (Stop-Motion / Claymation): гар аргаар урласан баримлын дүрүүд, дулаан жижигрүүлсэн тайзтай видео найруулъя.",
        promptDirectiveEn:
          "Direct in Stop-Motion Claymation style with handcrafted sculpted models, miniature sets and warm practical studio light.",
      },
      {
        id: "anim-09",
        number: 9,
        category: "animation",
        titleMn: "Лоу-поли 3D (Low-Poly 3D)",
        titleEn: "Low-Poly 3D",
        descMn:
          "Олон талт геометр гадаргуу, цэвэрхэн сүүдэр, уур амьсгалтай гэрэл, жижигрүүлсэн уран барилгын ертөнц.",
        descEn:
          "Faceted geometric polygons, crisp flat shading, atmospheric lighting and sculptural minimalist worlds.",
        bestForMn: "Архитектур, тоглоом, технологийн үзэл баримтлал, орчин үеийн клип.",
        bestForEn: "Architecture, indie gaming, tech concepts and modern visuals.",
        references: "Monument Valley, Stylized Low-Poly",
        image: "/visual-styles/animation/09.jpg",
        format: "short_animation",
        defaultDur: 30,
        promptDirectiveMn:
          "Лоу-поли 3D (Low-Poly 3D): олон талт геометр гадаргуу, цэвэрхэн гэрэл сүүдэртэй орчин үеийн 3D видео найруулъя.",
        promptDirectiveEn:
          "Direct in Low-Poly 3D style with faceted polygon landscapes, crisp shading and clean architectural atmosphere.",
      },
      {
        id: "anim-10",
        number: 10,
        category: "animation",
        titleMn: "График роман ба хар цагаан анимэйшн (Graphic Novel / Black-and-White)",
        titleEn: "Graphic Novel / Black-and-White",
        descMn:
          "Хурц хар цагаан бэхэн зураас, гүн сүүдрийн эрс тэс ялгарал, нуар уур амьсгал, сэтгэл зүйн гүн өгүүлэмж.",
        descEn:
          "Stark black-and-white ink work, high-contrast noir shadows, woodcut graphic intensity and dramatic storytelling.",
        bestForMn: "Түүхэн драм, детектив, сэтгэл зүйн өгүүлэмж, намтар ба шүүмжлэлт бүтээл.",
        bestForEn: "Historical drama, noir mystery, biographical stories and critical commentary.",
        references: "Persepolis, Sin City",
        image: "/visual-styles/animation/10.jpg",
        format: "short_animation",
        defaultDur: 60,
        promptDirectiveMn:
          "График роман ба хар цагаан анимэйшн (Graphic Novel / Black-and-White): хар цагаан бэхэн зураас, өндөр контрасттай сүүдэр бүхий драмын бүтээл найруулъя.",
        promptDirectiveEn:
          "Direct in Black-and-White Graphic Novel animation style with stark inked contrast, dramatic shadows and bold visual storytelling.",
      },
      {
        id: "anim-11",
        number: 11,
        category: "animation",
        titleMn: "Жижигрүүлсэн диорама 3D (Stylized Diorama / Miniature 3D)",
        titleEn: "Stylized Diorama / Miniature 3D",
        descMn:
          "Жижигрүүлсэн ертөнц, зөөлөн фокусын гүн, тоглоомон мэт нарийн хийцтэй орчин, дулаан студийн гэрэлтүүлэг.",
        descEn:
          "Crafted miniature worlds with tilt-shift depth of field, cozy tabletop scale and crisp sculptural detail.",
        bestForMn: "Бүтээгдэхүүний түүх, хот ба орчны танилцуулга, тайлбар ба сурталчилгаа.",
        bestForEn: "World-building intros, brand showcases, architectural vignettes and explainers.",
        references: "Tilt-Shift 3D, Isometric Miniature",
        image: "/visual-styles/animation/11.jpg",
        format: "short_animation",
        defaultDur: 30,
        promptDirectiveMn:
          "Жижигрүүлсэн диорама 3D (Stylized Diorama / Miniature 3D): нарийн хийцтэй жижигрүүлсэн орчин, зөөлөн фокусын гүнтэй бүтээл найруулъя.",
        promptDirectiveEn:
          "Direct in Stylized Diorama Miniature 3D style with tilt-shift depth, handcrafted tabletop environments and studio lighting.",
      },
      {
        id: "anim-12",
        number: 12,
        category: "animation",
        titleMn: "Сюрреал ба туршилтын 2D анимэйшн (Surreal / Experimental 2D)",
        titleEn: "Surreal / Experimental 2D",
        descMn:
          "Зүүд мэт хувирах дүрс, бодит бус орон зай, уламжлалт бус зураглал, сэтгэл зүйн гүн өнгөний эрс тэс зохицол.",
        descEn:
          "Dreamlike morphing 2D imagery, impossible geometry, unconventional transitions and vivid psychological symbolism.",
        bestForMn: "Ухамсрын сэдэв, арт-хаус кино, хөгжмийн клип, гүн ухааны өгүүлэмж.",
        bestForEn: "Consciousness, art-house shorts, music videos and philosophical narratives.",
        references: "Masaaki Yuasa, Fantastic Planet",
        image: "/visual-styles/animation/12.jpg",
        format: "short_animation",
        defaultDur: 60,
        promptDirectiveMn:
          "Сюрреал ба туршилтын 2D анимэйшн (Surreal / Experimental 2D): зүүд мэт хувирах дүрс, бодит бус орон зай, тод бэлгэдлийн зохиомжоор найруулъя.",
        promptDirectiveEn:
          "Direct in Surreal Experimental 2D animation style with fluid dreamlike metamorphoses, bold symbolism and avant-garde visuals.",
      },
    ],
  },
  {
    id: "film",
    labelMn: "Кино урлагийн дүрслэл",
    labelEn: "Cinematic Visual Styles",
    subtitleMn: "Дэлхийн кино урлагийн 12 сонгодог болон орчин үеийн дүрслэлийн чиглэл",
    subtitleEn: "12 signature cinematic visual languages from master filmmakers",
    items: [
      {
        id: "film-01",
        number: 1,
        category: "film",
        titleMn: "Тэгш хэмт уран сэтгэмжийн кино (Symmetrical / Whimsical)",
        titleEn: "Symmetrical / Whimsical Cinema",
        descMn:
          "Төгс тэгш хэмтэй кадр, нямбай өрсөн тайз, зөөлөн пастель өнгө, театрчилсан зохиомж, хэмнэлтэй камерын хөдөлгөөн.",
        descEn:
          "Symmetrical framing, meticulously arranged sets, pastel palettes, theatrical compositions and controlled camera movement.",
        bestForMn: "Егөөдөл, өвөрмөц дүрүүд, дурсамжит уран сэтгэмжийн түүх.",
        bestForEn: "Satire, eccentric characters and nostalgic storytelling.",
        references: "Wes Anderson",
        image: "/visual-styles/film/01.jpg",
        format: "short_film",
        defaultDur: 60,
        promptDirectiveMn:
          "Тэгш хэмт уран сэтгэмжийн кино (Wes Anderson хэв маяг): төгс тэгш хэмтэй кадр, пастель өнгө, нямбай өрсөн тайзтай кино үзэгдэл найруулъя.",
        promptDirectiveEn:
          "Direct in Symmetrical Whimsical Cinema style (Wes Anderson): centered framing, pastel palettes, meticulous sets and crisp lateral pans.",
      },
      {
        id: "film-02",
        number: 2,
        category: "film",
        titleMn: "Яруу найраглаг бодролын реализм (Poetic / Contemplative)",
        titleEn: "Poetic / Contemplative Realism",
        descMn:
          "Удаан тасралтгүй кадр, байгалийн амьд бүтэц, уур амьсгалтай байгалийн дүрслэл, даруу өнгө аяс, гүн ухааны утга агуулга.",
        descEn:
          "Long takes, natural textures, atmospheric landscapes, restrained colour, philosophical imagery and deliberate pacing.",
        bestForMn: "Оршихуйн асуудал, ой санамж, оюун санаа, хүний дотоод ухамсар.",
        bestForEn: "Existentialism, memory, spirituality and human consciousness.",
        references: "Andrei Tarkovsky",
        image: "/visual-styles/film/02.jpg",
        format: "short_film",
        defaultDur: 60,
        promptDirectiveMn:
          "Яруу найраглаг бодролын реализм (Андрей Тарковскийн хэв маяг): удаан тасралтгүй кадр, байгалийн амьд бүтэц, гүн ухааны уур амьсгалтай кино найруулъя.",
        promptDirectiveEn:
          "Direct in Poetic Contemplative Realism (Tarkovsky): unhurried long takes, natural textures, muted atmosphere and philosophical imagery.",
      },
      {
        id: "film-03",
        number: 3,
        category: "film",
        titleMn: "Нео-нуар ба Киберпанк кино (Neo-Noir / Cyberpunk)",
        titleEn: "Neo-Noir / Cyberpunk Cinema",
        descMn:
          "Неон гэрэлтүүлэг, гүн сүүдэр, ойлттой гадаргуу, хотын манан, ганцаардмал уур амьсгал, өнгөний хурц ялгарал.",
        descEn:
          "Neon illumination, deep shadows, reflective surfaces, atmospheric haze, urban alienation and strong colour contrasts.",
        bestForMn: "Ирээдүйн сүйрлийн ертөнц, технологи, хяналт, өөрийгөө эрэхүй ба эрх мэдэл.",
        bestForEn: "Dystopia, technology, surveillance, identity and power.",
        references: "Denis Villeneuve, Ridley Scott",
        image: "/visual-styles/film/03.jpg",
        format: "short_film",
        defaultDur: 60,
        promptDirectiveMn:
          "Нео-нуар ба Киберпанк кино (Blade Runner 2049 хэв маяг): неон гэрэл, гүн сүүдэр, манан дундах хотын уур амьсгалтай кино найруулъя.",
        promptDirectiveEn:
          "Direct in Neo-Noir Cyberpunk Cinema style (Villeneuve / Ridley Scott): moody neon light, atmospheric haze, deep shadows and rain-slick reflections.",
      },
      {
        id: "film-04",
        number: 4,
        category: "film",
        titleMn: "Хар цагаан экспрессионист кино (Monochrome Expressionist)",
        titleEn: "Monochrome Expressionist Cinema",
        descMn:
          "Хар цагаан зураг авалт, эрс тэс гэрэл сүүдэр, ер бусын сүүдэр, гажуудсан өнцөг, сэтгэл зүйн түгшүүртэй уур амьсгал.",
        descEn:
          "Black-and-white cinematography, dramatic contrast, unusual shadows, distorted perspectives and psychological atmosphere.",
        bestForMn: "Сэтгэл зүйн аймшиг, оршихуйн драм, түүхэн өгүүлэмж.",
        bestForEn: "Psychological horror, existential drama and historical narratives.",
        references: "German Expressionism, Robert Eggers",
        image: "/visual-styles/film/04.jpg",
        format: "short_film",
        defaultDur: 60,
        promptDirectiveMn:
          "Хар цагаан экспрессионист кино (Robert Eggers хэв маяг): өндөр контрасттай хар цагаан дүрс, ер бусын сүүдэр, сэтгэл зүйн хурц уур амьсгалтай кино найруулъя.",
        promptDirectiveEn:
          "Direct in Monochrome Expressionist Cinema style: stark black-and-white photography, dramatic shadows and taut psychological tension.",
      },
      {
        id: "film-05",
        number: 5,
        category: "film",
        titleMn: "Байгалийн уянгалаг кино (Naturalistic / Lyrical)",
        titleEn: "Naturalistic / Lyrical Cinema",
        descMn:
          "Байгалийн бодит гэрэл, алтан цагийн зураг авалт, уудам байгаль, дотно ойрын кадр, ажиглагч мэт чөлөөт камер.",
        descEn:
          "Available light, golden-hour photography, natural landscapes, intimate framing and observational camera movement.",
        bestForMn: "Хүний харилцаа, байгаль дэлхий, дурсамж, хөдөөгийн амьдрал, сэтгэлийн хүүрнэл.",
        bestForEn: "Human relationships, nature, memory, rural life and emotional storytelling.",
        references: "Terrence Malick",
        image: "/visual-styles/film/05.jpg",
        format: "short_film",
        defaultDur: 60,
        promptDirectiveMn:
          "Байгалийн уянгалаг кино (Terrence Malick хэв маяг): алтан цагийн нарны гэрэл, уудам байгаль, дотно уянгалаг камерын хөдөлгөөнтэй бүтээл найруулъя.",
        promptDirectiveEn:
          "Direct in Naturalistic Lyrical Cinema style (Terrence Malick): golden-hour natural light, intimate framing and fluid observational camera.",
      },
      {
        id: "film-06",
        number: 6,
        category: "film",
        titleMn: "Сонгодог уран зургийн хэв маяг (Classical Painterly)",
        titleEn: "Classical Painterly Cinema",
        descMn:
          "Нямбай өрсөн зохиомж, байгалийн гэрэл сүүдэр, баялаг бүтэц, тайван тогтуун камер, сонгодог уран зураг шиг кадр.",
        descEn:
          "Carefully composed frames, naturalistic light, rich textures, restrained camera movement and painting-like imagery.",
        bestForMn: "Түүхэн драм, эртний үеийн кино, язгууртны ертөнц, дүрслэх урлагийн өгүүлэмж.",
        bestForEn: "Historical drama, period films, aristocratic worlds and visual storytelling.",
        references: "Stanley Kubrick, Peter Greenaway",
        image: "/visual-styles/film/06.jpg",
        format: "short_film",
        defaultDur: 60,
        promptDirectiveMn:
          "Сонгодог уран зургийн кино (Stanley Kubrick / Barry Lyndon хэв маяг): лааны зөөлөн гэрэл, сонгодог уран зураг шиг нямбай зохиомжтой бүтээл найруулъя.",
        promptDirectiveEn:
          "Direct in Classical Painterly Cinema style (Kubrick): painterly compositions, natural candlelight, rich fabrics and stately camera poise.",
      },
      {
        id: "film-07",
        number: 7,
        category: "film",
        titleMn: "Нийгмийн бодит реализм (Gritty Social Realism)",
        titleEn: "Gritty Social Realism",
        descMn:
          "Гар камерын амьд хөдөлгөөн, бодит орчны гэрэл, хотын гудамж, даруу бүдэг өнгө, баримтат кино шиг үнэн ойр мэдрэмж.",
        descEn:
          "Handheld camera, available light, urban environments, muted colours, imperfect framing and documentary-like intimacy.",
        bestForMn: "Нийгмийн ялгаа, тэгш бус байдал, улс төрийн шүүмж, хотын амьдралын үнэн төрх.",
        bestForEn: "Class conflict, inequality, political criticism and social alienation.",
        references: "Mathieu Kassovitz, Ken Loach",
        image: "/visual-styles/film/07.jpg",
        format: "short_film",
        defaultDur: 60,
        promptDirectiveMn:
          "Нийгмийн бодит реализм (Gritty Social Realism): гар камерын амьд зураг авалт, бодит хотын орчин, баримтат мэт үнэн төрхтэй кино найруулъя.",
        promptDirectiveEn:
          "Direct in Gritty Social Realism style (Ken Loach / Kassovitz): handheld camera, natural street light, muted tones and raw authenticity.",
      },
      {
        id: "film-08",
        number: 8,
        category: "film",
        titleMn: "Романтик импрессионист кино (Romantic / Impressionistic)",
        titleEn: "Romantic / Impressionistic Cinema",
        descMn:
          "Баялаг дулаан өнгө, зөөлөн фокус, толины ойлт, сэтгэл хөдөлгөм гэрэл, хэмнэлт давталт, дотно ойрын зохиомж.",
        descEn:
          "Rich colour palettes, soft focus, reflections, expressive lighting, visual repetition and intimate compositions.",
        bestForMn: "Хүсэл тэмүүлэл, ганцаардал, дурсамж, хайр дурлал, нарийн сэтгэл хөдлөл.",
        bestForEn: "Desire, loneliness, nostalgia, memory and emotional ambiguity.",
        references: "Wong Kar-wai",
        image: "/visual-styles/film/08.jpg",
        format: "short_film",
        defaultDur: 60,
        promptDirectiveMn:
          "Романтик импрессионист кино (Вон Кар-Вайн хэв маяг): баялаг дулаан өнгө, зөөлөн фокус, шөнийн гэрлийн ойлттой сэтгэл хөдөлгөм кино найруулъя.",
        promptDirectiveEn:
          "Direct in Romantic Impressionistic Cinema style (Wong Kar-wai): lush jewel tones, step-printed softness, mirror reflections and aching intimacy.",
      },
      {
        id: "film-09",
        number: 9,
        category: "film",
        titleMn: "Абсурд ба ёжтой тайван кино (Absurdist / Deadpan)",
        titleEn: "Absurdist / Deadpan Cinema",
        descMn:
          "Хөдөлгөөнгүй статик кадр, эвгүй сонин өнцөг, даруу сэтгэл хөдлөлгүй жүжиглэлт, хүйтэн цэвэр орчин, зориудаар бүтээсэн эв хавгүй байдал.",
        descEn:
          "Static compositions, uncomfortable framing, restrained performances, sterile environments and deliberate visual awkwardness.",
        bestForMn: "Нийгмийн хэвшмэл ойлголт, тогтолцооны гажуудал, эрх мэдэл ба хөндийрөл.",
        bestForEn: "Social conventions, institutional absurdity, power and alienation.",
        references: "Yorgos Lanthimos, Roy Andersson",
        image: "/visual-styles/film/09.jpg",
        format: "short_film",
        defaultDur: 60,
        promptDirectiveMn:
          "Абсурд ба ёжтой тайван кино (Yorgos Lanthimos хэв маяг): хөдөлгөөнгүй статик кадр, хүйтэн цэвэр орчин, ёжтой тайван уур амьсгалтай кино найруулъя.",
        promptDirectiveEn:
          "Direct in Absurdist Deadpan Cinema style (Lanthimos / Andersson): locked-off static frames, sterile spaces and deadpan tonal precision.",
      },
      {
        id: "film-10",
        number: 10,
        category: "film",
        titleMn: "Психоделик ба туршилтын кино (Psychedelic / Experimental)",
        titleEn: "Psychedelic / Experimental Cinema",
        descMn:
          "Хурц онцгой өнгө, ер бусын камерын өнцөг, дүрсний хувирал, дотоод мэдрэмжийн дүрслэл, уламжлалт бус эвлүүлэг.",
        descEn:
          "Extreme colour, unusual camera perspectives, visual distortions, subjective imagery and unconventional editing.",
        bestForMn: "Ухамсар, мэдрэхүйн хувирал, сэтгэл зүй ба гүн ухааны туршилтын бүтээл.",
        bestForEn: "Consciousness, altered perception, psychological and metaphysical narratives.",
        references: "Gaspar Noé, Alejandro Jodorowsky",
        image: "/visual-styles/film/10.jpg",
        format: "short_film",
        defaultDur: 60,
        promptDirectiveMn:
          "Психоделик ба туршилтын кино (Gaspar Noé хэв маяг): хурц онцгой өнгө, ер бусын камерын өнцөг, мэдрэхүйн хувирлыг харуулах кино найруулъя.",
        promptDirectiveEn:
          "Direct in Psychedelic Experimental Cinema style (Gaspar Noé / Jodorowsky): hypnotic colour saturation, floating angles and subjective perception.",
      },
      {
        id: "film-11",
        number: 11,
        category: "film",
        titleMn: "Театрчилсан уран хийцтэй кино (Theatrical / Artificial)",
        titleEn: "Theatrical / Artificial Cinema",
        descMn:
          "Тусгайлан барьсан тайз, жижигрүүлсэн орчин, бүрэн хяналттай гэрэлтүүлэг, урлагийн өндөр хийцтэй зохиомж.",
        descEn:
          "Constructed sets, miniature environments, controlled lighting, deliberate artificiality and highly designed compositions.",
        bestForMn: "Үлгэр, уран зөгнөл, загварлаг инээдэм, зүйрлэлт өгүүлэмж.",
        bestForEn: "Fairy tales, fantasy, stylized comedy and allegorical narratives.",
        references: "Wes Anderson, Jean-Pierre Jeunet",
        image: "/visual-styles/film/11.jpg",
        format: "short_film",
        defaultDur: 60,
        promptDirectiveMn:
          "Театрчилсан уран хийцтэй кино (Jean-Pierre Jeunet / Wes Anderson хэв маяг): тусгайлан барьсан тайз, жижигрүүлсэн уран орчинтой кино найруулъя.",
        promptDirectiveEn:
          "Direct in Theatrical Artificial Cinema style (Jeunet / Anderson): handcrafted miniature sets, storybook lighting and intricate art direction.",
      },
      {
        id: "film-12",
        number: 12,
        category: "film",
        titleMn: "Өргөн хүрээт байгалийн эпик (Immersive Epic Naturalism)",
        titleEn: "Immersive Epic Naturalism",
        descMn:
          "Өргөн өнцгийн сүрлэг байгаль, орчноор дамжуулан өгүүлэх арга, байгалийн гэрэл ба цаг агаар, үзэгчийг үйл явдалд шууд татан оруулах зураг авалт.",
        descEn:
          "Wide-angle landscapes, environmental storytelling, natural light, atmospheric weather and physically immersive cinematography.",
        bestForMn: "Амьд үлдэх тэмцэл, түүхэн туульс, байгаль, иргэншил ба хүний тэсвэр хатуужил.",
        bestForEn: "Survival, historical epics, nature, civilization and human struggle.",
        references: "Alejandro G. Iñárritu, Emmanuel Lubezki",
        image: "/visual-styles/film/12.jpg",
        format: "short_film",
        defaultDur: 60,
        promptDirectiveMn:
          "Өргөн хүрээт байгалийн эпик (The Revenant / Lubezki хэв маяг): өргөн өнцгийн сүрлэг байгаль, цаг агаарын амьд орчин, байгалийн гэрлээр найруулъя.",
        promptDirectiveEn:
          "Direct in Immersive Epic Naturalism (Iñárritu / Lubezki): wide-angle natural light, visceral weather and sweeping environmental storytelling.",
      },
    ],
  },
  {
    id: "commercial",
    labelMn: "Брэнд ба сурталчилгаа",
    labelEn: "Commercial & Branding",
    subtitleMn: "Тансаг брэнд, сэтгэл хөдөлгөм реклам, CGI бүтээгдэхүүн ба туршилтын сурталчилгаа",
    subtitleEn: "12 commercial, luxury branding and product advertising aesthetics",
    items: [
      {
        id: "comm-01",
        number: 1,
        category: "commercial",
        titleMn: "Минималист тансаг сурталчилгаа (Minimalist Luxury)",
        titleEn: "Minimalist Luxury Advertising",
        descMn:
          "Цэвэрхэн дэвсгэр, даруу үсгийн хийц, тансаг зохиомж, бүтээгдэхүүнийг голчилсон зураглал, өргөн чөлөөтэй орон зай.",
        descEn:
          "Clean backgrounds, restrained typography, elegant composition, product-focused photography and generous negative space.",
        bestForMn: "Технологи, дээд зэрэглэлийн бүтээгдэхүүн, мэргэжлийн үйлчилгээ.",
        bestForEn: "Technology, premium products and professional services.",
        references: "Apple, Bang & Olufsen",
        image: "/visual-styles/commercial/01.jpg",
        format: "brand_ad",
        defaultDur: 30,
        promptDirectiveMn:
          "Минималист тансаг сурталчилгаа (Apple / Bang & Olufsen хэв маяг): цэвэр дэвсгэр, бүтээгдэхүүний нарийн хийцийг тодотгосон реклам найруулъя.",
        promptDirectiveEn:
          "Direct in Minimalist Luxury Advertising style (Apple / B&O): spotless studio negative space, sculpted product lighting and poised typography.",
      },
      {
        id: "comm-02",
        number: 2,
        category: "commercial",
        titleMn: "Сэтгэл хөдөлгөм амьдралын хэв маяг (Emotional Lifestyle)",
        titleEn: "Emotional Lifestyle Advertising",
        descMn:
          "Хүний харилцаа, өдөр тутмын дулаан агшин, зөөлөн гэрэл, амьд нүүрний хувирал, урам зориг өгөх түүх өгүүлэл.",
        descEn:
          "Human relationships, everyday moments, warm lighting, expressive faces and aspirational storytelling.",
        bestForMn: "Өргөн хэрэглээний брэнд, хоол хүнс, амьдралын хэв маяг, олон нийтийн аян.",
        bestForEn: "Consumer brands, food, lifestyle and community campaigns.",
        references: "Coca-Cola, Nike",
        image: "/visual-styles/commercial/02.jpg",
        format: "commercial_ad",
        defaultDur: 30,
        promptDirectiveMn:
          "Сэтгэл хөдөлгөм амьдралын хэв маяг (Coca-Cola хэв маяг): хүмүүсийн дулаан харилцаа, амьд инээмсэглэл, урам зориг өгөх реклам найруулъя.",
        promptDirectiveEn:
          "Direct in Emotional Lifestyle Advertising style (Coca-Cola / Nike): warm sunlit moments, genuine human connection and uplifting storytelling.",
      },
      {
        id: "comm-03",
        number: 3,
        category: "commercial",
        titleMn: "Кино урлагийн сурталчилгаа (Cinematic Commercial)",
        titleEn: "Cinematic Commercial Advertising",
        descMn:
          "Сүрлэг гэрэл сүүдэр, эрч хүчтэй камерын өнцөг, баялаг кино өнгө шүүлт, удаашруулсан дүрс, үйл явдалт өгүүлэмж.",
        descEn:
          "Dramatic lighting, dynamic camera angles, rich colour grading, slow motion and narrative-driven visuals.",
        bestForMn: "Спортын хувцас, автомашин, технологи, томоохон брэндийн кампанит ажил.",
        bestForEn: "Sportswear, automobiles, technology and major brand campaigns.",
        references: "Nike, Adidas",
        image: "/visual-styles/commercial/03.jpg",
        format: "commercial_ad",
        defaultDur: 30,
        promptDirectiveMn:
          "Кино урлагийн сурталчилгаа (Nike / Adidas хэв маяг): сүрлэг гэрэл сүүдэр, удаашруулсан дүрс, эрч хүчтэй өгүүлэмжтэй реклам найруулъя.",
        promptDirectiveEn:
          "Direct in Cinematic Commercial Advertising style (Nike / Adidas): dramatic lighting, high-speed slow motion and powerful narrative pacing.",
      },
      {
        id: "comm-04",
        number: 4,
        category: "commercial",
        titleMn: "Хөгжилтэй уран сэтгэмжит сурталчилгаа (Playful / Whimsical)",
        titleEn: "Playful / Whimsical Advertising",
        descMn:
          "Хэтрүүлэлтэй шинэлэг санаа, санаанд оромгүй дүрслэлийн зүйрлэл, хөгжилтэй дүрүүд, тод өнгө ба егөөдөлтэй өрнөл.",
        descEn:
          "Exaggerated concepts, unexpected visual metaphors, playful characters, bright palettes and humorous situations.",
        bestForMn: "Гэр бүлийн бүтээгдэхүүн, аппликэйшн, боловсрол, өргөн хэрэглээний брэнд.",
        bestForEn: "Family products, apps, education and consumer brands.",
        references: "IKEA, Duolingo",
        image: "/visual-styles/commercial/04.jpg",
        format: "commercial_ad",
        defaultDur: 30,
        promptDirectiveMn:
          "Хөгжилтэй уран сэтгэмжит сурталчилгаа (IKEA / Duolingo хэв маяг): санаанд оромгүй дүрслэл, хөгжилтэй үйл явдалтай тод өнгийн реклам найруулъя.",
        promptDirectiveEn:
          "Direct in Playful Whimsical Advertising style (IKEA / Duolingo): clever visual metaphors, witty humor and cheerful bright staging.",
      },
      {
        id: "comm-05",
        number: 5,
        category: "commercial",
        titleMn: "Загварын сэтгүүл маягийн тансаг хэв маяг (Luxury Editorial)",
        titleEn: "Luxury Editorial Advertising",
        descMn:
          "Загварын сэтгүүлийн зураг авалт, баримал мэт зохиомж, гүн сүүдэр, нарийн хийцтэй бичвэр, тансаг өнгөний сонголт.",
        descEn:
          "Fashion-editorial photography, sculptural composition, dramatic shadows, refined typography and sophisticated colour palettes.",
        bestForMn: "Хувцас загвар, үнэртэн, үнэт эдлэл, дээд зэрэглэлийн зочлох үйлчилгээ.",
        bestForEn: "Fashion, fragrances, jewellery and luxury hospitality.",
        references: "Chanel, Dior",
        image: "/visual-styles/commercial/05.jpg",
        format: "brand_ad",
        defaultDur: 30,
        promptDirectiveMn:
          "Загварын сэтгүүл маягийн тансаг сурталчилгаа (Chanel / Dior хэв маяг): баримал мэт зохиомж, гүн сүүдэр, тансаг өнгө аястай брэнд кино найруулъя.",
        promptDirectiveEn:
          "Direct in Luxury Editorial Advertising style (Chanel / Dior): sculptural fashion framing, dramatic shadow play and refined elegance.",
      },
      {
        id: "comm-06",
        number: 6,
        category: "commercial",
        titleMn: "Швейцар олон улсын типографи (Swiss / International Typographic)",
        titleEn: "Swiss / International Typographic",
        descMn:
          "Нарийн торлосон байрлал, хүчирхэг цэвэр бичвэр, геометр зохиомж, хязгаарлагдмал өнгө, дээд зэргийн тодорхой ойлгомжтой хийц.",
        descEn:
          "Grid systems, strong typography, geometric composition, limited colours and visual clarity.",
        bestForMn: "Байгууллагын өнгө төрх, технологи, албан байгууллага, мэргэжлийн үйлчилгээ.",
        bestForEn: "Corporate identity, technology, institutions and professional services.",
        image: "/visual-styles/commercial/06.jpg",
        format: "brand_ad",
        defaultDur: 30,
        promptDirectiveMn:
          "Швейцар олон улсын типографи хэв маяг: нарийн торлосон байрлал, хүчирхэг цэвэр бичвэр, геометр зохиомжтой брэндийн видео найруулъя.",
        promptDirectiveEn:
          "Direct in Swiss International Typographic style: disciplined grids, crisp geometric layouts and high-clarity visual hierarchy.",
      },
      {
        id: "comm-07",
        number: 7,
        category: "commercial",
        titleMn: "Поп-арт ба Максималист сурталчилгаа (Pop-Art / Maximalist)",
        titleEn: "Pop-Art / Maximalist Advertising",
        descMn:
          "Ханасан тод өнгө, томруулсан бичвэр, зоригтой график дүрс, хэмнэлтэй давталт, эрч хүч дүүрэн зохиомж.",
        descEn:
          "Saturated colours, oversized typography, bold graphics, visual repetition and energetic compositions.",
        bestForMn: "Залуучуудын брэнд, энтертайнмент, загвар, урамшууллын аян.",
        bestForEn: "Youth brands, entertainment, fashion and promotional campaigns.",
        image: "/visual-styles/commercial/07.jpg",
        format: "commercial_ad",
        defaultDur: 15,
        promptDirectiveMn:
          "Поп-арт ба Максималист сурталчилгаа (Pop-Art / Maximalist): ханасан тод өнгө, том бичвэр, эрч хүчтэй график хэмнэлтэй реклам найруулъя.",
        promptDirectiveEn:
          "Direct in Pop-Art Maximalist Advertising style: hyper-saturated colours, oversized type, graphic repetition and high-energy rhythm.",
      },
      {
        id: "comm-08",
        number: 8,
        category: "commercial",
        titleMn: "Байгалийн органик сурталчилгаа (Organic / Natural)",
        titleEn: "Organic / Natural Advertising",
        descMn:
          "Ургамлын элемент, газрын дулаан өнгө, байгалийн бүтэц, өдрийн зөөлөн гэрэл, бүтээгдэхүүний үнэн бодит зураглал.",
        descEn:
          "Botanical elements, earthy palettes, natural textures, soft daylight and authentic product photography.",
        bestForMn: "Арьс арчилгаа, эрүүл мэнд, органик хүнс, байгальд ээлтэй брэнд.",
        bestForEn: "Skincare, wellness, organic food and environmentally conscious brands.",
        image: "/visual-styles/commercial/08.jpg",
        format: "brand_ad",
        defaultDur: 30,
        promptDirectiveMn:
          "Байгалийн органик сурталчилгаа (Organic / Natural): ургамлын элемент, газрын дулаан өнгө, өдрийн зөөлөн гэрэлтэй цэвэр реклам найруулъя.",
        promptDirectiveEn:
          "Direct in Organic Natural Advertising style: botanical accents, warm earth textures, soft diffused daylight and authentic serenity.",
      },
      {
        id: "comm-09",
        number: 9,
        category: "commercial",
        titleMn: "Футуристик CGI ба 3D бүтээгдэхүүн (Futuristic CGI / 3D)",
        titleEn: "Futuristic CGI / 3D Product Advertising",
        descMn:
          "Агаарт хөвөх бүтээгдэхүүн, гялгар ойлттой материал, хурц гэрэлтүүлэг, бодит бус орон зай, нарийн 3D дүрслэл.",
        descEn:
          "Floating products, reflective materials, dramatic lighting, impossible environments and sophisticated 3D rendering.",
        bestForMn: "Электрон бараа, автомашин, программ хангамж, шинэлэг технологийн бүтээгдэхүүн.",
        bestForEn: "Electronics, automobiles, software and innovative products.",
        image: "/visual-styles/commercial/09.jpg",
        format: "commercial_ad",
        defaultDur: 30,
        promptDirectiveMn:
          "Футуристик CGI ба 3D бүтээгдэхүүн (Futuristic CGI / 3D): агаарт хөвөх бүтээгдэхүүн, гялгар ойлт, нарийн 3D дүрслэлтэй реклам найруулъя.",
        promptDirectiveEn:
          "Direct in Futuristic CGI 3D Product Advertising style: zero-gravity hero products, gleaming reflections and sleek impossible environments.",
      },
      {
        id: "comm-10",
        number: 10,
        category: "commercial",
        titleMn: "Ретро ба хуучны өнгө аяс (Retro / Vintage Advertising)",
        titleEn: "Retro / Vintage Advertising",
        descMn:
          "Дурсамжит хуучны өнгө, тухайн үеийн үсгийн хэв, хальсны ширхэг, элэгдсэн бүтэц, түүхэн дүрслэлийн элементүүд.",
        descEn:
          "Nostalgic colour palettes, period typography, grain, aged textures and historical visual references.",
        bestForMn: "Кафе, ресторан, хувцас загвар, соёлын бүтээгдэхүүн, уламжлалт брэнд.",
        bestForEn: "Cafés, restaurants, fashion, cultural products and heritage brands.",
        image: "/visual-styles/commercial/10.jpg",
        format: "brand_ad",
        defaultDur: 30,
        promptDirectiveMn:
          "Ретро ба хуучны өнгө аяс (Retro / Vintage): дурсамжит палитр, хальсны ширхэг, сонгодог постерын хийцтэй сурталчилгаа найруулъя.",
        promptDirectiveEn:
          "Direct in Retro Vintage Advertising style: warm nostalgic colour grading, period typography, analog grain and heritage charm.",
      },
      {
        id: "comm-11",
        number: 11,
        category: "commercial",
        titleMn: "Концептуал ба сюрреал сурталчилгаа (Conceptual / Surreal)",
        titleEn: "Conceptual / Surreal Advertising",
        descMn:
          "Санаанд оромгүй хослол, утга санааны дүрслэл, бодит бус нөхцөл байдал, оюунлаг егөөдөл.",
        descEn:
          "Unexpected juxtapositions, visual metaphors, impossible scenarios and intellectual humour.",
        bestForMn: "Бүтээлч агентлаг, соёлын байгууллага, өндөр түвшний брэндийн кампанит ажил.",
        bestForEn: "Creative agencies, cultural institutions and sophisticated brand campaigns.",
        image: "/visual-styles/commercial/11.jpg",
        format: "brand_ad",
        defaultDur: 30,
        promptDirectiveMn:
          "Концептуал ба сюрреал сурталчилгаа (Conceptual / Surreal): санаанд оромгүй дүрслэлийн хослол, оюунлаг егөөдөлтэй брэнд видео найруулъя.",
        promptDirectiveEn:
          "Direct in Conceptual Surreal Advertising style: clever visual juxtapositions, impossible staging and sharp conceptual wit.",
      },
      {
        id: "comm-12",
        number: 12,
        category: "commercial",
        titleMn: "Бруталист ба туршилтын сурталчилгаа (Brutalist / Experimental)",
        titleEn: "Brutalist / Experimental Advertising",
        descMn:
          "Түүхий зоригтой бичвэр, хэвшмэл бус байрлал, хурц ялгарал, тэгш бус зохиомж, анхаарал шууд татах этгээд дүрслэл.",
        descEn:
          "Raw typography, unconventional layouts, harsh contrasts, asymmetric composition and deliberately disruptive visuals.",
        bestForMn: "Бие даасан брэнд, технологийн гарааны бизнес, өвөрмөц соёл ба зоримог аян.",
        bestForEn: "Independent brands, technology startups, alternative culture and disruptive campaigns.",
        image: "/visual-styles/commercial/12.jpg",
        format: "commercial_ad",
        defaultDur: 15,
        promptDirectiveMn:
          "Бруталист ба туршилтын сурталчилгаа (Brutalist / Experimental): түүхий зоримог бичвэр, хурц ялгарал, тэгш бус зохиомжтой аян найруулъя.",
        promptDirectiveEn:
          "Direct in Brutalist Experimental Advertising style: raw kinetic typography, stark contrast, asymmetric cuts and disruptive energy.",
      },
    ],
  },
  {
    id: "social",
    labelMn: "Сошиал контентын дүрслэл",
    labelEn: "Social Content Styles",
    subtitleMn: "Инстаграм, ТикТок, Reels ба сошиал сувагт зориулсан 12 үр дүнтэй дүрслэлийн хэв маяг",
    subtitleEn: "12 high-impact visual languages built for social feeds, reels and communities",
    items: [
      {
        id: "soc-01",
        number: 1,
        category: "social",
        titleMn: "Сэтгүүл ба нийтлэлийн хэв маяг (Editorial / Magazine)",
        titleEn: "Editorial / Magazine Style",
        descMn:
          "Том гарчиг, нарийн хийцтэй үсгийн фонт, цэгцтэй бүтэц, чанартай гэрэл зураг, нямбай сонгосон өнгөний зохицол.",
        descEn:
          "Large headlines, sophisticated typography, structured layouts, photography and carefully selected colours.",
        bestForMn: "Боловсролын контент, оюун санааны манлайлал, соёлын платформ, номын сурталчилгаа.",
        bestForEn: "Educational content, thought leadership, cultural platforms and book promotions.",
        image: "/visual-styles/social/01.jpg",
        format: "social_content",
        defaultDur: 30,
        promptDirectiveMn:
          "Сэтгүүл ба нийтлэлийн хэв маяг (Editorial / Magazine): том цэгцтэй гарчиг, чанартай гэрэл зураг, дэгжин өнгөний зохицолтой сошиал контент найруулъя.",
        promptDirectiveEn:
          "Direct in Editorial Magazine Social Style: crisp editorial headlines, refined photography and structured visual hierarchy.",
      },
      {
        id: "soc-02",
        number: 2,
        category: "social",
        titleMn: "Минималист гоо зүй (Minimalist Aesthetic)",
        titleEn: "Minimalist Aesthetic",
        descMn:
          "Цэлгэр хоосон зай, даруу өнгө аяс, цэвэрхэн бичвэр, энгийн цэгцтэй зохиомж, илүүц чимэглэлгүй хийц.",
        descEn:
          "White space, restrained palettes, clean typography, simple compositions and minimal decoration.",
        bestForMn: "Хувийн брэнд, технологи, амьдралын хэв маяг, дээд зэрэглэлийн бизнес.",
        bestForEn: "Personal brands, technology, lifestyle and premium businesses.",
        image: "/visual-styles/social/02.jpg",
        format: "social_content",
        defaultDur: 15,
        promptDirectiveMn:
          "Минималист гоо зүй (Minimalist Aesthetic): цэлгэр хоосон зай, даруу цэвэр өнгө, эмх цэгцтэй сошиал бичлэг найруулъя.",
        promptDirectiveEn:
          "Direct in Minimalist Aesthetic Social Style: calm negative space, restrained colour palette and effortless modern clarity.",
      },
      {
        id: "soc-03",
        number: 3,
        category: "social",
        titleMn: "Тод типографи ба постер хэв маяг (Bold Typography / Poster)",
        titleEn: "Bold Typography / Poster Style",
        descMn:
          "Томруулсан тод үсэг, эрс тэс өнгөний ялгарал, илэрхийлэлтэй фонт, нүдэнд шууд тусах шаталсан бүтэц.",
        descEn:
          "Oversized lettering, striking contrasts, expressive typefaces and strong visual hierarchy.",
        bestForMn: "Зарлал, кампанит ажил, эшлэл, урамшуулал ба арга хэмжээ.",
        bestForEn: "Announcements, campaigns, quotes, promotions and events.",
        image: "/visual-styles/social/03.jpg",
        format: "social_content",
        defaultDur: 15,
        promptDirectiveMn:
          "Тод типографи ба постер хэв маяг (Bold Typography / Poster): томруулсан тод үсэг, хурц ялгаралтай анхаарал татах сошиал бичлэг найруулъя.",
        promptDirectiveEn:
          "Direct in Bold Typography Poster Style: oversized expressive lettering, high-contrast palettes and punchy social pacing.",
      },
      {
        id: "soc-04",
        number: 4,
        category: "social",
        titleMn: "Мийм ба интернэт соёл (Meme / Internet Culture)",
        titleEn: "Meme / Internet Culture",
        descMn:
          "Амьдралд ойр хошин мэдрэмж, олонд танил дүрслэлийн эшлэл, сэтгэл хөдлөлийн зураг, чөлөөт бичвэр ба соёлын хошигнол.",
        descEn:
          "Relatable humour, visual references, reaction images, unconventional typography and cultural commentary.",
        bestForMn: "Олон нийтийн идэвхжүүлэлт, энтертайнмент, чөлөөтэй брэндийн харилцаа.",
        bestForEn: "Community engagement, entertainment and informal brand communication.",
        image: "/visual-styles/social/04.jpg",
        format: "social_content",
        defaultDur: 15,
        promptDirectiveMn:
          "Мийм ба интернэт соёл (Meme / Internet Culture): амьдралд ойр хошин өнгө аяс, хурдан хэмнэлтэй үзэгчдийн сэтгэл татах сошиал видео найруулъя.",
        promptDirectiveEn:
          "Direct in Meme & Internet Culture Style: sharp relatable humour, expressive reaction beats and playful internet-native pacing.",
      },
      {
        id: "soc-05",
        number: 5,
        category: "social",
        titleMn: "Зурагт ба гар зургийн хэв маяг (Illustrated / Hand-Drawn)",
        titleEn: "Illustrated / Hand-Drawn",
        descMn:
          "Гар зургийн дүрүүд, чөлөөт таталбар, байгалийн бүтэц, гараар бичсэн үсэг, амьд илэрхийлэлтэй чимэг зураг.",
        descEn:
          "Drawn characters, doodles, organic textures, handwritten lettering and expressive illustrations.",
        bestForMn: "Түүх өгүүлэл, боловсрол, хүүхдийн контент, бүтээлч брэнд.",
        bestForEn: "Storytelling, education, children's content and creative brands.",
        image: "/visual-styles/social/05.jpg",
        format: "social_content",
        defaultDur: 30,
        promptDirectiveMn:
          "Зурагт ба гар зургийн хэв маяг (Illustrated / Hand-Drawn): чөлөөт гар зургийн дүрүүд, дулаан таталбар, гар бичвэртэй сошиал түүх найруулъя.",
        promptDirectiveEn:
          "Direct in Illustrated Hand-Drawn Social Style: charming doodles, organic paper textures and warm expressive characters.",
      },
      {
        id: "soc-06",
        number: 6,
        category: "social",
        titleMn: "Кино маягийн өгүүлэмж (Cinematic Storytelling)",
        titleEn: "Cinematic Storytelling",
        descMn:
          "Киноны өнгө шүүлт, сүрлэг гэрэлтүүлэг, уур амьсгалтай зураг авалт, үйл явдал өгүүлсэн гүн зохиомж.",
        descEn:
          "Film-like colour grading, dramatic lighting, atmospheric photography and narrative compositions.",
        bestForMn: "Аялал, кино бүтээл, хувийн түүх, соёлын контент ба брэндийн түүх.",
        bestForEn: "Travel, filmmaking, personal stories, cultural content and brand narratives.",
        image: "/visual-styles/social/06.jpg",
        format: "social_content",
        defaultDur: 30,
        promptDirectiveMn:
          "Кино маягийн өгүүлэмж (Cinematic Storytelling): киноны өнгө шүүлт, сэтгэл хөдөлгөм гэрэл сүүдэртэй богино сошиал кино найруулъя.",
        promptDirectiveEn:
          "Direct in Cinematic Storytelling Social Style: filmic grading, atmospheric lighting and emotionally resonant vertical frames.",
      },
      {
        id: "soc-07",
        number: 7,
        category: "social",
        titleMn: "3D Дүр ба маскот контент (3D Character / Mascot)",
        titleEn: "3D Character / Mascot Content",
        descMn:
          "Өвөрмөц хэв маягтай 3D дүрүүд, амьд нүүрний хувирал, хөгжилтэй орчин, танигдахуйц байнгын маскот дүр.",
        descEn:
          "Stylized 3D characters, expressive faces, playful environments and recognizable recurring mascots.",
        bestForMn: "Брэндийн дүр төрх, боловсролын платформ, энтертайнмент, хүүхдийн бүтээгдэхүүн.",
        bestForEn: "Brand personalities, educational platforms, entertainment and children's products.",
        image: "/visual-styles/social/07.jpg",
        format: "social_content",
        defaultDur: 30,
        promptDirectiveMn:
          "3D Дүр ба маскот контент (3D Character / Mascot): хөгжилтэй илэрхийлэлтэй 3D маскот дүртэй, танигдахуйц сошиал цуврал найруулъя.",
        promptDirectiveEn:
          "Direct in 3D Character Mascot Style: charming recurring 3D mascot, lively facial acting and vibrant studio sets.",
      },
      {
        id: "soc-08",
        number: 8,
        category: "social",
        titleMn: "Инфографик ба өгөгдлийн хэв маяг (Infographic / Data-Driven)",
        titleEn: "Infographic / Data-Driven",
        descMn:
          "График, диаграмм, дүрс тэмдэг, тоон үзүүлэлт, дүрслэлээр тайлбарласан цэгцтэй мэдээлэл.",
        descEn:
          "Charts, diagrams, icons, statistics, visual explanations and structured information.",
        bestForMn: "Судалгаа, бизнес, технологи, боловсрол ба мэдээ мэдээлэл.",
        bestForEn: "Research, business, technology, education and news.",
        image: "/visual-styles/social/08.jpg",
        format: "social_content",
        defaultDur: 30,
        promptDirectiveMn:
          "Инфографик ба өгөгдлийн хэв маяг (Infographic / Data-Driven): тоон үзүүлэлт, цэгцтэй диаграмм, ойлгомжтой дүрс тэмдэгтэй сошиал тайлбар найруулъя.",
        promptDirectiveEn:
          "Direct in Infographic Data-Driven Social Style: clean animated statistics, sharp diagrams and scannable insight cards.",
      },
      {
        id: "soc-09",
        number: 9,
        category: "social",
        titleMn: "Коллаж ба дурсамжийн дэвтэр (Collage / Scrapbook)",
        titleEn: "Collage / Scrapbook",
        descMn:
          "Давхарласан гэрэл зураг, цаасны бүтэц, хайчилбар, наалт, гар бичвэр, холимог урлагийн элементүүд.",
        descEn:
          "Layered photographs, paper textures, cutouts, stickers, handwritten elements and mixed media.",
        bestForMn: "Загвар, залуучуудын соёл, хувийн түүх өгүүлэл, уран бүтээлчдийн хүрээлэл.",
        bestForEn: "Fashion, youth culture, personal storytelling and artistic communities.",
        image: "/visual-styles/social/09.jpg",
        format: "social_content",
        defaultDur: 30,
        promptDirectiveMn:
          "Коллаж ба дурсамжийн дэвтэр (Collage / Scrapbook): давхарласан гэрэл зураг, цаасан хайчилбар, гар бичвэрийн хослолтой бүтээлч сошиал бичлэг найруулъя.",
        promptDirectiveEn:
          "Direct in Collage Scrapbook Social Style: tactile layered photos, torn paper edges, stickers and mixed-media energy.",
      },
      {
        id: "soc-10",
        number: 10,
        category: "social",
        titleMn: "Ретро ба Y2K дижитал гоо зүй (Retro / Y2K Digital)",
        titleEn: "Retro / Y2K Digital Aesthetic",
        descMn:
          "Хуучны дижитал график, металл гялгар үсэг, өнгөний уусалт, пиксел элемент, 2000-аад оны технологийн дурсамж.",
        descEn:
          "Vintage digital graphics, chrome lettering, gradients, pixel elements and nostalgic technology references.",
        bestForMn: "Хөгжим, загвар, энтертайнмент, залуучуудад чиглэсэн аян.",
        bestForEn: "Music, fashion, entertainment and youth-oriented campaigns.",
        image: "/visual-styles/social/10.jpg",
        format: "social_content",
        defaultDur: 15,
        promptDirectiveMn:
          "Ретро ба Y2K дижитал гоо зүй (Retro / Y2K Digital): хром гялгар үсэг, пиксел элемент, 2000-аад оны дурсамжит дижитал хэв маягаар найруулъя.",
        promptDirectiveEn:
          "Direct in Retro Y2K Digital Aesthetic: liquid chrome typography, retro pixel UI touches and luminous iridescent gradients.",
      },
      {
        id: "soc-11",
        number: 11,
        category: "social",
        titleMn: "Бруталист ба туршилтын хэв маяг (Brutalist / Experimental)",
        titleEn: "Brutalist / Experimental",
        descMn:
          "Тэгш бус зохиомж, түүхий бичвэр, хурц ялгарал, ер бусын тайралт, хэвшмэл бус шинэлэг байрлал.",
        descEn:
          "Asymmetrical layouts, raw typography, aggressive contrasts, unusual cropping and unconventional composition.",
        bestForMn: "Бие даасан бүтээлчид, шүүмжлэлт нийтлэл, өвөрмөц соёл ба уран бүтээлийн брэнд.",
        bestForEn: "Independent creators, critical commentary, alternative culture and artistic brands.",
        image: "/visual-styles/social/11.jpg",
        format: "social_content",
        defaultDur: 15,
        promptDirectiveMn:
          "Бруталист ба туршилтын сошиал хэв маяг (Brutalist / Experimental): тэгш бус зохиомж, түүхий хурц бичвэр, этгээд өнгөний ялгаралтай видео найруулъя.",
        promptDirectiveEn:
          "Direct in Brutalist Experimental Social Style: bold asymmetric frames, raw type and high-impact avant-garde rhythm.",
      },
      {
        id: "soc-12",
        number: 12,
        category: "social",
        titleMn: "Амьд UGC хэв маяг (Lifestyle / Authentic UGC)",
        titleEn: "Lifestyle / Authentic UGC",
        descMn:
          "Байгалийн энгийн зураг авалт, өдөр тутмын бодит орчин, чин сэтгэлийн агшин, хувийн өнцгөөс өгүүлсэн амьд төрх.",
        descEn:
          "Natural photography, everyday environments, candid moments, personal perspectives and authentic unpolished presentation.",
        bestForMn: "Хүрээлэл бүрдүүлэх, хэрэглэгчийн сэтгэгдэл, жижиг бизнес, амьдралд ойр түүх.",
        bestForEn: "Community building, testimonials, small businesses and relatable storytelling.",
        image: "/visual-styles/social/12.jpg",
        format: "ugc",
        defaultDur: 30,
        promptDirectiveMn:
          "Амьд UGC хэв маяг (Authentic UGC): гар утасны мэт байгалийн зураг авалт, чин сэтгэлийн өдөр тутмын орчинтой хэрэглэгчийн бичлэг найруулъя.",
        promptDirectiveEn:
          "Direct in Authentic UGC Lifestyle Style: natural handheld framing, candid everyday lighting and genuine creator voice.",
      },
    ],
  },
  {
    id: "explainer",
    labelMn: "Тайлбар видеоны хэв маяг",
    labelEn: "Explainer Video Styles",
    subtitleMn: "Нарийн санаа, бүтээгдэхүүн, судалгаа ба боловсролын сэдвийг ойлгомжтой өгүүлэх 12 хэв маяг",
    subtitleEn: "12 structured visual formats to clarify ideas, systems, research and products",
    items: [
      {
        id: "exp-01",
        number: 1,
        category: "explainer",
        titleMn: "2D Хөдөлгөөнт график (2D Motion Graphics)",
        titleEn: "2D Motion Graphics",
        descMn:
          "Хөдөлгөөнт геометр дүрс, дүрс тэмдэг, чимэг зураг, цэвэрхэн уялдаатай шилжилтүүд.",
        descEn:
          "Animated shapes, icons, illustrations and smooth graphic transitions.",
        bestForMn: "Технологи, боловсрол, бизнесийн үзэл баримтлал.",
        bestForEn: "Technology, education and business concepts.",
        image: "/visual-styles/explainer/01.jpg",
        format: "explainer",
        defaultDur: 60,
        promptDirectiveMn:
          "2D Хөдөлгөөнт график (2D Motion Graphics): цэвэрхэн геометр дүрс, дүрс тэмдэг, уялдаатай шилжилттэй тайлбар видео найруулъя.",
        promptDirectiveEn:
          "Direct in 2D Motion Graphics Explainer Style: sleek vector icons, fluid geometric transitions and clear concept breakdown.",
      },
      {
        id: "exp-02",
        number: 2,
        category: "explainer",
        titleMn: "Цагаан самбарын анимэйшн (Whiteboard Animation)",
        titleEn: "Whiteboard Animation",
        descMn:
          "Цагаан дэвсгэр дээр гараар зурж гарч ирэх ойлгомжтой, шат дараалсан дүрслэлүүд.",
        descEn:
          "Hand-drawn illustrations appearing live on a crisp white background.",
        bestForMn: "Сургалт, үйл явцын дараалал, нарийн төвөгтэй сэдвийн тайлбар.",
        bestForEn: "Teaching, step-by-step processes and complex explanations.",
        image: "/visual-styles/explainer/02.jpg",
        format: "explainer",
        defaultDur: 60,
        promptDirectiveMn:
          "Цагаан самбарын анимэйшн (Whiteboard Animation): цагаан самбар дээр гараар зурж тайлбарлах ойлгомжтой сургалтын видео найруулъя.",
        promptDirectiveEn:
          "Direct in Whiteboard Animation Style: crisp hand-drawn marker sketches building step by step on a bright white board.",
      },
      {
        id: "exp-03",
        number: 3,
        category: "explainer",
        titleMn: "Изометрик 3D (Isometric 3D)",
        titleEn: "Isometric 3D",
        descMn:
          "Ташуу өнцгөөс бүхэлд нь тольдох гурван хэмжээст нарийвчилсан жижигрүүлсэн орчин.",
        descEn:
          "Three-dimensional miniature environments viewed from a crisp angled perspective.",
        bestForMn: "Дэд бүтэц, систем, уран барилга, технологи.",
        bestForEn: "Infrastructure, systems, architecture and technology.",
        image: "/visual-styles/explainer/03.jpg",
        format: "explainer",
        defaultDur: 60,
        promptDirectiveMn:
          "Изометрик 3D (Isometric 3D): ташуу өнцгөөс бүхэлд нь харуулах гурван хэмжээст систем, дэд бүтцийн тайлбар видео найруулъя.",
        promptDirectiveEn:
          "Direct in Isometric 3D Explainer Style: clean angled 3D diorama illustrating interconnected systems and infrastructure.",
      },
      {
        id: "exp-04",
        number: 4,
        category: "explainer",
        titleMn: "Кинетик типографи (Kinetic Typography)",
        titleEn: "Kinetic Typography",
        descMn:
          "Хэмнэлтэй хөдлөх үг, үсэг, анхаарал шууд татах эрч хүчтэй бичвэрийн зохиомж.",
        descEn:
          "Animated words, expressive letters and rhythmic typographic compositions.",
        bestForMn: "Гүн ухаан, хийсвэр санаа, тоон баримт, гол мэдээлэл.",
        bestForEn: "Philosophy, abstract ideas, statistics and key messages.",
        image: "/visual-styles/explainer/04.jpg",
        format: "explainer",
        defaultDur: 30,
        promptDirectiveMn:
          "Кинетик типографи (Kinetic Typography): хэмнэлтэй хөдлөх тод үсэг бичвэрээр гол санааг оновчтой илэрхийлэх видео найруулъя.",
        promptDirectiveEn:
          "Direct in Kinetic Typography Explainer Style: bold animated lettering synchronized to narration rhythm and sharp emphasis.",
      },
      {
        id: "exp-05",
        number: 5,
        category: "explainer",
        titleMn: "Хавтгай вектор дүрийн анимэйшн (Flat Vector Character)",
        titleEn: "Flat Vector Character Animation",
        descMn:
          "Энгийн цэвэр дүрүүд, эмх цэгцтэй геометр хэлбэр, илэрхийлэлтэй амьд хөдөлгөөн.",
        descEn:
          "Simplified characters, clean geometry and expressive editorial movement.",
        bestForMn: "Хүний зан үйл, нийгмийн асуудал, түүх өгүүлэх тайлбар.",
        bestForEn: "Human behaviour, social issues and character-led storytelling.",
        image: "/visual-styles/explainer/05.jpg",
        format: "explainer",
        defaultDur: 60,
        promptDirectiveMn:
          "Хавтгай вектор дүрийн анимэйшн (Flat Vector Character): энгийн цэвэр дүрүүд, ойлгомжтой геометр зохиомжтой тайлбар видео найруулъя.",
        promptDirectiveEn:
          "Direct in Flat Vector Character Animation Style: clean geometric characters enacting clear, relatable scenarios.",
      },
      {
        id: "exp-06",
        number: 6,
        category: "explainer",
        titleMn: "3D Бүтээгдэхүүний дүрслэл (3D Product Visualization)",
        titleEn: "3D Product Visualization",
        descMn:
          "Нарийвчилсан 3D биет, задгай харагдац, механизмын ажиллагааг тодорхой харуулах загварчлал.",
        descEn:
          "Detailed 3D objects, exploded views and precision simulated mechanisms.",
        bestForMn: "Бүтээгдэхүүний танилцуулга, инженерчлэл, программ хангамж.",
        bestForEn: "Product demonstrations, engineering and software hardware.",
        image: "/visual-styles/explainer/06.jpg",
        format: "explainer",
        defaultDur: 30,
        promptDirectiveMn:
          "3D Бүтээгдэхүүний дүрслэл (3D Product Visualization): задгай харагдац, нарийн механизмыг студийн гэрлээр харуулах тайлбар видео найруулъя.",
        promptDirectiveEn:
          "Direct in 3D Product Visualization Style: hyper-clean exploded-view 3D components demonstrating engineering precision.",
      },
      {
        id: "exp-07",
        number: 7,
        category: "explainer",
        titleMn: "Нийтлэлийн коллаж (Editorial Collage)",
        titleEn: "Editorial Collage",
        descMn:
          "Гэрэл зураг, хайчилбар, цаасны бүтэц, бичвэр, олон давхар уран сайхны зохиомж.",
        descEn:
          "Photographs, cut-outs, textures, typography and layered editorial compositions.",
        bestForMn: "Түүх, улс төр, соёл, шүүмжлэлт тайлбар.",
        bestForEn: "History, politics, culture and critical commentary.",
        image: "/visual-styles/explainer/07.jpg",
        format: "explainer",
        defaultDur: 60,
        promptDirectiveMn:
          "Нийтлэлийн коллаж (Editorial Collage): архивын гэрэл зураг, цаасан хайчилбар, давхарласан бичвэртэй гүнзгий тайлбар видео найруулъя.",
        promptDirectiveEn:
          "Direct in Editorial Collage Explainer Style: archival photographs, torn paper cutouts, halftone textures and sharp commentary.",
      },
      {
        id: "exp-08",
        number: 8,
        category: "explainer",
        titleMn: "Минималист инфографик (Minimalist Infographic)",
        titleEn: "Minimalist Infographic",
        descMn:
          "Цэгцтэй диаграмм, дүрс тэмдэг, тоон график, даруу цэвэр хөдөлгөөн.",
        descEn:
          "Structured diagrams, crisp icons, charts and restrained analytical motion.",
        bestForMn: "Судалгаа, эдийн засаг, өгөгдөл, шинжилгээний сэдэв.",
        bestForEn: "Research, economics, data and analytical subjects.",
        image: "/visual-styles/explainer/08.jpg",
        format: "explainer",
        defaultDur: 60,
        promptDirectiveMn:
          "Минималист инфографик (Minimalist Infographic): цэгцтэй диаграмм, тодорхой дүрс тэмдэг, даруу хөдөлгөөнтэй шинжилгээний видео найруулъя.",
        promptDirectiveEn:
          "Direct in Minimalist Infographic Explainer Style: restrained diagrams, clean data icons and crisp analytical pacing.",
      },
      {
        id: "exp-09",
        number: 9,
        category: "explainer",
        titleMn: "Цаасан хайчилбар анимэйшн (Paper Cut-out Animation)",
        titleEn: "Paper Cut-out Animation",
        descMn:
          "Давхарласан цаасны бодит бүтэц, зөөлөн сүүдэр, гар хийцийн дулаан хөдөлгөөн.",
        descEn:
          "Layered paper textures, physical shadow depth and handcrafted stop-like movement.",
        bestForMn: "Хүүхдийн боловсрол, түүх, бүтээлч түүх өгүүлэл.",
        bestForEn: "Children's education, history and creative storytelling.",
        image: "/visual-styles/explainer/09.jpg",
        format: "explainer",
        defaultDur: 60,
        promptDirectiveMn:
          "Цаасан хайчилбар анимэйшн (Paper Cut-out Animation): давхарласан цаасны бүтэц, гар хийцийн дулаан мэдрэмжтэй тайлбар видео найруулъя.",
        promptDirectiveEn:
          "Direct in Paper Cut-out Explainer Style: handcrafted layered paper scenes with tactile grain and soft depth shadows.",
      },
      {
        id: "exp-10",
        number: 10,
        category: "explainer",
        titleMn: "Кино баримтат хэв маяг (Cinematic Documentary)",
        titleEn: "Cinematic Documentary",
        descMn:
          "Бодит дүрс бичлэг, архивын зураг, тайлбар өгүүлэл, кино маягийн уялдаатай эвлүүлэг.",
        descEn:
          "Real footage, archival imagery, narration and cinematic documentary editing.",
        bestForMn: "Түүх, шинжлэх ухаан, нийгэм, эрэн сурвалжлах сэдэв.",
        bestForEn: "History, science, society and investigative subjects.",
        image: "/visual-styles/explainer/10.jpg",
        format: "explainer",
        defaultDur: 180,
        promptDirectiveMn:
          "Кино баримтат хэв маяг (Cinematic Documentary): архивын дүрслэл, гүн өгүүлэл, кино эвлүүлэгтэй баримтат тайлбар видео найруулъя.",
        promptDirectiveEn:
          "Direct in Cinematic Documentary Explainer Style: atmospheric archival visuals, compelling voiceover and measured documentary pacing.",
      },
      {
        id: "exp-11",
        number: 11,
        category: "explainer",
        titleMn: "Стоп-моушн анимэйшн (Stop-motion Animation)",
        titleEn: "Stop-motion Animation",
        descMn:
          "Бодит биет болон загварыг кадр бүрээр нь хөдөлгөж бүтээсэн өвөрмөц анимэйшн.",
        descEn:
          "Physical objects or handcrafted models animated frame by frame.",
        bestForMn: "Бүтээлч боловсрол, санаанд тогтох өвөрмөц танилцуулга.",
        bestForEn: "Creative education and memorable tactile demonstrations.",
        image: "/visual-styles/explainer/11.jpg",
        format: "explainer",
        defaultDur: 60,
        promptDirectiveMn:
          "Стоп-моушн анимэйшн (Stop-motion Animation): биет жижигрүүлсэн загваруудыг кадр бүрээр амилуулах бүтээлч тайлбар видео найруулъя.",
        promptDirectiveEn:
          "Direct in Stop-motion Animation Explainer Style: physical miniature props animated frame by frame under warm studio lighting.",
      },
      {
        id: "exp-12",
        number: 12,
        category: "explainer",
        titleMn: "Өгөгдөлд суурилсан хөдөлгөөнт дизайн (Data-driven Motion)",
        titleEn: "Data-driven Motion Design",
        descMn:
          "Хөдөлгөөнт график, газрын зураг, цаг хугацааны шугам, дүрсжүүлсэн их өгөгдөл.",
        descEn:
          "Animated charts, dynamic maps, timelines and visually compelling datasets.",
        bestForMn: "Эдийн засаг, шинжлэх ухаан, статистик, төрийн бодлого.",
        bestForEn: "Economics, science, statistics and public policy.",
        image: "/visual-styles/explainer/12.jpg",
        format: "explainer",
        defaultDur: 60,
        promptDirectiveMn:
          "Өгөгдөлд суурилсан хөдөлгөөнт дизайн (Data-driven Motion Design): хөдөлгөөнт график, газрын зураг, цаг хугацааны шугамтай тайлбар видео найруулъя.",
        promptDirectiveEn:
          "Direct in Data-driven Motion Design Style: animated telemetry charts, geographic arcs and sleek synchronized timelines.",
      },
    ],
  },
];
