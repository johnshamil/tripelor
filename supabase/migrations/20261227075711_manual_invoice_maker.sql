create table public.manual_invoices (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,
  request_hash text not null check (request_hash ~ '^[a-f0-9]{64}$'),
  reference text not null unique check (char_length(reference) between 1 and 80),
  share_token uuid not null default gen_random_uuid() unique,
  source_quotation_id uuid references public.manual_quotations(id) on delete set null,
  booking_reference text not null default '' check (char_length(booking_reference) <= 120),
  customer_name text not null check (char_length(customer_name) between 1 and 120),
  customer_email text not null default '' check (char_length(customer_email) <= 250),
  customer_phone text not null default '' check (char_length(customer_phone) <= 60),
  customer_address text not null default '' check (char_length(customer_address) <= 500),
  issue_date date not null,
  due_date date,
  check_in date,
  check_out date,
  currency text not null check (currency in ('USD', 'MVR')),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 30),
  subtotal numeric(12,2) not null check (subtotal >= 0 and subtotal <= 10000000),
  discount_amount numeric(12,2) not null default 0 check (discount_amount >= 0 and discount_amount <= subtotal),
  fees_amount numeric(12,2) not null default 0 check (fees_amount >= 0 and fees_amount <= 10000000),
  total numeric(12,2) not null check (total > 0 and total <= 10000000),
  amount_paid numeric(12,2) not null default 0 check (amount_paid >= 0 and amount_paid <= total),
  balance_due numeric(12,2) generated always as (total - amount_paid) stored,
  notes text not null default '' check (char_length(notes) <= 3000),
  terms text not null default '' check (char_length(terms) <= 5000),
  status text not null default 'issued' check (status in ('issued', 'void')),
  void_reason text not null default '' check (char_length(void_reason) <= 500),
  issuer jsonb not null check (jsonb_typeof(issuer) = 'object'),
  bank_accounts jsonb not null check (jsonb_typeof(bank_accounts) = 'array'),
  payment_history jsonb not null default '[]'::jsonb check (jsonb_typeof(payment_history) = 'array'),
  version integer not null default 1 check (version > 0),
  created_by text not null check (char_length(created_by) <= 250),
  updated_by text not null check (char_length(updated_by) <= 250),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint manual_invoices_total_matches check (total = subtotal - discount_amount + fees_amount),
  constraint manual_invoices_due_date_valid check (due_date is null or due_date >= issue_date),
  constraint manual_invoices_stay_dates_valid check (
    (check_in is null and check_out is null) or
    (check_in is not null and check_out is not null and check_out > check_in)
  ),
  constraint manual_invoices_void_reason_required check (status <> 'void' or char_length(btrim(void_reason)) > 0)
);

create index manual_invoices_created_idx on public.manual_invoices(created_at desc);
create index manual_invoices_source_quotation_idx on public.manual_invoices(source_quotation_id) where source_quotation_id is not null;

alter table public.manual_invoices enable row level security;
revoke all on public.manual_invoices from public, anon, authenticated;
revoke all on public.manual_invoices from service_role;
grant select, insert, update on public.manual_invoices to service_role;

comment on table public.manual_invoices is
  'Admin-issued invoices with immutable price snapshots, manually recorded payments and random private share links. No reservation, payment gateway or sales side effects. Direct client access is disabled.';
comment on column public.manual_invoices.payment_history is
  'Private audit trail of cumulative manually recorded payments. Never selected by the public invoice route.';

notify pgrst, 'reload schema';
