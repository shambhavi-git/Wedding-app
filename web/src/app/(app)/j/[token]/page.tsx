"use client";

import Link from "next/link";
import { useT } from "@/lib/client/i18n";
import { useApplyLook } from "@/lib/client/look";
import { FloralCorner, FloralSwag } from "@/components/motifs/Blossom";
import { LangToggle } from "@/components/app/LangToggle";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, api, friendly } from "@/lib/client/api";
import { setSalutation } from "@/lib/client/wedding";
import { weddingDates } from "@/lib/client/format";
import { PalaceDoors } from "@/components/app/Doors";
import { Namaste } from "@/components/motifs/Namaste";
import { InstallGuide } from "@/components/app/InstallGuide";
import { SignInForm } from "@/components/shared/SignInForm";
import { Empty, FullScreenLoader, Monogram } from "@/components/ui/kit";
import { LotusDivider } from "@/components/motifs/Ornaments";
import { IconCrown, IconLock } from "@/components/motifs/Icons";
import { fitScript, greetingName } from "@/lib/client/names";

type Preview = {
  wedding_id: string;
  couple_one: string | null;
  couple_two: string | null;
  title: string;
  city: string | null;
  starts_on: string | null;
  ends_on: string | null;
  link_role: "guest" | "co_host";
  function_name: string | null;
  is_open: boolean;
  status: string;
  theme: string | null;
};
type JoinInfo = { preview: Preview; member: { display_name: string; role: string } | null; signedInAsHost: boolean };

const SALUTATIONS = ["", "Mr", "Ms", "Mrs", "Dr"];

/** A guest opens the wedding link: invitation, name, palace doors, welcome. */
export default function JoinPage() {
  const { t } = useT();
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const [info, setInfo] = useState<JoinInfo | null>(null);
  const look = useApplyLook(info?.preview.theme);
  const [error, setError] = useState<ApiError | null>(null);
  const [name, setName] = useState("");
  const [sal, setSal] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [install, setInstall] = useState(false);

  async function load() {
    try {
      const r = await api<JoinInfo>(`/api/join/${token}`);
      setInfo(r);
      if (r.member && (r.preview.link_role === "guest" || r.member.role === "owner" || r.member.role === "co_host")) {
        router.replace(r.member.role === "owner" || r.member.role === "co_host" ? `/w/${r.preview.wedding_id}/admin` : `/w/${r.preview.wedding_id}`);
      }
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError("server_error", 500));
    }
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function join() {
    setFormError(null);
    if (!name.trim()) return setFormError(t("Please tell us your name."));
    setBusy(true);
    try {
      const r = await api<{ weddingId: string }>(`/api/join/${token}`, { body: { name: name.trim() } });
      setSalutation(r.weddingId, sal);
      try {
        sessionStorage.setItem(`jh:welcomed:${r.weddingId}`, "1");
      } catch {}
      setOpening(true);
      setTimeout(() => setInstall(true), 3200);
    } catch (e) {
      setFormError(friendly(e));
      setBusy(false);
    }
  }

  if (error)
    return (
      <main className="paper flex min-h-dvh items-center justify-center px-5 sm:min-h-full">
        <Empty icon={<IconLock className="h-8 w-8" />} title={t("This link isn't active")} body={friendly(error)} />
      </main>
    );
  if (!info) return <FullScreenLoader label={t("Opening your invitation…")} />;

  const p = info.preview;
  const couple = `${p.couple_one ?? ""} & ${p.couple_two ?? ""}`;
  const greet = greetingName(name, sal);
  const go = () => router.replace(p.link_role === "co_host" ? `/w/${p.wedding_id}/admin?welcome=1` : `/w/${p.wedding_id}`);

  // Co-owner invite: needs a verified (email) sign-in.
  if (p.link_role === "co_host" && !info.signedInAsHost)
    return (
      <main className="paper min-h-dvh px-5 pb-10 pt-12 sm:min-h-full">
        <div className="text-center">
          <Monogram a={p.couple_one} b={p.couple_two} className="mx-auto h-24 w-24" />
          <p className="kicker mt-5">You&apos;re invited to help</p>
          <h1 className="title mt-1 text-[32px]">Co-owner of {couple}&apos;s wedding</h1>
          <LotusDivider className="mx-auto mt-2 h-5 w-36 text-gold" />
          <p className="mx-auto mt-3 max-w-xs text-ink-soft">Co-owners help curate the app for guests. Please confirm your email so only you can manage it.</p>
        </div>
        <div className="card-royal mt-7 p-5">
          <SignInForm onDone={() => void load()} />
        </div>
      </main>
    );

  if (p.link_role === "guest" && p.status !== "active")
    return (
      <main className="paper flex min-h-dvh items-center justify-center px-5 sm:min-h-full">
        <Empty icon={<Monogram a={p.couple_one} b={p.couple_two} className="h-16 w-16" />} title={t("Almost ready")} body={t("{couple}'s family is still preparing the app. Please open this link again soon.", { couple })} />
      </main>
    );

  return (
    <>
      <PalaceDoors
        open={opening}
        behind={
          <div className={opening ? "fade" : "opacity-0"} style={{ animationDelay: "900ms" }}>
            <Namaste className="mx-auto mb-3 h-20 w-20 text-gold-light" />
            <p className="font-hindi text-4xl text-gold-light">स्वागत है</p>
            {greet && <p className="script foil mt-2 text-5xl">{greet}</p>}
            <p className="mt-4 font-display text-xl italic text-primary-ink/80">{t("to the wedding of {couple}", { couple })}</p>
          </div>
        }
      >
        <div
          className="join-veil flex h-full flex-col items-center overflow-y-auto px-5 pb-[max(env(safe-area-inset-bottom),22px)] pt-[max(env(safe-area-inset-top),28px)]"
        >
          <div className="mb-3 flex w-full max-w-sm justify-end"><LangToggle dark /></div>
          <div className="scale-in flex flex-col items-center text-center text-primary-ink">
            <Monogram a={p.couple_one} b={p.couple_two} className="h-24 w-24" light />
            <p className="kicker mt-5 !text-gold-light">{t("You are invited")}</p>
            <p className="mt-1.5 font-display text-lg italic text-primary-ink/90">{p.function_name ? t("to the {name} of", { name: t(p.function_name) }) : t("to the wedding of")}</p>
            <h1 className="join-names script foil mt-1 max-w-full leading-[1.1]" style={{ fontSize: fitScript(p.couple_one ?? "", 46, 320) }}>{p.couple_one}</h1>
            <p className="font-display text-lg italic text-gold-light">{t("and")}</p>
            <h1 className="join-names script foil max-w-full leading-[1.1]" style={{ fontSize: fitScript(p.couple_two ?? "", 46, 320) }}>{p.couple_two}</h1>
            <p className="mt-2 rounded-full bg-bg-deeper/60 px-4 py-1 text-sm text-primary-ink/90">{[weddingDates(p.starts_on, p.ends_on), p.city].filter(Boolean).join(" · ")}</p>
          </div>
          <div className="min-h-6 flex-1" />

          <form
            className="paper w-full max-w-sm rounded-[28px] p-5 shadow-2xl ring-1 ring-gold-light/50"
            onSubmit={(e) => {
              e.preventDefault();
              void join();
            }}
          >
            {p.link_role === "co_host" && (
              <p className="mb-3 flex items-center gap-2 rounded-xl bg-gold-pale/60 px-3 py-2 text-sm text-ink"><IconCrown className="h-4 w-4 text-gold-deep" /> {t("You're joining as a co-owner.")}</p>
            )}
            <p className="field-label">{t("How should we greet you?")}</p>
            <div className="mb-3 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Title">
              {SALUTATIONS.map((s) => (
                <button type="button" key={s || "none"} role="radio" aria-checked={sal === s} aria-pressed={sal === s} className="chip !min-h-[34px] !px-3" onClick={() => setSal(s)}>
                  {s || t("Just my name")}
                </button>
              ))}
            </div>
            <input className="input" placeholder={t("Your name")} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus aria-label="Your name" />
            {formError && <p className="mt-2 text-sm text-danger" role="alert">{formError}</p>}
            <button className="btn btn-primary btn-block mt-4" disabled={busy}>{busy ? t("Opening the doors…") : t("Enter the celebration")}</button>
            <p className="mt-3 text-center text-xs text-ink-soft">{t("Only the family can see who has joined.")}</p>
          </form>
          <Link href="/signin" className="join-host-link mt-4 text-xs underline">{t("I'm one of the hosts")}</Link>
        </div>
      </PalaceDoors>
      <InstallGuide open={install} couple={couple} onClose={go} />
    </>
  );
}
