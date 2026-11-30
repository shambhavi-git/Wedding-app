"use client";

import { useT } from "@/lib/client/i18n";
import type { Menu } from "@/lib/client/types";
import { CornerFlourish, LotusDivider } from "@/components/motifs/Ornaments";

const TAG: Record<string, { label: string; cls: string }> = {
  veg: { label: "Veg", cls: "border-success text-success" },
  nonveg: { label: "Non-veg", cls: "border-danger text-danger" },
  jain: { label: "Jain", cls: "border-gold-deep text-gold-deep" },
  vegan: { label: "Vegan", cls: "border-success text-success" },
  sweet: { label: "Sweet", cls: "border-petal text-petal" },
  drink: { label: "Drink", cls: "border-accent text-accent" },
};

/** A menu card in the style of a printed wedding menu. */
export function MenuCard({ menu, fnName }: { menu: Menu; fnName?: string }) {
  const { t } = useT();
  return (
    <article className="card-royal relative px-6 pb-7 pt-8 text-center">
      <CornerFlourish className="absolute left-2 top-2 h-9 w-9 text-gold/45" />
      <CornerFlourish className="absolute right-2 top-2 h-9 w-9 rotate-90 text-gold/45" />
      <CornerFlourish className="absolute bottom-2 left-2 h-9 w-9 -rotate-90 text-gold/45" />
      <CornerFlourish className="absolute bottom-2 right-2 h-9 w-9 rotate-180 text-gold/45" />
      {fnName && <p className="kicker">{fnName}</p>}
      <h3 className="title mt-1 text-[30px]">{t(menu.meal)}</h3>
      <LotusDivider className="mx-auto mt-2 h-5 w-36 text-gold" />
      <ul className="mt-4 space-y-3">
        {menu.items.map((it, i) => (
          <li key={i}>
            <p className="font-display text-[21px] leading-snug text-ink">
              {it.name}
              {it.tag && TAG[it.tag] && (
                <span className={`ml-2 inline-block translate-y-[-3px] rounded-[4px] border px-1.5 py-[1px] align-middle font-body text-[10px] uppercase tracking-wider ${TAG[it.tag].cls}`}>
                  {t(TAG[it.tag].label)}
                </span>
              )}
            </p>
            {it.note && <p className="text-sm italic text-ink-soft">{it.note}</p>}
          </li>
        ))}
      </ul>
    </article>
  );
}
