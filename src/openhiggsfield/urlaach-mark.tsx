import { useId } from "react";

/**
 * Urlaach Studio — Arched Risograph Doorway brand mark.
 * Single source of truth for in-app branding; mirrors src/app/icon.svg and
 * scripts/build-brand-assets.mjs (60% #0e0e10 · 30% #c82333 · 10% #7b52ab).
 */
export function UrlaachMark({
  size = 24,
  plate = true,
  className,
}: {
  size?: number;
  plate?: boolean;
  className?: string;
}) {
  const clipId = useId();
  const ribbonPath =
    "M32.4 33.4 C24.5 34.4 20.6 39.2 23.8 44.2 C26.4 48.2 33.4 49.4 36.2 56.6 L45.2 56.6 C42.4 48.4 33.6 46.2 29.2 42.6 C25.6 39.6 27.6 36.0 32.4 34.6 Z";

  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clipId}>
          <rect x="18" y="46.2" width="28" height="3.8" />
        </clipPath>
      </defs>
      {plate && (
        <>
          <rect width="64" height="64" rx="14" fill="#0e0e10" />
          <rect
            x="0.75"
            y="0.75"
            width="62.5"
            height="62.5"
            rx="13.25"
            fill="none"
            stroke="rgba(242,238,233,0.16)"
            strokeWidth="1.5"
          />
        </>
      )}
      <path
        fillRule="evenodd"
        fill="#c82333"
        d="M18 50 V22 A14 14 0 0 1 46 22 V50 Z M21.8 46.2 H42.2 V22 A10.2 10.2 0 0 0 21.8 22 Z"
      />
      <polygon points="41.4,17.8 32.4,21.6 32.4,42.6 41.4,45.8" fill="#c82333" />
      <path d={ribbonPath} fill="#7b52ab" />
      <path d={ribbonPath} fill="#5b1b48" clipPath={`url(#${clipId})`} />
    </svg>
  );
}
