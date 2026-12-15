import Link from "next/link";
import { APP_NAME } from "@/lib/brand";
import { PACKS } from "@/lib/packs";
import { Mandala } from "@/components/motifs/Mandala";
import { Namaste } from "@/components/motifs/Namaste";
import { FloralCorner, FloralSwag } from "@/components/motifs/Blossom";
import { ProductTour } from "@/components/site/ProductTour";
import { ArchFrame, CornerFlourish, LotusDivider, MarigoldToran } from "@/components/motifs/Ornaments";
import {
  IconCalendar, IconCamera, IconCard, IconCheck, IconCrown, IconDownload, IconGallery, IconGift, IconLock,
  IconMenu, IconPhone, IconShare, IconSparkle, IconUsers, IconWhatsApp, IconChevronDown, IconPin, IconClock,
} from "@/components/motifs/Icons";

export const metadata = { title: { absolute: `${APP_NAME} - the royal wedding app for Indian weddings` } };

const FEATURES = [
  { icon: IconCard, title: "Your invite reads itself", body: "Upload the card, a photo of it, a PDF or the video invite. The functions, dates, times and venues fill themselves in - you just check and save." },
  { icon: IconCalendar, title: "Every function, beautifully", body: "Haldi to vidaai: times, venues with maps, and dress codes. Changes reach every guest instantly." },
  { icon: IconMenu, title: "A menu card for every meal", body: "Veg, Jain and non-veg marked clearly, for every lunch, dinner and late-night chaat counter." },
  { icon: IconGallery, title: "A live gallery per function", body: "Photos sort themselves by function using the itinerary's timings. A family-only haldi stays family-only." },
  { icon: IconCamera, title: "Camera built in", body: "Guests tap once to open their own phone camera. Every photo saves on the phone first, so weak venue signal never loses a single picture." },
  { icon: IconDownload, title: "Download in a tap", body: "Any photo in full quality, or a whole function at once. No compression, no forwarding chains." },
  { icon: IconGift, title: "Shagun, the modern way", body: "Curate what you're dreaming of - a honeymoon, a first home. Guests send shagun straight to your UPI. We never touch the money." },
  { icon: IconUsers, title: "A cockpit for the family", body: "Add up to 10 co-owners to help - parents, siblings, your planner - and choose exactly what each one can change." },
  { icon: IconPhone, title: "Installs like an app", body: "Guests open your link on WhatsApp, type their name, and add it to their home screen. No app store, no passwords, no OTPs for guests." },
];

const FAQ = [
  ["Do guests need to download anything?", "No. They open your link or scan your QR, type their name, and they're in. They can add it to their home screen in one tap so it opens like an app."],
  ["Who can see our photos?", "Only people who joined your wedding. Each function can be open to everyone or kept to a group, such as family only. You can remove anyone, and reset the link at any time."],
  ["What if there's no signal at the venue?", "The itinerary, menus and venues are saved on every guest's phone. Photos are kept on the phone and upload by themselves when signal returns - nothing is lost."],
  ["How does shagun work?", "You add your UPI ID and the goals you're saving for. Guests tap a goal, their UPI app opens with your details filled in, and the money goes straight to your account. We never handle it."],
  ["Can family help set things up?", "Yes. Invite up to 10 co-owners. You decide, person by person, whether they can edit the itinerary, manage guests, moderate photos, change sections or manage shagun - and change it any time."],
  ["Which sections will guests see?", "Only the ones you turn on. If you don't use shagun or menus, those pages simply don't appear - no empty screens."],
  ["Can it read Hindi invites?", "Yes - English, Hindi and mixed invites, from a photo, PDF or video. It never publishes anything until you've checked it."],
  ["How long are photos kept?", "For a year after your wedding, so everyone has time to download their favourites."],
];

export default function Landing() {
  return (
    <main className="min-h-dvh bg-bg">
      {/* ------------------------------------------------ hero */}
      <section className="jaali relative overflow-hidden">
        <MarigoldToran className="royal-only pointer-events-none absolute inset-x-0 top-0 aspect-[13/2] w-full opacity-90 sm:hidden" />
        <FloralSwag className="blossom-only pointer-events-none absolute inset-x-0 -top-2 h-[72px] w-full sm:h-[96px]" />
        {/* Phones: the name and a compact Sign in only - the big call to action is in the hero. */}
        <nav className="relative mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 pt-16 sm:px-8 sm:pt-14">
          <Link href="/" className="whitespace-nowrap font-royal text-[13px] tracking-[0.36em] text-gold-light sm:text-sm sm:tracking-[0.42em]">{APP_NAME.toUpperCase()}</Link>
          <div className="flex flex-none items-center gap-2">
            <Link href="/signin" className="btn btn-ghost-light !min-h-[38px] whitespace-nowrap !px-4 !text-[14px]">Sign in</Link>
            {/* (.btn sets display, so the wrapper does the hiding) */}
            <span className="hidden sm:inline-flex">
              <Link href="/start" className="btn btn-sm btn-gold whitespace-nowrap">Begin your wedding</Link>
            </span>
          </div>
        </nav>

        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-12 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:pb-28 lg:pt-16">
          <div className="text-center lg:text-left">
            <p className="rise kicker !text-gold-light" style={{ "--i": 0 } as React.CSSProperties}>The wedding app for Indian weddings</p>
            <h1 className="rise mt-5 font-display text-[44px] font-semibold leading-[1.02] text-primary-ink sm:text-6xl lg:text-7xl" style={{ "--i": 1 } as React.CSSProperties}>
              Your wedding, in one <span className="foil royal-inline italic">royal</span><span className="foil blossom-inline italic">beautiful</span> place.
            </h1>
            <p className="rise mx-auto mt-6 max-w-xl text-lg leading-relaxed text-primary-ink/80 lg:mx-0" style={{ "--i": 2 } as React.CSSProperties}>
              One link on WhatsApp gives every guest the itinerary, a menu card for every meal, venue maps, a live photo gallery for each function - and a graceful way to send shagun.
            </p>
            <div className="rise mt-9 flex flex-col items-center gap-3 sm:flex-row sm:justify-center lg:justify-start" style={{ "--i": 3 } as React.CSSProperties}>
              <Link href="/start" className="btn btn-gold min-w-[240px] !text-[17px]">Begin your wedding</Link>
              <a href="#tour" className="btn btn-ghost-light min-w-[240px]">Watch it in motion</a>
            </div>
            <p className="rise mt-5 text-sm text-primary-ink/60" style={{ "--i": 4 } as React.CSSProperties}>
              Set everything up free. Pay only when you&apos;re ready to invite guests.
            </p>
          </div>
          <div className="rise flex justify-center" style={{ "--i": 3 } as React.CSSProperties}>
            <PhonePreview />
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ how it works */}
      <section id="how" className="paper scroll-mt-4 px-5 py-20 sm:px-8">
        <Heading kicker="Three graceful steps" title="From invite to celebration" />
        <ol className="mx-auto mt-12 grid max-w-5xl gap-5 md:grid-cols-3">
          {[
            { n: "I", icon: IconCard, t: "Create your wedding", b: "Add your names and dates, then upload your invite - the itinerary fills itself in. Add menus, venues and your shagun wishlist." },
            { n: "II", icon: IconCrown, t: "Curate it together", b: "Invite family as co-owners, choose which sections guests see, and preview it exactly as your guests will." },
            { n: "III", icon: IconWhatsApp, t: "Share one link", b: "Send it on WhatsApp or display the QR at the venue. Guests type their name and are welcomed in - no downloads, no passwords." },
          ].map((s, i) => (
            <li key={s.n} className="card-royal rise p-7" style={{ "--i": i } as React.CSSProperties}>
              <div className="flex items-center gap-3">
                <span className="grid h-12 w-12 place-items-center rounded-full bg-primary font-royal text-sm text-gold-light ring-2 ring-gold-light/50">{s.n}</span>
                <s.icon className="h-7 w-7 text-gold" />
              </div>
              <h3 className="mt-5 font-display text-[28px] font-semibold leading-tight text-primary">{s.t}</h3>
              <p className="mt-2 text-ink-soft">{s.b}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ------------------------------------------------ features */}
      <section className="px-5 py-20 sm:px-8">
        <Heading kicker="Everything a wedding needs" title="Thought through, function by function" />
        <div className="mx-auto mt-12 grid max-w-6xl gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="card p-7">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gold-pale/70 text-primary ring-1 ring-line">
                <f.icon className="h-6 w-6" />
              </span>
              <h3 className="mt-4 font-display text-2xl font-semibold text-primary">{f.title}</h3>
              <p className="mt-2 text-[15.5px] leading-relaxed text-ink-soft">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------ guest moment */}
      <section className="jaali relative overflow-hidden px-5 py-24 text-center sm:px-8">
        <Mandala className="pointer-events-none absolute left-1/2 top-1/2 h-[620px] w-[620px] -translate-x-1/2 -translate-y-1/2 text-gold-light opacity-[0.08] slow-spin" />
        <p className="kicker relative !text-gold-light">The moment a guest opens your link</p>
        <Namaste className="relative mx-auto mt-6 h-24 w-24 text-gold-light" />
        <p className="relative mt-4 font-hindi text-5xl text-gold-light sm:text-6xl">स्वागत है</p>
        <p className="script foil relative mt-3 text-4xl sm:text-5xl">your guest, by name</p>
        <p className="relative mx-auto mt-6 max-w-lg font-display text-2xl italic text-primary-ink/85">
          to the wedding of Asha &amp; Vikram
        </p>
        <p className="relative mx-auto mt-6 max-w-xl text-primary-ink/70">
          Palace doors open with folded hands and each guest&apos;s own name, every time they return. It feels like being welcomed at the gate - because they are.
        </p>
      </section>

      {/* ------------------------------------------------ product tour */}
      <section id="tour" className="relative scroll-mt-4 overflow-hidden px-5 py-20 sm:px-8">
        <Heading kicker="See it in motion" title="The whole wedding, in one app" />
        <p className="mx-auto mt-4 max-w-xl text-center text-ink-soft">From the WhatsApp link to the last photo - what your guests see, and how you curate it.</p>
        <ProductTour />
      </section>

      {/* ------------------------------------------------ packs */}
      <section id="packs" className="paper scroll-mt-4 px-5 py-20 sm:px-8">
        <Heading kicker="One payment per wedding" title="Choose your celebration" />
        <p className="mx-auto mt-4 max-w-xl text-center text-ink-soft">One payment for the whole wedding - no subscriptions, no per-guest fees. You&apos;ll see launch prices when you begin, and you can set everything up before paying.</p>
        <div className="mx-auto mt-12 grid max-w-6xl gap-5 lg:grid-cols-3">
          {PACKS.map((p) => (
            <div key={p.id} className={`${p.featured ? "card-dark lg:-mt-4 lg:mb-4" : "card-royal"} flex flex-col p-8`}>
              {p.featured && <span className="mb-3 self-start rounded-full bg-gold-light/15 px-3 py-1 font-royal text-[10px] tracking-[0.25em] text-gold-light ring-1 ring-gold-light/40">MOST LOVED</span>}
              <h3 className={`font-display text-4xl font-semibold ${p.featured ? "text-gold-light" : "text-primary"}`}>{p.name}</h3>
              <p className={p.featured ? "text-primary-ink/75" : "text-ink-soft"}>{p.tagline}</p>
              <div className={`mt-6 flex gap-6 border-y py-4 ${p.featured ? "border-gold-light/25" : "border-line-soft"}`}>
                <div><p className={`font-display text-3xl font-semibold ${p.featured ? "foil" : "text-ink"}`}>{p.guests === null ? "Unlimited" : p.guests}</p><p className={`text-xs uppercase tracking-wider ${p.featured ? "text-primary-ink/60" : "text-ink-soft"}`}>guests</p></div>
                <div><p className={`font-display text-3xl font-semibold ${p.featured ? "foil" : "text-ink"}`}>{p.photos === null ? "Unlimited" : p.photos}</p><p className={`text-xs uppercase tracking-wider ${p.featured ? "text-primary-ink/60" : "text-ink-soft"}`}>photos</p></div>
              </div>
              <ul className="mt-6 flex-1 space-y-2.5">
                {p.highlights.map((h) => (
                  <li key={h} className="flex items-start gap-2.5">
                    <IconCheck className={`mt-1 h-4 w-4 flex-none ${p.featured ? "text-gold-light" : "text-gold"}`} />
                    <span className={p.featured ? "text-primary-ink/90" : "text-ink"}>{h}</span>
                  </li>
                ))}
              </ul>
              <Link href={`/start?pack=${p.id}`} className={`btn btn-block mt-8 ${p.featured ? "btn-gold" : "btn-primary"}`}>
                Begin with {p.name}
              </Link>
            </div>
          ))}
        </div>
        <p className="mt-8 text-center text-sm text-ink-soft">
          Need more guests or photo space? Add them any time. Upgrade whenever you like - you only pay the difference.
        </p>
      </section>

      {/* ------------------------------------------------ trust */}
      <section className="px-5 py-16 sm:px-8">
        <div className="mx-auto grid max-w-5xl gap-4 sm:grid-cols-3">
          {[
            { icon: IconLock, t: "Private by design", b: "Each wedding is sealed off in the database itself. Guests see only what you allow." },
            { icon: IconSparkle, t: "Made for venue signal", b: "Works offline. Photos wait safely on the phone until they're uploaded." },
            { icon: IconShare, t: "One link, any guest", b: "WhatsApp, a printed QR at the entrance, or a text - whatever suits your family." },
          ].map((x) => (
            <div key={x.t} className="flex gap-4 rounded-3xl p-5">
              <x.icon className="h-7 w-7 flex-none text-gold" />
              <div>
                <h3 className="font-display text-xl font-semibold text-primary">{x.t}</h3>
                <p className="mt-1 text-[15px] text-ink-soft">{x.b}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------ FAQ */}
      <section className="paper px-5 py-20 sm:px-8">
        <Heading kicker="Questions families ask" title="Good to know" />
        <div className="mx-auto mt-10 max-w-3xl space-y-3">
          {FAQ.map(([q, a]) => (
            <details key={q} className="card group px-6 py-1 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-display text-[21px] font-semibold text-primary">
                {q}
                <IconChevronDown className="h-5 w-5 flex-none text-gold transition-transform group-open:rotate-180" />
              </summary>
              <p className="pb-5 text-ink-soft">{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------ closing */}
      <section className="jaali relative overflow-hidden px-5 py-24 text-center sm:px-8">
        <CornerFlourish className="absolute left-4 top-4 h-16 w-16 text-gold-light/50" />
        <CornerFlourish className="absolute right-4 top-4 h-16 w-16 rotate-90 text-gold-light/50" />
        <h2 className="mx-auto max-w-2xl font-display text-5xl font-semibold leading-tight text-primary-ink">
          Give every guest the <span className="foil royal-inline italic">royal welcome</span><span className="foil blossom-inline italic">warmest welcome</span>.
        </h2>
        <Link href="/start" className="btn btn-gold mt-10 min-w-[240px] !text-[17px]">Begin your wedding</Link>
        <p className="mt-4 text-sm text-primary-ink/60">Takes about five minutes. Free until you invite guests.</p>
      </section>

      <footer className="bg-bg-deeper px-5 py-10 text-center text-sm text-primary-ink/55 sm:px-8">
        <p className="font-royal tracking-[0.35em] text-gold-light/80">{APP_NAME.toUpperCase()}</p>
        <p className="mt-3">Made with love for Indian weddings.</p>
        <div className="mt-4 flex justify-center gap-5">
          <Link href="/signin" className="hover:text-gold-light">Sign in</Link>
          <a href="#packs" className="hover:text-gold-light">Packs</a>
          <Link href="/start" className="hover:text-gold-light">Begin</Link>
        </div>
      </footer>
    </main>
  );
}

function Heading({ kicker, title }: { kicker: string; title: string }) {
  return (
    <div className="text-center">
      <p className="kicker">{kicker}</p>
      <h2 className="title mx-auto mt-2 max-w-2xl text-[40px] sm:text-5xl">{title}</h2>
      <LotusDivider className="mx-auto mt-3 h-5 w-44 text-gold" />
    </div>
  );
}

/** A static, faithful miniature of the guest home screen. */
function PhonePreview() {
  return (
    <div className="relative">
      <div className="absolute -inset-10 rounded-full bg-gold-light/10 blur-3xl" />
      <div className="relative w-[290px] overflow-hidden rounded-[42px] bg-bg shadow-2xl ring-[9px] ring-[#12030a] sm:w-[310px]" style={{ boxShadow: "0 0 0 10px #12030a, 0 0 0 11px rgba(227,192,122,.6), 0 40px 80px -20px rgba(0,0,0,.7)" }}>
        <div className="paper relative px-5 pb-6 pt-10">
          <MarigoldToran className="royal-only pointer-events-none absolute inset-x-0 top-0 aspect-[13/2] w-full" />
          <FloralSwag className="blossom-only pointer-events-none absolute inset-x-0 -top-1 h-[64px] w-full" />
          <FloralCorner className="blossom-only sway pointer-events-none absolute -left-6 bottom-24 h-24 w-24" />
          <Namaste className="mx-auto mt-3 h-10 w-10 text-gold-deep" />
          <p className="text-center font-hindi text-base text-gold-deep">स्वागत है</p>
          <div className="relative mx-auto mt-3 flex h-[210px] w-[200px] flex-col items-center justify-center text-center">
            <ArchFrame className="absolute inset-0 h-full w-full text-gold" />
            <p className="kicker mt-6 !text-[9px]">The wedding of</p>
            <p className="script mt-1 text-[38px] text-primary">Asha</p>
            <p className="font-display text-base italic text-gold">and</p>
            <p className="script text-[38px] text-primary">Vikram</p>
          </div>
          <p className="mt-2 text-center font-display text-base text-ink">12–14 February 2027 · Udaipur</p>
          <div className="card-dark mt-4 p-4">
            <p className="font-royal text-[9px] tracking-[0.3em] text-gold-light">HAPPENING NOW</p>
            <p className="mt-1 font-display text-2xl font-semibold text-primary-ink">Sangeet</p>
            <p className="flex items-center gap-1.5 text-xs text-primary-ink/75"><IconClock className="h-3.5 w-3.5" /> 7:30 pm <IconPin className="ml-1 h-3.5 w-3.5" /> City Palace</p>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {[IconCalendar, IconGallery, IconGift].map((Ic, i) => (
              <div key={i} className="card grid h-14 place-items-center"><Ic className="h-5 w-5 text-primary" /></div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
