"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client/api";
import { APP_NAME } from "@/lib/brand";
import { SignInForm } from "@/components/shared/SignInForm";
import { HeaderLookSwitch } from "@/components/site/LookChooser";
import { MarigoldToran, LotusDivider } from "@/components/motifs/Ornaments";
import { FloralSwag } from "@/components/motifs/Blossom";

type Me = { weddings: { id: string; role: string }[] };

/** Returning hosts and co-owners sign in with an email code. */
export default function SignIn() {
  const router = useRouter();
  async function next() {
    const me = await api<Me>("/api/me");
    const admin = me.weddings.filter((w) => w.role === "owner" || w.role === "co_host");
    const back = new URLSearchParams(window.location.search).get("next");
    if (back && back.startsWith("/")) router.push(back);
    else if (admin.length === 1) router.push(`/w/${admin[0].id}/admin`);
    else if (me.weddings.length) router.push("/weddings");
    else router.push("/start");
  }
  return (
    <main className="jaali relative min-h-dvh overflow-hidden px-4 pb-16 sm:px-8">
      <MarigoldToran className="royal-only pointer-events-none absolute inset-x-0 top-0 aspect-[13/2] w-full opacity-80 sm:hidden" />
      <FloralSwag className="blossom-only pointer-events-none absolute inset-x-0 -top-2 h-[72px] w-full" />
      <div className="relative mx-auto flex max-w-md items-center justify-between gap-3 pt-14">
        <Link href="/" className="whitespace-nowrap font-royal text-[13px] tracking-[0.36em] text-gold-light sm:text-sm sm:tracking-[0.42em]">{APP_NAME.toUpperCase()}</Link>
        <HeaderLookSwitch />
      </div>
      <div className="paper scale-in relative mx-auto mt-6 max-w-md rounded-[28px] px-5 py-7 text-ink shadow-2xl ring-1 ring-gold-light/40 sm:mt-8 sm:rounded-[32px] sm:p-9">
        <div className="mb-6 text-center">
          <p className="kicker">Welcome back</p>
          <h1 className="title mt-1 text-[36px]">Sign in</h1>
          <LotusDivider className="mx-auto mt-2 h-5 w-36 text-gold" />
          <p className="mx-auto mt-3 max-w-xs text-[15px] text-ink-soft">For couples, families and planners. Guests don&apos;t need to sign in - they just open the wedding link.</p>
        </div>
        <SignInForm collectProfile={false} onDone={() => void next()} />
        <p className="mt-6 text-center text-sm text-ink-soft">New here? <Link href="/start" className="text-primary underline">Begin your wedding</Link></p>
      </div>
    </main>
  );
}
