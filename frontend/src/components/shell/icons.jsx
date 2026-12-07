/**
 * Shared icon set for the workspace shell and map controls.
 *
 * One consistent style: 24×24 viewBox, stroke-based, `currentColor`, no
 * fill (except tiny dots). Icons are decorative (`aria-hidden`); every
 * control carries its accessible name as visible or visually-hidden
 * text, never from the icon.
 */

const PATHS = {
  analytics: (
    <>
      <path d="M4 19V5M4 19h16" />
      <path d="m7 15 3-4 3 2 5-7" />
      <circle cx="18" cy="6" r="1" />
    </>
  ),
  map: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.7 2.6 4 5.6 4 9s-1.3 6.4-4 9c-2.7-2.6-4-5.6-4-9s1.3-6.4 4-9Z" />
    </>
  ),
  overview: (
    <>
      <rect x="4" y="4" width="7" height="7" rx="1.5" />
      <rect x="13" y="4" width="7" height="7" rx="1.5" />
      <rect x="4" y="13" width="7" height="7" rx="1.5" />
      <rect x="13" y="13" width="7" height="7" rx="1.5" />
    </>
  ),
  events: (
    <>
      <path d="M8 6h12M8 12h12M8 18h12" />
      <circle cx="4.5" cy="6" r="1" fill="currentColor" stroke="none" />
      <circle cx="4.5" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="4.5" cy="18" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  alerts: (
    <>
      <path d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 3h-15L6 16Z" />
      <path d="M10 21a2.2 2.2 0 0 0 4 0" />
    </>
  ),
  countries: (
    <>
      <path d="M5 21V4" />
      <path d="M5 5c4-2 7 2 14 0v9c-7 2-10-2-14 0" />
    </>
  ),
  entities: (
    <>
      <circle cx="6" cy="6" r="2.5" />
      <circle cx="18" cy="8" r="2.5" />
      <circle cx="10" cy="18" r="2.5" />
      <path d="M8.2 7.2 15.6 8M7.4 8.2l1.6 7.2M16.6 10.2l-4.4 5.6" />
    </>
  ),
  evaluation: (
    <>
      <path d="M9 5H6.5A1.5 1.5 0 0 0 5 6.5v12A1.5 1.5 0 0 0 6.5 20H9" />
      <rect x="9" y="3" width="6" height="4" rx="1.4" />
      <path d="m13.5 12.5 2 2 3.5-4" />
      <path d="M13 18h4.5" />
    </>
  ),
  historical: (
    <>
      <path d="M4.5 9a8 8 0 1 1-.5 5" />
      <path d="M4 4v5h5" />
      <path d="M12 8v4l3 2" />
    </>
  ),
  assistant: (
    <>
      <path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4L12 3Z" />
      <path d="M19 15.5l.8 2.2 2.2.8-2.2.8L19 21.5l-.8-2.2-2.2-.8 2.2-.8L19 15.5Z" />
    </>
  ),
  reports: (
    <>
      <path d="M6 3h8l4 4v14H6V3Z" />
      <path d="M14 3v4h4M9 12h6M9 16h6" />
    </>
  ),
  providers: (
    <>
      <rect x="3" y="4" width="18" height="7" rx="2" />
      <rect x="3" y="13" width="18" height="7" rx="2" />
      <circle cx="7" cy="7.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="7" cy="16.5" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  system: (
    <>
      <path d="M3 12h4l2.5-6 4 12L16 12h5" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.8-3.8" />
    </>
  ),
  collect: (
    <>
      <path d="M20 12a8 8 0 1 1-2.3-5.6" />
      <path d="M20 3v4h-4" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  reset: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
    </>
  ),
  fullscreen: (
    <>
      <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
    </>
  ),
  layers: (
    <>
      <path d="m12 3 9 5-9 5-9-5 9-5Z" />
      <path d="m3 13 9 5 9-5" />
    </>
  ),
  sliders: (
    <>
      <path d="M5 7h9M18 7h1M5 17h3M12 17h7" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
      <path d="M5 12h14" opacity="0" />
    </>
  ),
  crosshair: (
    <>
      <circle cx="12" cy="12" r="6.5" />
      <path d="M12 2.5V6M12 18v3.5M2.5 12H6M18 12h3.5" />
    </>
  ),
  heat: (
    <>
      <circle cx="7" cy="7" r="1.6" fill="currentColor" stroke="none" opacity="0.55" />
      <circle cx="12" cy="7" r="1.6" fill="currentColor" stroke="none" opacity="0.8" />
      <circle cx="17" cy="7" r="1.6" fill="currentColor" stroke="none" opacity="0.55" />
      <circle cx="7" cy="12" r="1.6" fill="currentColor" stroke="none" opacity="0.8" />
      <circle cx="12" cy="12" r="1.9" fill="currentColor" stroke="none" />
      <circle cx="17" cy="12" r="1.6" fill="currentColor" stroke="none" opacity="0.8" />
      <circle cx="7" cy="17" r="1.6" fill="currentColor" stroke="none" opacity="0.55" />
      <circle cx="12" cy="17" r="1.6" fill="currentColor" stroke="none" opacity="0.8" />
      <circle cx="17" cy="17" r="1.6" fill="currentColor" stroke="none" opacity="0.55" />
    </>
  ),
  cluster: (
    <>
      <circle cx="8" cy="8" r="3" />
      <circle cx="16.5" cy="9" r="2.4" />
      <circle cx="11" cy="16.5" r="2.7" />
      <circle cx="18" cy="17" r="1.8" />
    </>
  ),
  legend: (
    <>
      <path d="M9 6h11M9 12h11M9 18h11" />
      <circle cx="5" cy="6" r="1.6" fill="#f43f5e" stroke="none" />
      <circle cx="5" cy="12" r="1.6" fill="#f59e0b" stroke="none" />
      <circle cx="5" cy="18" r="1.6" fill="#38bdf8" stroke="none" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s-6.5-5.4-6.5-10.2A6.5 6.5 0 0 1 12 4.3a6.5 6.5 0 0 1 6.5 6.5C18.5 15.6 12 21 12 21Z" />
      <circle cx="12" cy="10.6" r="2.3" />
    </>
  ),
  gauge: (
    <>
      <path d="M4 14.5a8 8 0 1 1 16 0" />
      <path d="M12 14.5 15.5 9" />
      <path d="M3.5 18.5h17" />
    </>
  ),
  flag: <path d="M5 21V4c4-2 7 2 14 0v9c-7 2-10-2-14 0" />,
  trending: (
    <>
      <path d="m4 17 5.5-5.5 3.5 3.5L19.5 8.5" />
      <path d="M14.5 8.5h5v5" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3.5 5 6v5c0 4.6 3 7.7 7 9.5 4-1.8 7-4.9 7-9.5V6l-7-2.5Z" />
      <path d="m9.3 11.8 2 2 3.6-3.8" />
    </>
  ),
  newspaper: (
    <>
      <path d="M4 6h13v13H6.5A2.5 2.5 0 0 1 4 16.5V6Z" />
      <path d="M17 9h2.5a1 1 0 0 1 1 1v6.5a2.5 2.5 0 0 1-2.5 2.5H17" />
      <path d="M7 9.5h7M7 13h7M7 16.5h4" />
    </>
  ),
  external: (
    <>
      <path d="M14 4h6v6" />
      <path d="M20 4 11 13" />
      <path d="M19 13.5V19a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 4 19V7a1.5 1.5 0 0 1 1.5-1.5H11" />
    </>
  ),
  calendar: (
    <>
      <rect x="4" y="5.5" width="16" height="15" rx="2" />
      <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
    </>
  ),
  eye: (
    <>
      <path d="M3 12s3.2-6 9-6 9 6 9 6-3.2 6-9 6-9-6-9-6Z" />
      <circle cx="12" cy="12" r="2.8" />
    </>
  ),
  image: (
    <>
      <rect x="3.5" y="5" width="17" height="14" rx="2" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="m5 17.5 4.5-4 3.5 3 2.5-2.2 3.5 3.2" />
    </>
  ),
  chevronRight: <path d="m9 5 7 7-7 7" />,
  chevronLeft: <path d="m15 5-7 7 7 7" />,
  panelRight: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M15 4v16" />
    </>
  ),
  play: <path d="M7 4.5v15l13-7.5-13-7.5Z" fill="currentColor" stroke="none" />,
  pause: (
    <>
      <path d="M7 4h3.5v16H7zM13.5 4H17v16h-3.5z" fill="currentColor" stroke="none" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6L6 18" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
};

export function Icon({ name, size = 20 }) {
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
      focusable="false"
    >
      {PATHS[name] || PATHS.overview}
    </svg>
  );
}

/** Section id → icon name for the navigation rail. */
export const SECTION_ICONS = {
  map: "map",
  overview: "overview",
  analytics: "analytics",
  events: "events",
  alerts: "alerts",
  situations: "cluster",
  countries: "countries",
  entities: "entities",
  historical: "historical",
  evaluation: "evaluation",
  assistant: "assistant",
  reports: "reports",
  providers: "providers",
  system: "system",
};
