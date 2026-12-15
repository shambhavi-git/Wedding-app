"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useBundle } from "@/lib/client/wedding";
import { can, isAdmin } from "@/lib/client/types";
import { packById } from "@/lib/packs";
import { FullScreenLoader, OfflineBanner } from "@/components/ui/kit";
import { TestPanel } from "@/components/app/TestPanel";
import { IconCalendar, IconCrown, IconEye, IconGallery, IconHome, IconList, IconUsers } from "@/components/motifs/Icons";

/** The admin cockpit chrome. Guests who open /admin are sent to the guest app. */
export default function AdminLayout({ children }: { children: ReactNode }) {
  const b = useBundle();
  const path = usePathname();
  const router = useRouter();
  const base = `/w/${b.wedding.id}/admin`;
  const admin = isAdmin(b.me);

  useEffect(() => {
    if (!admin) router.replace(`/w/${b.wedding.id}`);
  }, [admin, router, b.wedding.id]);
  useEffect(() => {
    window.scrollTo(0, 0);
    document.querySelector(".app-scroll")?.scrollTo(0, 0);
  }, [path]);
  if (!admin) return <FullScreenLoader />;

  const pack = packById(b.wedding.pack_id);
  const tabs = [
    { href: base, label: "Home", icon: IconHome },
    { href: `${base}/plan`, label: "Plan", icon: IconCalendar },
    { href: `${base}/guests`, label: "Guests", icon: IconUsers },
    { href: `${base}/photos`, label: "Photos", icon: IconGallery },
    { href: `${base}/more`, label: "More", icon: IconList },
  ];

  return (
    <div className="relative min-h-dvh pb-[100px] sm:min-h-full">
      <header className="jaali safe-top sticky top-0 z-20 px-4 pb-3 shadow-lg">
        <div className="flex items-center gap-3 pt-1">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 font-royal text-[10px] tracking-[0.3em] text-gold-light/90">
              <IconCrown className="h-3.5 w-3.5" /> {b.me.role === "owner" ? "OWNER" : "CO-OWNER"} · {b.wedding.status === "draft" ? "NOT YET LIVE" : pack ? pack.name.toUpperCase() : ""}
            </p>
            <p className="truncate font-display text-[22px] font-semibold text-primary-ink">{b.wedding.couple_one} &amp; {b.wedding.couple_two}</p>
          </div>
          <Link href={`/w/${b.wedding.id}`} className="btn btn-sm btn-ghost-light !min-h-[38px] !px-3">
            <IconEye className="h-4 w-4" /> See as guest
          </Link>
        </div>
      </header>
      <OfflineBanner show={b.offline} />
      {b.wedding.status === "draft" && path !== base && !path.startsWith(`${base}/billing`) && (
        <div className="mx-4 mt-3 flex items-center gap-3 rounded-2xl bg-gold-pale/70 px-4 py-3 text-sm text-ink ring-1 ring-line-soft" role="status">
          <span className="min-w-0 flex-1">Browse only - choose a pack to start setting up and using the app.</span>
          {can(b.me, "billing") && <Link href={`${base}/billing`} className="btn btn-sm btn-primary whitespace-nowrap">Unlock</Link>}
        </div>
      )}
      {children}
      <TestPanel />
      <nav className="tabbar" aria-label="Cockpit">
        <ul className="mx-auto flex max-w-md justify-around">
          {tabs.map((t) => {
            const active = t.href === base ? path === base : path.startsWith(t.href);
            return (
              <li key={t.href}>
                <Link href={t.href} prefetch={true} aria-current={active ? "page" : undefined} className={`flex min-w-[58px] flex-col items-center gap-0.5 rounded-2xl px-2 py-1.5 ${active ? "text-primary" : "text-ink-soft"}`}>
                  <t.icon className="h-6 w-6" />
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
