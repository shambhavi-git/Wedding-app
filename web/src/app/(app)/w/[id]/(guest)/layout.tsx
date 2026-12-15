"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useBundle, getSalutation } from "@/lib/client/wedding";
import { sectionLive, isAdmin } from "@/lib/client/types";
import { useT } from "@/lib/client/i18n";
import { WelcomeSplash } from "@/components/app/Doors";
import { CameraSheet } from "@/components/app/CameraSheet";
import { UploadStatus } from "@/components/app/UploadStatus";
import { OfflineBanner } from "@/components/ui/kit";
import { TestPanel } from "@/components/app/TestPanel";
import { IconCalendar, IconCamera, IconGallery, IconGift, IconHome, IconUsers } from "@/components/motifs/Icons";

/** Guest app chrome: welcome, tab bar, camera, upload status. */
export default function GuestLayout({ children }: { children: ReactNode }) {
  const b = useBundle();
  const path = usePathname();
  const base = `/w/${b.wedding.id}`;
  const [welcome, setWelcome] = useState(false);
  const [camera, setCamera] = useState(false);
  const { t } = useT();

  useEffect(() => {
    try {
      const k = `jh:welcomed:${b.wedding.id}`;
      if (!sessionStorage.getItem(k)) {
        sessionStorage.setItem(k, "1");
        setWelcome(true);
      }
    } catch {}
  }, [b.wedding.id]);
  const done = useCallback(() => setWelcome(false), []);

  useEffect(() => {
    window.scrollTo(0, 0);
    document.querySelector(".app-scroll")?.scrollTo(0, 0);
  }, [path]);

  const sal = getSalutation(b.wedding.id);
  const first = b.me.display_name.split(" ")[0];
  const couple = `${b.wedding.couple_one ?? ""} & ${b.wedding.couple_two ?? ""}`;
  const tabs = [
    { href: base, label: t("Home"), icon: IconHome, show: true },
    { href: `${base}/itinerary`, label: t("Plan"), icon: IconCalendar, show: true },
    { href: "#camera", label: t("Camera"), icon: IconCamera, show: sectionLive(b, "gallery") },
    { href: `${base}/gallery`, label: t("Gallery"), icon: IconGallery, show: sectionLive(b, "gallery") },
    sectionLive(b, "shagun") && b.shagun
      ? { href: `${base}/shagun`, label: t("Shagun"), icon: IconGift, show: true }
      : { href: `${base}/me`, label: t("You"), icon: IconUsers, show: true },
  ].filter((t) => t.show);
  const activeHref = tabs.find((t) => t.href !== "#camera" && (t.href === base ? path === base : path.startsWith(t.href)))?.href ?? null;

  // The gold bar under the active tab glides from tab to tab.
  const bar = useRef<HTMLUListElement>(null);
  const [ind, setInd] = useState<{ x: number; on: boolean; moved: boolean } | null>(null);
  useLayoutEffect(() => {
    const place = () => {
      const li = activeHref ? bar.current?.querySelector<HTMLElement>(`[data-tab="${CSS.escape(activeHref)}"]`) : null;
      setInd((cur) => (li ? { x: li.offsetLeft + li.offsetWidth / 2, on: true, moved: Boolean(cur) } : cur ? { ...cur, on: false } : null));
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [activeHref, tabs.length]);

  return (
    <div className="relative min-h-dvh pb-[110px] sm:min-h-full">
      {welcome && <WelcomeSplash name={[sal, first].filter(Boolean).join(" ")} couple={couple} onDone={done} />}
      <div className="pt-[max(env(safe-area-inset-top),0px)]">
        <OfflineBanner show={b.offline} />
      </div>
      {isAdmin(b.me) && !path.includes("/admin") && (
        <Link href={`${base}/admin`} className="fixed right-3 top-[max(env(safe-area-inset-top),12px)] z-30 rounded-full bg-primary px-3.5 py-2 text-xs text-gold-light shadow-lg ring-1 ring-gold-light/50">
          {t("Back to cockpit")}
        </Link>
      )}
      {children}
      <p className="pb-4 pt-8 text-center font-royal text-[10px] tracking-[0.3em] text-ink-faint">MADE WITH JHAROKHA</p>
      <UploadStatus />
      {isAdmin(b.me) && <TestPanel />}
      <CameraSheet open={camera} onClose={() => setCamera(false)} />
      <nav className="tabbar" aria-label="Main">
        <ul ref={bar} className="relative mx-auto flex max-w-md items-end justify-around">
          {ind && (
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute bottom-1.5 left-0 h-[3px] w-5 rounded-full bg-gold ${ind.moved ? "tab-ind" : ""}`}
              style={{ translate: `${ind.x - 10}px 0`, opacity: ind.on ? 1 : 0 }}
            />
          )}
          {tabs.map((t) => {
            if (t.href === "#camera")
              return (
                <li key="camera" className="-mt-7">
                  <button onClick={() => setCamera(true)} aria-label={t.label} className="tap pulse-ring grid h-16 w-16 place-items-center rounded-full bg-gradient-to-b from-gold-light to-gold text-bg-deeper shadow-xl ring-4 ring-surface">
                    <IconCamera className="h-7 w-7" />
                  </button>
                </li>
              );
            const active = t.href === activeHref;
            return (
              <li key={t.href} data-tab={t.href}>
                <Link href={t.href} prefetch={true} aria-current={active ? "page" : undefined} className={`tap flex min-w-[58px] flex-col items-center gap-0.5 rounded-2xl px-2 py-1.5 ${active ? "text-primary" : "text-ink-soft"}`}>
                  <t.icon className={`h-6 w-6 ${active ? "tab-pop text-primary" : ""}`} />
                  <span className={`text-[11px] ${active ? "font-semibold" : ""}`}>{t.label}</span>
                  <span className="h-1 w-1" />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
