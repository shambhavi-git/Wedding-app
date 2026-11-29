/** Custom line icons in the app's ornamental style. No emoji, no icon fonts. */
type P = { className?: string };
const base = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.5,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

export const IconHome = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M4 21V10.5C4 8 6 6.4 7.5 6 7.6 4.2 9.6 2.8 12 2.8s4.4 1.4 4.5 3.2C18 6.4 20 8 20 10.5V21" />
    <path d="M9.5 21v-5a2.5 2.5 0 0 1 5 0v5M3 21h18" />
  </svg>
);

export const IconCalendar = ({ className }: P) => (
  <svg {...base} className={className}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
    <path d="M3.5 9.5h17M8 3v4M16 3v4" />
    <path d="M12 12.5c1.2 1 1.2 2.6 0 3.6-1.2-1-1.2-2.6 0-3.6Z" />
  </svg>
);

export const IconCamera = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.6-2.2h5.8L16.5 7h2A1.5 1.5 0 0 1 20 8.5v9A1.5 1.5 0 0 1 18.5 19h-13A1.5 1.5 0 0 1 4 17.5Z" />
    <circle cx="12" cy="13" r="3.4" />
  </svg>
);

export const IconGallery = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M4 20V9c0-2.5 3.6-5.5 8-5.5S20 6.5 20 9v11Z" />
    <path d="m6.5 17 3.5-4 3 3 2-2 2.5 3" />
    <circle cx="14.5" cy="9.5" r="1.3" />
  </svg>
);

export const IconMenu = ({ className }: P) => (
  <svg {...base} className={className}>
    <circle cx="12" cy="13" r="7.5" />
    <circle cx="12" cy="13" r="4" />
    <path d="M12 2.5v2.5M8.5 3.5 9.5 5.5M15.5 3.5l-1 2" />
  </svg>
);

export const IconPin = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11Z" />
    <circle cx="12" cy="10" r="2.3" />
  </svg>
);

export const IconDownload = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M12 4v11m0 0-4-4m4 4 4-4M5 19.5h14" />
  </svg>
);
