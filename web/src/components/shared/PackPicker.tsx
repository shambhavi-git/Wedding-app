"use client";

import { EXTRA_GUESTS_BLOCK, EXTRA_GUESTS_PRICE_PAISE, EXTRA_PHOTOS_BLOCK, EXTRA_PHOTOS_PRICE_PAISE, PACKS, packById, packRank, rupees, type PackId } from "@/lib/packs";
import { IconCheck, IconPlus } from "@/components/motifs/Icons";

/**
 * Choosing a pack and add-ons. Used at sign-up and in the cockpit. When a pack
 * is already active (`current`), lower packs are disabled and higher ones show
 * only the difference to pay.
 */
export function PackPicker({
  selected,
  onSelect,
  current,
  extraGuests,
  setExtraGuests,
  extraPhotos,
  setExtraPhotos,
  functionCount = 0,
}: {
  selected: PackId;
  onSelect: (id: PackId) => void;
  current?: PackId | null;
  extraGuests: number;
  setExtraGuests: (n: number) => void;
  extraPhotos: number;
  setExtraPhotos: (n: number) => void;
  functionCount?: number;
}) {
  const cur = packById(current ?? null);
  const sel = packById(selected)!;
  return (
    <div>
      <div className="space-y-3" role="radiogroup" aria-label="Pack">
        {PACKS.map((p) => {
          const on = selected === p.id;
          const tooSmall = p.functions !== null && functionCount > p.functions;
          const lower = (Boolean(cur) && packRank(p.id) < packRank(cur!.id)) || tooSmall;
          const isCurrent = cur?.id === p.id;
          // Once on a higher pack, the lower ones are already covered: never offer them again.
          const included = Boolean(cur) && packRank(p.id) < packRank(cur!.id);
          const pay = cur && !isCurrent && !lower ? p.pricePaise - cur.pricePaise : p.pricePaise;
          return (
            <button
              key={p.id}
              role="radio"
              aria-checked={on}
              disabled={lower}
              onClick={() => {
                onSelect(p.id);
                if (p.photos === null) setExtraPhotos(0);
                if (p.guests === null) setExtraGuests(0);
              }}
              className={`w-full rounded-3xl p-5 text-left transition-all disabled:opacity-40 ${on ? "card-dark" : "card"}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`font-display text-[28px] font-semibold leading-none ${on ? "text-gold-light" : "text-primary"}`}>{p.name}</span>
                    {isCurrent && <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide ${on ? "bg-gold-light text-bg-deeper" : "bg-success/15 text-success"}`}>CURRENT</span>}
                    {p.featured && !cur && (
                      <span className={`rounded-full px-2 py-0.5 font-royal text-[9px] tracking-[0.2em] ${on ? "bg-gold-light/15 text-gold-light" : "bg-gold-pale text-gold-deep"}`}>MOST LOVED</span>
                    )}
                  </div>
                  <p className={`mt-1 text-sm ${on ? "text-primary-ink/75" : "text-ink-soft"}`}>
                    {included ? "Already covered by your pack" : tooSmall ? `Covers ${p.functions} functions - you have ${functionCount}` : p.tagline}
                  </p>
                </div>
                <div className="flex-none text-right">
                  {!cur && <p className={`text-[10px] font-semibold uppercase tracking-wider ${on ? "text-gold-light" : "text-gold-deep"}`}>Launch offer</p>}
                  {!cur && <p className={`text-sm line-through ${on ? "text-primary-ink/45" : "text-ink-faint"}`}>{rupees(p.listPricePaise)}</p>}
                  <p className={`font-display text-2xl font-semibold leading-tight ${on ? "foil" : "text-ink"}`}>
                    {isCurrent ? "" : included ? <span className="text-base font-semibold text-ink-soft">Included</span> : cur ? `+${rupees(pay)}` : rupees(p.pricePaise)}
                  </p>
                </div>
              </div>
              {on && (
                <ul className="mt-4 grid gap-1.5">
                  {p.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-2 text-[15px] text-primary-ink/90">
                      <IconCheck className="mt-1 h-4 w-4 flex-none text-gold-light" />
                      {h}
                    </li>
                  ))}
                </ul>
              )}
            </button>
          );
        })}
      </div>

      {sel.guests !== null && (
      <Stepper
        title="More guests"
        sub={`${EXTRA_GUESTS_BLOCK} more for ${rupees(EXTRA_GUESTS_PRICE_PAISE)}`}
        value={extraGuests}
        unit={EXTRA_GUESTS_BLOCK}
        onChange={setExtraGuests}
      />
      )}
      {sel.photos !== null && (
        <Stepper
          title="More photo space"
          sub={`${EXTRA_PHOTOS_BLOCK} more photos for ${rupees(EXTRA_PHOTOS_PRICE_PAISE)}`}
          value={extraPhotos}
          unit={EXTRA_PHOTOS_BLOCK}
          onChange={setExtraPhotos}
        />
      )}
    </div>
  );
}

function Stepper({ title, sub, value, unit, onChange }: { title: string; sub: string; value: number; unit: number; onChange: (n: number) => void }) {
  return (
    <div className="card mt-3 flex items-center justify-between gap-3 p-4">
      <div>
        <p className="font-display text-xl font-semibold text-primary">{title}</p>
        <p className="text-sm text-ink-soft">{sub}</p>
      </div>
      <div className="flex items-center gap-2">
        {/* Explicit colours: the stepper sits on light cards inside dark pages, so nothing may inherit. */}
        <button type="button" aria-label={`Less ${title.toLowerCase()}`} className="grid h-10 w-10 place-items-center rounded-full bg-surface text-xl font-semibold leading-none text-primary ring-2 ring-primary/40 disabled:text-ink-faint disabled:ring-line" disabled={value === 0} onClick={() => onChange(value - 1)}>−</button>
        <span className="w-14 text-center font-display text-[22px] font-semibold text-ink">{value ? `+${value * unit}` : "0"}</span>
        <button type="button" aria-label={`More ${title.toLowerCase()}`} className="grid h-10 w-10 place-items-center rounded-full bg-primary text-primary-ink shadow-sm ring-2 ring-primary/40 disabled:bg-surface disabled:text-ink-faint disabled:ring-line" disabled={value >= 10} onClick={() => onChange(value + 1)}>
          <IconPlus className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

/** Total for a selection, mirroring the server's quote (the server has the final say). */
export function packTotal(selected: PackId, current: PackId | null | undefined, extraGuests: number, extraPhotos: number) {
  const p = packById(selected)!;
  const cur = packById(current ?? null);
  const base = !cur ? p.pricePaise : packRank(selected) > packRank(cur.id) ? p.pricePaise - cur.pricePaise : 0;
  const target = cur && packRank(selected) <= packRank(cur.id) ? cur : p;
  return base + (target.guests === null ? 0 : extraGuests * EXTRA_GUESTS_PRICE_PAISE) + (target.photos === null ? 0 : extraPhotos * EXTRA_PHOTOS_PRICE_PAISE);
}
