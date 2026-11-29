"use client";

import Link from "next/link";
import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useWedding } from "@/lib/client/wedding";
import { friendly } from "@/lib/client/api";
import { FullScreenLoader, Empty } from "@/components/ui/kit";
import { IconLock } from "@/components/motifs/Icons";

/** Shows the wedding once it's loaded (from the phone cache or the server). */
export function WeddingGate({ children }: { children: ReactNode }) {
  const { bundle, error, loading } = useWedding();
  const router = useRouter();
  const signedOut = !bundle && !loading && error?.status === 401;
  // Not signed in on this device (e.g. opened from the laptop's QR): sign in, then come straight back.
  useEffect(() => {
    if (signedOut) router.replace(`/signin?next=${encodeURIComponent(window.location.pathname)}`);
  }, [signedOut, router]);
  if (bundle) return <>{children}</>;
  if (signedOut) return <FullScreenLoader label="Taking you to sign in…" />;
  if (loading) return <FullScreenLoader label="Opening the wedding…" />;
  return (
    <main className="paper flex min-h-dvh items-center justify-center px-5 sm:min-h-full">
      <Empty
        icon={<IconLock className="h-8 w-8" />}
        title={error?.code === "not_member" || error?.status === 404 ? "This wedding is private" : "We couldn't open this wedding"}
        body={
          error?.code === "not_member" || error?.status === 404
            ? "Open the invitation link the family shared with you to join. If you were removed by mistake, please speak to the family."
            : error?.status === 401
              ? "Please open the wedding link again, or sign in if you're one of the hosts."
              : friendly(error)
        }
        action={
          <div className="flex flex-col gap-2">
            <Link href="/signin" className="btn btn-ghost">I&apos;m a host - sign in</Link>
          </div>
        }
      />
    </main>
  );
}
