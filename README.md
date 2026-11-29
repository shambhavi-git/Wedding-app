# Wedding App

Side project, separate from Codon Labs. Lives in this folder only.

## Folder layout

```
wedding-app/
  docs/
    00-product-brief.md     the idea, users, features, non-negotiables
    01-architecture.md      system design (written after the complexity review)
    02-build-plan.md        phases, acceptance tests, launch gates
    03-open-questions.md    decisions needed from the product owner
  research/                 complexity review, one report per area
    01-scale-uploads-offline-cost.md
    02-security-tenancy-auth-law.md
    03-market-competitors-packs.md
    04-reliability-ops-payments-ai.md
  web/                      the app (Next.js 16 PWA). Run: cd web && npm install && npm run dev
```

## How we work

1. Brief -> complexity review -> architecture -> framework -> features, in that order.
2. Nothing is charged for until it passes the launch gates in `docs/02-build-plan.md`
   (load test, security tests, pilot weddings).
3. Every vendor fact (limits, prices, policies) is sourced in the research reports.
