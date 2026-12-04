-- Packs are paid by UPI to the platform's own UPI ID (owner decision
-- 2026-12-04, instead of Razorpay). The buyer pays from their UPI app and
-- enters the 12-digit UPI transaction reference (UTR); the order is "claimed"
-- until the founder confirms the money arrived, then it is marked paid and
-- the pack unlocks. Server only: buyers can read their orders, never write.
alter table public.orders drop constraint orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('created', 'claimed', 'paid', 'failed', 'refunded'));

alter table public.orders
  add column reference  text check (reference ~ '^JH-[A-Z0-9]{6}$'),
  add column utr        text check (utr ~ '^[0-9]{12}$'),
  add column claimed_at timestamptz;

-- One bank transaction can pay for one order only.
create unique index orders_utr_once on public.orders (utr) where utr is not null and status in ('claimed', 'paid');
create unique index orders_reference_once on public.orders (reference) where reference is not null;
