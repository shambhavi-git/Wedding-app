"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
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
        <ul className="mx-auto flex max-w-md items-end justify-around">
          {tabs.map((t) => {
            if (t.href === "#camera")
              return (
                <li key="camera" className="-mt-7">
                  <button onClick={() => setCamera(true)} aria-label={t.label} className="pulse-ring grid h-16 w-16 place-items-center rounded-full bg-gradient-to-b from-gold-light to-gold text-bg-deeper shadow-xl ring-4 ring-surface">
                    <IconCamera className="h-7 w-7" />
                  </button>
                </li>
              );
            const active = t.href === base ? path === base : path.startsWith(t.href);
            return (
              <li key={t.href}>
                <Link href={t.href} prefetch={true} aria-current={active ? "page" : undefined} className={`flex min-w-[58px] flex-col items-center gap-0.5 rounded-2xl px-2 py-1.5 transition-colors ${active ? "text-primary" : "text-ink-soft"}`}>
                  <t.icon className={`h-6 w-6 ${active ? "text-primary" : ""}`} />
                  <span className={`text-[11px] ${active ? "font-semibold" : ""}`}>{t.label}</span>
                  <span className={`h-1 w-1 rounded-full ${active ? "bg-gold" : "bg-transparent"}`} />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
