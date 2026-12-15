/** Line icons drawn for this app (no emoji, no icon fonts). */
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
const I = (d: React.ReactNode) => {
  const C = ({ className }: P) => (
    <svg {...base} className={className}>
      {d}
    </svg>
  );
  return C;
};

export const IconHome = I(<><path d="M4 21V10.5C4 8 6 6.4 7.5 6 7.6 4.2 9.6 2.8 12 2.8s4.4 1.4 4.5 3.2C18 6.4 20 8 20 10.5V21" /><path d="M9.5 21v-5a2.5 2.5 0 0 1 5 0v5M3 21h18" /></>);
export const IconCalendar = I(<><rect x="3.5" y="5" width="17" height="15.5" rx="2" /><path d="M3.5 9.5h17M8 3v4M16 3v4" /><path d="M12 12.5c1.2 1 1.2 2.6 0 3.6-1.2-1-1.2-2.6 0-3.6Z" /></>);
export const IconCamera = I(<><path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.6-2.2h5.8L16.5 7h2A1.5 1.5 0 0 1 20 8.5v9A1.5 1.5 0 0 1 18.5 19h-13A1.5 1.5 0 0 1 4 17.5Z" /><circle cx="12" cy="13" r="3.4" /></>);
export const IconGallery = I(<><path d="M4 20V9c0-2.5 3.6-5.5 8-5.5S20 6.5 20 9v11Z" /><path d="m6.5 17 3.5-4 3 3 2-2 2.5 3" /><circle cx="14.5" cy="9.5" r="1.3" /></>);
export const IconMenu = I(<><circle cx="12" cy="13" r="7.5" /><circle cx="12" cy="13" r="4" /><path d="M12 2.5v2.5M8.5 3.5 9.5 5.5M15.5 3.5l-1 2" /></>);
export const IconPin = I(<><path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11Z" /><circle cx="12" cy="10" r="2.3" /></>);
export const IconDownload = I(<path d="M12 4v11m0 0-4-4m4 4 4-4M5 19.5h14" />);
export const IconClock = I(<><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>);
export const IconShirt = I(<path d="M8.5 3.5 4 6l1.8 4.2L8 9.4V20.5h8V9.4l2.2.8L20 6l-4.5-2.5c-.5 1.5-1.9 2.5-3.5 2.5S9 5 8.5 3.5Z" />);
export const IconGift = I(<><rect x="4" y="9" width="16" height="11.5" rx="1.5" /><path d="M3 9h18M12 9v11.5M12 9c-1.5-3.5-5-4.5-5.5-2.5S9 9 12 9Zm0 0c1.5-3.5 5-4.5 5.5-2.5S15 9 12 9Z" /></>);
export const IconUsers = I(<><circle cx="9" cy="8.5" r="3.3" /><path d="M3.5 19.5c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" /><circle cx="17" cy="9.5" r="2.5" /><path d="M16.5 14.6c2.3.2 3.7 1.8 4.1 4.4" /></>);
export const IconCrown = I(<><path d="m4 8 3.5 3.5L12 5l4.5 6.5L20 8l-1.5 10h-13Z" /><path d="M5.5 21h13" /></>);
export const IconSettings = I(<><circle cx="12" cy="12" r="3" /><path d="M12 2.8v2.4M12 18.8v2.4M4.2 7.5l2.1 1.2M17.7 15.3l2.1 1.2M4.2 16.5l2.1-1.2M17.7 8.7l2.1-1.2" /><circle cx="12" cy="12" r="7" /></>);
export const IconShare = I(<><circle cx="18" cy="5.5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="18.5" r="2.5" /><path d="m8.3 10.8 7.4-4.1M8.3 13.2l7.4 4.1" /></>);
export const IconLink = I(<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />);
export const IconPlus = I(<path d="M12 5v14M5 12h14" />);
export const IconTrash = I(<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5" />);
export const IconCheck = I(<path d="m5 12.5 4.5 4.5L19 7.5" />);
export const IconChevronRight = I(<path d="m9.5 5.5 6.5 6.5-6.5 6.5" />);
export const IconChevronLeft = I(<path d="M14.5 5.5 8 12l6.5 6.5" />);
export const IconChevronDown = I(<path d="m5.5 9.5 6.5 6.5 6.5-6.5" />);
export const IconEdit = I(<><path d="M4 20h4L19 9l-4-4L4 16Z" /><path d="m13.5 6.5 4 4" /></>);
export const IconUpload = I(<path d="M12 16V5m0 0L8 9m4-4 4 4M5 19.5h14" />);
export const IconImage = I(<><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><circle cx="9" cy="9.5" r="1.6" /><path d="m4 17 5-5 4 4 2.5-2.5L20 18" /></>);
export const IconSparkle = I(<path d="M12 3.5c.6 4 1.9 5.9 5.5 6.5-3.6.6-4.9 2.5-5.5 6.5-.6-4-1.9-5.9-5.5-6.5 3.6-.6 4.9-2.5 5.5-6.5ZM18.5 15.5c.3 1.8.9 2.6 2.5 3-1.6.3-2.2 1.1-2.5 3-.3-1.9-.9-2.7-2.5-3 1.6-.4 2.2-1.2 2.5-3Z" />);
export const IconLock = I(<><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5v2.5" /></>);
export const IconRupee = I(<path d="M7 4.5h10M7 8.5h10M10 4.5c3.5 0 5 1.5 5 4s-2 4-5 4H7.5l7 7" />);
export const IconEyeOff = I(<><path d="M3.5 3.5l17 17M10.5 6.2c.5-.1 1-.2 1.5-.2 5.5 0 8.5 6 8.5 6a14 14 0 0 1-2.6 3.3M6.6 7.6A13.6 13.6 0 0 0 3.5 12s3 6 8.5 6c1.6 0 3-.5 4.2-1.2" /><path d="M9.9 10a3 3 0 0 0 4.1 4.1" /></>);
export const IconEye = I(<><path d="M3.5 12s3-6 8.5-6 8.5 6 8.5 6-3 6-8.5 6-8.5-6-8.5-6Z" /><circle cx="12" cy="12" r="2.8" /></>);
export const IconFlag = I(<path d="M5.5 21V4M5.5 4.5c4-2 6.5 2 11 0v8c-4.5 2-7-2-11 0" />);
export const IconCopy = I(<><rect x="8.5" y="8.5" width="11" height="11" rx="2" /><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5" /></>);
export const IconQr = I(<><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><path d="M14 14h2.5v2.5H14zM17.5 17.5H20V20h-2.5zM14 18.5V20M20 14v1.5" /></>);
export const IconCard = I(<><path d="M5 3.5h14v17H5z" /><path d="M8 7.5h8M8 11h8M9.5 14.5h5" /><path d="M12 17.2c.7.6.7 1.6 0 2.2-.7-.6-.7-1.6 0-2.2Z" /></>);
export const IconMap = I(<><path d="m3.5 6 5.5-2 6 2 5.5-2v14l-5.5 2-6-2-5.5 2Z" /><path d="M9 4v14M15 6v14" /></>);
export const IconLogout = I(<path d="M14.5 4.5h4a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5h-4M10 16l-4-4 4-4M6 12h10" />);
export const IconHeart = I(<path d="M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.6 4.2 4.2 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z" />);
export const IconTravel = I(<path d="M3.5 13.5 20 6.5c.8-.3 1.5.6 1 1.3l-3.2 4.3-9 .9-2.3 2.8-1.9-.2 1-2.6-2.1-.3ZM9 17.5l3-1.2 2 4" />);
export const IconCar = I(<><path d="M4 16.5V12l2-5h12l2 5v4.5Z" /><path d="M4 12h16" /><circle cx="7.5" cy="16.5" r="1.8" /><circle cx="16.5" cy="16.5" r="1.8" /></>);
export const IconRing = I(<><circle cx="12" cy="15" r="5.5" /><path d="m9.5 5.5 2.5-2.5 2.5 2.5-2.5 3Z" /></>);
export const IconStudy = I(<><path d="m2.5 9 9.5-4.5L21.5 9 12 13.5Z" /><path d="M6.5 11v5c1.5 1.5 3.5 2.2 5.5 2.2s4-.7 5.5-2.2v-5M21.5 9v5" /></>);
export const IconPet = I(<><circle cx="6.5" cy="10" r="1.8" /><circle cx="10" cy="6.5" r="1.8" /><circle cx="14" cy="6.5" r="1.8" /><circle cx="17.5" cy="10" r="1.8" /><path d="M12 11c-3 0-5.5 4-5.5 6 0 1.6 1.4 2.5 3 2 1-.3 1.6-.5 2.5-.5s1.5.2 2.5.5c1.6.5 3-.4 3-2 0-2-2.5-6-5.5-6Z" /></>);
export const IconWhatsApp = I(<><path d="M4.5 19.5 5.6 16A8 8 0 1 1 8.4 18.6Z" /><path d="M9.2 8.6c-.3.9 0 2.4 1.5 3.9s3 1.8 3.9 1.5l.8-1.2-1.6-.9-.7.6c-.7-.2-1.6-1.1-1.8-1.8l.6-.7-.9-1.6Z" /></>);
export const IconX = I(<path d="M6 6l12 12M18 6 6 18" />);
export const IconChat = I(<><path d="M4.5 18.5V7A2.5 2.5 0 0 1 7 4.5h10A2.5 2.5 0 0 1 19.5 7v7a2.5 2.5 0 0 1-2.5 2.5H8.5Z" /><path d="M8.5 9h7M8.5 12.5h4.5" /></>);
export const IconSend = I(<path d="M4.5 12 19.5 5l-4 14.5-3.6-5.9ZM11.9 13.6 19.5 5" />);
export const IconMegaphone = I(<><path d="M4 10v4h3l7 4V6L7 10Z" /><path d="M17.5 9.5a3.5 3.5 0 0 1 0 5M7.5 14.5 9 19.5" /></>);
export const IconLetter = I(<><rect x="3.5" y="5.5" width="17" height="13" rx="2" /><path d="m4 7 8 6 8-6" /><path d="M12 17.2c-.9-.6-2.2-1.5-2.2-2.6a1.1 1.1 0 0 1 2.2-.3 1.1 1.1 0 0 1 2.2.3c0 1.1-1.3 2-2.2 2.6Z" /></>);
export const IconHash = I(<path d="M9.5 4 8 20M16 4l-1.5 16M4.5 9h15M4 15h15" />);
export const IconInfo = I(<><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5.5M12 7.8v.2" /></>);
export const IconMove = I(<path d="M4 12h16M15 7l5 5-5 5M9 7 4 12l5 5" />);
export const IconRefresh = I(<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4" />);
export const IconPhone = I(<><rect x="7" y="2.5" width="10" height="19" rx="2.2" /><path d="M10.5 18.5h3" /></>);
export const IconMail = I(<><rect x="3.5" y="5.5" width="17" height="13" rx="2" /><path d="m4 7 8 6 8-6" /></>);
export const IconList = I(<path d="M8.5 6.5h11M8.5 12h11M8.5 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01" />);
export const IconActivity = I(<path d="M3.5 12h4l2.5-6 4 12 2.5-6h4" />);
export const IconPalette = I(<><path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.6-1 1.1-1.9-.6-1 .1-2.1 1.2-2.1H17a3.5 3.5 0 0 0 3.5-3.5c0-5-3.8-9.5-8.5-9.5Z" /><circle cx="8" cy="11" r="1" /><circle cx="11" cy="7.5" r="1" /><circle cx="15.5" cy="8.5" r="1" /></>);
export const IconToggle = I(<><rect x="3" y="7" width="18" height="10" rx="5" /><circle cx="16" cy="12" r="3" /></>);

export const GOAL_ICONS = { gift: IconGift, travel: IconTravel, home: IconHome, car: IconCar, ring: IconRing, heart: IconHeart, study: IconStudy, pet: IconPet, other: IconSparkle } as const;

/** A bed, for guest rooms. */
export const IconBed = I(<><path d="M3.5 19V6M3.5 15h17v4M20.5 15v-3.2A2.3 2.3 0 0 0 18.2 9.5H11V15" /><circle cx="7.3" cy="11.6" r="1.8" /></>);
