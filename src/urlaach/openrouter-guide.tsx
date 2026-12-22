"use client";

import { useState } from "react";

import { useLocale } from "@/i18n";

type StepId = 1 | 2 | 3 | 4;

type GuideStep = {
  id: StepId;
  titleMn: string;
  titleEn: string;
  summaryMn: string;
  summaryEn: string;
  tipsMn: string[];
  tipsEn: string[];
  href?: string;
  linkLabelMn?: string;
  linkLabelEn?: string;
};

const STEPS: readonly GuideStep[] = [
  {
    id: 1,
    titleMn: "OpenRouter бүртгэл үүсгэх",
    titleEn: "Create an OpenRouter Account",
    summaryMn:
      "openrouter.ai руу орж, баруун дээд буланд байгаа \"Sign In\" эсвэл \"Sign Up\" товчийг дарна. Google, GitHub эсвэл имэйл хаягаараа 30 секундэд үнэгүй бүртгүүлж болно.",
    summaryEn:
      "Visit openrouter.ai and click \"Sign In\" or \"Sign Up\" in the top-right corner. You can create a free account in seconds with Google, GitHub, or email.",
    tipsMn: [
      "Имэйлээр бүртгүүлбэл ирсэн баталгаажуулах холбоосоор нэг удаа орно.",
      "Нэвтэрсний дараа нэг л бүртгэлээр зураг, видео, дуу хоолойн бүх загварыг ашиглана.",
    ],
    tipsEn: [
      "If using email, confirm the verification link sent to your inbox.",
      "One account unlocks all image, video, and voice models in Urlaach Studio.",
    ],
    href: "https://openrouter.ai",
    linkLabelMn: "openrouter.ai нээх ↗",
    linkLabelEn: "Open openrouter.ai ↗",
  },
  {
    id: 2,
    titleMn: "Дансаа цэнэглэх (Credits)",
    titleEn: "Top Up Your Balance (Credits)",
    summaryMn:
      "OpenRouter-ийн \"Credits\" хуудас руу орж \"Add Credits\" товчийг дарна. Анх турших бол $5 эсвэл $10-оор цэнэглэхэд хангалттай ($10 ≈ ~34,500₮).",
    summaryEn:
      "Go to the Credits page on OpenRouter and click \"Add Credits\". Starting with $5 or $10 is plenty for testing.",
    tipsMn: [
      "Олон улсын төлбөрийн карт (Visa / Mastercard) болон зарим виртуал карт дэмжинэ.",
      "\"Auto Top-up\"-ыг эхэндээ унтраатай байлгавал санамсаргүй илүү төлбөрөөс сэргийлнэ.",
    ],
    tipsEn: [
      "International Visa/Mastercard and supported virtual cards are accepted.",
      "Keep Auto Top-up disabled at first if you want strict budget control.",
    ],
    href: "https://openrouter.ai/settings/credits",
    linkLabelMn: "Credits хуудас нээх ↗",
    linkLabelEn: "Open Credits page ↗",
  },
  {
    id: 3,
    titleMn: "API түлхүүр үүсгэж хуулах",
    titleEn: "Create & Copy Your API Key",
    summaryMn:
      "\"Keys\" цэс рүү орж \"Create Key\" дарна. Нэрэндээ \"Urlaach Studio\" гэж бичээд үүссэн \"sk-or-v1-...\" түлхүүрийг тэр дор нь хуулж авна.",
    summaryEn:
      "Open the Keys page and click \"Create Key\". Name it \"Urlaach Studio\", optionally set a credit limit, and copy the generated \"sk-or-v1-...\" key immediately.",
    tipsMn: [
      "Түлхүүр нэг л удаа бүтэн харагддаг болохоор хаахаасаа өмнө заавал хуулна.",
      "Аюулгүй байдлын үүднээс түлхүүрээ олон нийтийн газар, чатад бүү илгээ.",
    ],
    tipsEn: [
      "The full key is shown only once—copy it before closing the dialog.",
      "Keep your key private; never share it in public chats or screenshots.",
    ],
    href: "https://openrouter.ai/settings/keys",
    linkLabelMn: "API Keys хуудас нээх ↗",
    linkLabelEn: "Open API Keys page ↗",
  },
  {
    id: 4,
    titleMn: "Урлаач Студид түлхүүрээ тохируулах",
    titleEn: "Set the Key in Urlaach Studio",
    summaryMn:
      "Урлаач Студид зүүн доод булангийн холболтын төлөв эсвэл Тохиргоо → OpenRouter API түлхүүр хэсгийг нээж, хуулсан \"sk-or-...\" түлхүүрээ буулгаад \"Хадгалах\" товчийг дарна.",
    summaryEn:
      "In Urlaach Studio, open the connection status lamp or Settings → OpenRouter API key, paste your \"sk-or-...\" key, and click \"Save key\".",
    tipsMn: [
      "Таны түлхүүр зөвхөн энэ төхөөрөмжийн httpOnly күүкид аюулгүй хадгалагдана.",
      "Ногоон гэрэл асаж \"OpenRouter холбогдсон\" гэж гарвал бүтээл хийж эхлэхэд бэлэн!",
    ],
    tipsEn: [
      "Your key stays inside a secure httpOnly cookie on your local browser.",
      "Once the status lamp turns green (\"Connected\"), you are ready to create.",
    ],
  },
];

function StepIllustration({ step, mn }: { step: StepId; mn: boolean }) {
  const frameBg = "#111216";
  const barBg = "#1b1d24";
  const cardBg = "#171920";
  const border = "rgba(255,255,255,0.12)";
  const accent = "#e11d48";
  const emerald = "#10b981";
  const muted = "#9ca3af";
  const ink = "#f3f4f6";

  if (step === 1) {
    return (
      <svg viewBox="0 0 320 156" width="100%" role="img" aria-label={mn ? "1-р алхам: OpenRouter бүртгэл" : "Step 1: OpenRouter sign up"}>
        <rect x="1" y="1" width="318" height="154" rx="12" fill={frameBg} stroke={border} />
        <rect x="1" y="1" width="318" height="28" rx="12" fill={barBg} />
        <circle cx="16" cy="15" r="4" fill="#ef4444" opacity="0.7" />
        <circle cx="29" cy="15" r="4" fill="#f59e0b" opacity="0.7" />
        <circle cx="42" cy="15" r="4" fill="#10b981" opacity="0.7" />
        <rect x="64" y="8" width="150" height="14" rx="7" fill="#0d0e12" />
        <text x="139" y="18" textAnchor="middle" fill={muted} fontSize="8.5" fontFamily="ui-monospace, monospace">
          openrouter.ai
        </text>
        <rect x="242" y="7" width="64" height="16" rx="5" fill={accent} />
        <text x="274" y="18" textAnchor="middle" fill="#fff" fontSize="8.5" fontWeight="600">
          Sign Up
        </text>
        <rect x="70" y="46" width="180" height="94" rx="10" fill={cardBg} stroke={border} />
        <text x="160" y="66" textAnchor="middle" fill={ink} fontSize="10.5" fontWeight="700">
          {mn ? "Бүртгүүлэх" : "Create account"}
        </text>
        <rect x="88" y="76" width="144" height="22" rx="6" fill="#252833" stroke={accent} strokeWidth="1.4" />
        <text x="160" y="90" textAnchor="middle" fill={ink} fontSize="9" fontWeight="600">
          {mn ? "Google-ээр үргэлжлүүлэх" : "Continue with Google"}
        </text>
        <rect x="88" y="106" width="144" height="22" rx="6" fill="#20222b" stroke={border} />
        <text x="160" y="120" textAnchor="middle" fill={muted} fontSize="9">
          {mn ? "GitHub эсвэл имэйл" : "GitHub or email"}
        </text>
      </svg>
    );
  }

  if (step === 2) {
    return (
      <svg viewBox="0 0 320 156" width="100%" role="img" aria-label={mn ? "2-р алхам: Данс цэнэглэх" : "Step 2: Add credits"}>
        <rect x="1" y="1" width="318" height="154" rx="12" fill={frameBg} stroke={border} />
        <rect x="1" y="1" width="318" height="28" rx="12" fill={barBg} />
        <text x="18" y="19" fill={ink} fontSize="9" fontWeight="600">
          OpenRouter · Settings / Credits
        </text>
        <rect x="20" y="44" width="280" height="36" rx="8" fill={cardBg} stroke={border} />
        <text x="34" y="60" fill={muted} fontSize="8">
          {mn ? "Одоогийн үлдэгдэл" : "Current balance"}
        </text>
        <text x="34" y="74" fill={ink} fontSize="13" fontWeight="700" fontFamily="ui-monospace, monospace">
          $10.00
        </text>
        <rect x="208" y="51" width="80" height="22" rx="6" fill={accent} />
        <text x="248" y="65" textAnchor="middle" fill="#fff" fontSize="9" fontWeight="600">
          Add Credits
        </text>
        <rect x="20" y="92" width="86" height="46" rx="8" fill={cardBg} stroke={border} />
        <text x="63" y="112" textAnchor="middle" fill={ink} fontSize="12" fontWeight="700">$5</text>
        <text x="63" y="128" textAnchor="middle" fill={muted} fontSize="8">~17,250₮</text>
        <rect x="117" y="92" width="86" height="46" rx="8" fill="#23121a" stroke={accent} strokeWidth="1.6" />
        <text x="160" y="112" textAnchor="middle" fill="#fff" fontSize="12" fontWeight="700">$10</text>
        <text x="160" y="128" textAnchor="middle" fill="#fda4af" fontSize="8">~34,500₮</text>
        <rect x="214" y="92" width="86" height="46" rx="8" fill={cardBg} stroke={border} />
        <text x="257" y="112" textAnchor="middle" fill={ink} fontSize="12" fontWeight="700">$25</text>
        <text x="257" y="128" textAnchor="middle" fill={muted} fontSize="8">~86,250₮</text>
      </svg>
    );
  }

  if (step === 3) {
    return (
      <svg viewBox="0 0 320 156" width="100%" role="img" aria-label={mn ? "3-р алхам: API түлхүүр үүсгэх" : "Step 3: Create API key"}>
        <rect x="1" y="1" width="318" height="154" rx="12" fill={frameBg} stroke={border} />
        <rect x="1" y="1" width="318" height="28" rx="12" fill={barBg} />
        <text x="18" y="19" fill={ink} fontSize="9" fontWeight="600">
          OpenRouter · Settings / API Keys
        </text>
        <rect x="214" y="6" width="90" height="18" rx="5" fill={accent} />
        <text x="259" y="18" textAnchor="middle" fill="#fff" fontSize="8.5" fontWeight="600">
          + Create Key
        </text>
        <rect x="24" y="48" width="272" height="90" rx="10" fill={cardBg} stroke={border} />
        <text x="38" y="68" fill={muted} fontSize="8.5">
          {mn ? "Нэр" : "Name"}
        </text>
        <rect x="38" y="74" width="244" height="22" rx="5" fill="#0e1015" stroke={border} />
        <text x="48" y="88" fill={ink} fontSize="9.5">Urlaach Studio</text>
        <rect x="38" y="106" width="176" height="22" rx="5" fill="#0e1015" stroke={emerald} strokeWidth="1.2" />
        <text x="48" y="120" fill="#6ee7b7" fontSize="9" fontFamily="ui-monospace, monospace">
          sk-or-v1-••••••••9f2a
        </text>
        <rect x="222" y="106" width="60" height="22" rx="5" fill={emerald} />
        <text x="252" y="120" textAnchor="middle" fill="#062217" fontSize="8.5" fontWeight="700">
          {mn ? "Хуулах" : "Copy"}
        </text>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 320 156" width="100%" role="img" aria-label={mn ? "4-р алхам: Урлаач Студид хадгалах" : "Step 4: Save key in Urlaach Studio"}>
      <rect x="1" y="1" width="318" height="154" rx="12" fill={frameBg} stroke={border} />
      <rect x="1" y="1" width="318" height="28" rx="12" fill={barBg} />
      <text x="18" y="19" fill={ink} fontSize="9" fontWeight="700">
        {mn ? "Урлаач Студи · OpenRouter API түлхүүр" : "Urlaach Studio · OpenRouter API key"}
      </text>
      <rect x="24" y="44" width="272" height="58" rx="10" fill={cardBg} stroke={border} />
      <rect x="38" y="58" width="166" height="26" rx="6" fill="#0d0e12" stroke={border} />
      <text x="48" y="75" fill={ink} fontSize="9" fontFamily="ui-monospace, monospace">
        sk-or-v1-••••••••9f2a
      </text>
      <rect x="212" y="58" width="70" height="26" rx="6" fill={accent} />
      <text x="247" y="75" textAnchor="middle" fill="#fff" fontSize="9" fontWeight="600">
        {mn ? "Хадгалах" : "Save key"}
      </text>
      <rect x="24" y="114" width="272" height="26" rx="8" fill="#0d2219" stroke={emerald} strokeWidth="1" />
      <circle cx="40" cy="127" r="4.5" fill={emerald} />
      <text x="52" y="130" fill="#a7f3d0" fontSize="9.5" fontWeight="600">
        {mn ? "OpenRouter холбогдсон — бүтээл хийхэд бэлэн" : "OpenRouter connected — ready to create"}
      </text>
    </svg>
  );
}

export function OpenRouterSetupGuide({ compact = false }: { compact?: boolean }) {
  const locale = useLocale((s) => s.locale);
  const mn = locale === "mn";
  const [activeStep, setActiveStep] = useState<StepId>(1);

  if (compact) {
    const step = STEPS.find((s) => s.id === activeStep) ?? STEPS[0]!;
    return (
      <div
        style={{
          marginTop: 14,
          padding: 12,
          borderRadius: 12,
          background: "rgba(255,255,255,0.03)",
          border: "1px solid rgba(255,255,255,0.1)",
        }}
      >
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
          {STEPS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setActiveStep(s.id)}
              style={{
                padding: "4px 10px",
                borderRadius: 999,
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                border:
                  s.id === activeStep
                    ? "1px solid #e11d48"
                    : "1px solid rgba(255,255,255,0.12)",
                background:
                  s.id === activeStep ? "rgba(225,29,72,0.18)" : "rgba(255,255,255,0.04)",
                color: s.id === activeStep ? "#fff" : "#cbd5e1",
              }}
            >
              {s.id}. {mn ? s.titleMn : s.titleEn}
            </button>
          ))}
        </div>

        <StepIllustration step={step.id} mn={mn} />
        <p style={{ margin: "10px 0 6px", fontSize: 13, lineHeight: 1.5, color: "#e5e7eb" }}>
          {mn ? step.summaryMn : step.summaryEn}
        </p>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: "#9ca3af", lineHeight: 1.55 }}>
          {(mn ? step.tipsMn : step.tipsEn).map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
        {step.href && (
          <a
            href={step.href}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: "inline-block",
              marginTop: 8,
              fontSize: 12,
              fontWeight: 600,
              color: "#fda4af",
              textDecoration: "none",
            }}
          >
            {mn ? step.linkLabelMn : step.linkLabelEn}
          </a>
        )}
      </div>
    );
  }

  return (
    <div className="us-card" style={{ marginTop: 16 }}>
      {/* Plain-language introduction above the visual manual */}
      <div
        style={{
          padding: 16,
          marginBottom: 16,
          borderRadius: 12,
          background: "rgba(225,29,72,0.06)",
          border: "1px solid rgba(225,29,72,0.22)",
        }}
      >
        <strong style={{ display: "block", fontSize: 15, color: "#fff", marginBottom: 8 }}>
          {mn ? "OpenRouter гэж юу вэ, яагаад хэрэгтэй вэ?" : "What is OpenRouter and why use it?"}
        </strong>
        {mn ? (
          <div style={{ fontSize: 13.5, lineHeight: 1.65, color: "#e5e7eb", display: "grid", gap: 8 }}>
            <p style={{ margin: 0 }}>
              OpenRouter бол дэлхийн шилдэг зураг, видео, дуу хоолой, бичвэрийн бүх хиймэл оюун ухааны загварыг
              нэг л газарт цуглуулж холбодог найдвартай гүүр юм. Та тус бүрд нь олон сайт дээр бүртгүүлж,
              өөр өөр данс цэнэглэж төвөг удах хэрэггүй. Нэг л данс, ганцхан түлхүүрээр Урлаач Студийн бүх
              боломжийг чөлөөтэй ашиглана.
            </p>
            <p style={{ margin: 0 }}>
              Хамгийн таатай нь сар бүр заавал тогтмол хураамж төлөхгүй. Та хэдэн зураг, хэдэн секунд бичлэг
              хийсэн бол яг түүндээ л тохирсон дүнгээ данснаасаа төлдөг болохоор зардлаа бүрэн хянах боломжтой.
              Харин таны хийсэн зураг, видео, төслүүд бусдын серверт бус, зөвхөн таны компьютерт хадгалагдана.
            </p>
          </div>
        ) : (
          <div style={{ fontSize: 13.5, lineHeight: 1.65, color: "#e5e7eb", display: "grid", gap: 8 }}>
            <p style={{ margin: 0 }}>
              OpenRouter is a single, reliable bridge that connects you to the world&rsquo;s best image, video,
              voice, and text models in one place. Instead of signing up on dozens of separate websites and
              managing multiple balances, one account and one key unlock everything inside Urlaach Studio.
            </p>
            <p style={{ margin: 0 }}>
              There is no mandatory monthly subscription. You only pay for the exact images, videos, and voice
              clips you create, keeping your budget firmly in your hands. Meanwhile, your finished media and
              projects stay safely on your own computer.
            </p>
          </div>
        )}
      </div>

      <div className="us-shot-head" style={{ marginBottom: 14 }}>
        <div>
          <strong className="us-item-title">
            {mn
              ? "OpenRouter холбох зурган заавар (4 алхам)"
              : "OpenRouter Illustrated Setup Guide (4 Steps)"}
          </strong>
          <p className="us-item-sub">
            {mn
              ? "Бүртгэл үүсгэх, данс цэнэглэх, API түлхүүр авах, Урлаач Студид тохируулах дэлгэрэнгүй гарын авлага."
              : "Step-by-step visual guide to create an account, top up credits, obtain an API key, and connect it in Urlaach Studio."}
          </p>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
          gap: 14,
        }}
      >
        {STEPS.map((step) => (
          <article
            key={step.id}
            style={{
              padding: 14,
              borderRadius: 12,
              background: "rgba(255,255,255,0.025)",
              border: "1px solid rgba(255,255,255,0.1)",
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 999,
                  background: "rgba(225,29,72,0.22)",
                  border: "1px solid #e11d48",
                  color: "#fff",
                  fontSize: 12,
                  fontWeight: 700,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                {step.id}
              </span>
              <strong style={{ fontSize: 14, color: "#f3f4f6" }}>
                {mn ? step.titleMn : step.titleEn}
              </strong>
            </div>

            <StepIllustration step={step.id} mn={mn} />

            <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: "#e5e7eb" }}>
              {mn ? step.summaryMn : step.summaryEn}
            </p>

            <ul
              style={{
                margin: 0,
                paddingLeft: 18,
                fontSize: 12,
                lineHeight: 1.55,
                color: "#9ca3af",
              }}
            >
              {(mn ? step.tipsMn : step.tipsEn).map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>

            {step.href && (
              <a
                href={step.href}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  marginTop: "auto",
                  fontSize: 12,
                  fontWeight: 600,
                  color: "#fda4af",
                  textDecoration: "none",
                }}
              >
                {mn ? step.linkLabelMn : step.linkLabelEn}
              </a>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
