-- USE ME v1.1: harden bank-transfer submission lifecycle.
-- Prepared 2026-12-15 from read-only Supabase catalog and deployed-client review.
-- NOT APPLIED to production. Test in an isolated project first.
--
-- The deployed customer UI uploads a private receipt and calls
-- useme_customer_submit_payment_reference(...). The function is SECURITY
-- DEFINER, owned by postgres, and EXECUTE is granted to authenticated.
-- The deployed client does not directly INSERT into useme_payment_submissions.
--
-- This migration:
-- 1. Removes direct anon/authenticated INSERT so callers cannot forge amount,
--    receipt path, status or verification metadata outside the validated RPC.
-- 2. Makes payment-method selection and bank-transfer submission reject closed
--    orders and invalid payment states.
-- 3. Prevents repeated pending submissions for the same order.
-- 4. Requires the uploaded receipt object to exist under the caller/order path.

begin;

revoke insert on table public.useme_payment_submissions from anon, authenticated;

drop policy if exists useme_payment_submissions_customer_insert
  on public.useme_payment_submissions;

create or replace function public.useme_customer_set_payment_method(
  p_order_id uuid,
  p_method text
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  o public.orders%rowtype;
  s public.useme_owner_settings%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Sign in required';
  end if;

  if p_method not in ('cod','bank_transfer') then
    raise exception 'Unsupported payment method';
  end if;

  select * into o
  from public.orders
  where id=p_order_id and customer_id=auth.uid()
  for update;

  if not found then
    raise exception 'Order not found';
  end if;

  if o.status in ('cancelled','delivered') then
    raise exception 'Closed orders cannot change payment method';
  end if;

  if o.payment_verified_at is not null or o.payment_status='paid' then
    raise exception 'Payment already verified';
  end if;

  if o.payment_status='pending_verification'
     or exists (
       select 1 from public.useme_payment_submissions ps
       where ps.order_id=o.id and ps.status='pending'
     ) then
    raise exception 'A payment submission is already under review';
  end if;

  select * into s
  from public.useme_owner_settings
  where id=1;

  if p_method='cod' and not s.cod_enabled then
    raise exception 'Cash on delivery is disabled';
  end if;

  if p_method='bank_transfer' and not s.bank_transfer_enabled then
    raise exception 'Bank transfer is disabled';
  end if;

  update public.orders
  set payment_method=p_method,
      payment_status=case
        when p_method='cod' then 'pending_cod'
        else 'awaiting_transfer'
      end,
      updated_at=now()
  where id=p_order_id;
end
$function$;

create or replace function public.useme_customer_submit_payment_reference(
  p_order_id uuid,
  p_reference text,
  p_amount_lkr numeric,
  p_receipt_path text default null
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  o public.orders%rowtype;
  s public.useme_owner_settings%rowtype;
  v_id uuid;
  v_total numeric;
  v_path text:=nullif(trim(coalesce(p_receipt_path,'')),'');
begin
  if auth.uid() is null then
    raise exception 'Sign in required';
  end if;

  if length(trim(coalesce(p_reference,'')))<3
     or length(trim(p_reference))>120 then
    raise exception 'Enter a valid bank transfer reference';
  end if;

  if p_amount_lkr is null or p_amount_lkr<=0 or p_amount_lkr>10000000 then
    raise exception 'Invalid payment amount';
  end if;

  select * into o
  from public.orders
  where id=p_order_id and customer_id=auth.uid()
  for update;

  if not found then
    raise exception 'Order not found';
  end if;

  if o.status in ('cancelled','delivered') then
    raise exception 'Closed orders cannot accept a new payment submission';
  end if;

  if o.payment_method<>'bank_transfer'
     or o.payment_status not in ('awaiting_transfer','payment_rejected') then
    raise exception 'Select bank transfer and wait for an eligible payment state';
  end if;

  if o.quote_confirmed_at is null then
    raise exception 'Wait for USE ME Owner to confirm your total';
  end if;

  if o.payment_verified_at is not null or o.payment_status='paid' then
    raise exception 'Payment already verified';
  end if;

  if exists (
    select 1 from public.useme_payment_submissions ps
    where ps.order_id=o.id and ps.status='pending'
  ) then
    raise exception 'A payment submission is already under review';
  end if;

  select * into s
  from public.useme_owner_settings
  where id=1;

  if not s.bank_transfer_enabled then
    raise exception 'Bank transfer is disabled';
  end if;

  v_total:=coalesce(o.final_items_subtotal_lkr,o.items_subtotal_lkr)
          +coalesce(o.final_delivery_fee_lkr,o.delivery_fee_lkr);

  if abs(p_amount_lkr-v_total)>0.01 then
    raise exception 'Transfer amount must match the confirmed order total';
  end if;

  if v_path is null
     or length(v_path)>512
     or v_path not like auth.uid()::text||'/'||o.id::text||'/%' then
    raise exception 'Upload your receipt to this order before submitting';
  end if;

  if not exists (
    select 1
    from storage.objects so
    where so.bucket_id='useme-payment-receipts'
      and so.name=v_path
  ) then
    raise exception 'Uploaded receipt not found. Please upload it again';
  end if;

  insert into public.useme_payment_submissions(
    order_id,customer_id,method,amount_lkr,transfer_reference,receipt_path
  )
  values(
    o.id,auth.uid(),'bank_transfer',p_amount_lkr,
    trim(p_reference),v_path
  )
  returning id into v_id;

  update public.orders
  set payment_method='bank_transfer',
      payment_status='pending_verification',
      payment_reference=trim(p_reference),
      updated_at=now()
  where id=o.id;

  return v_id;
end
$function$;

commit;

-- Read-only verification after applying in a non-production environment:
-- select has_table_privilege('authenticated',
--   'public.useme_payment_submissions','INSERT') as authenticated_can_insert,
--   has_table_privilege('anon',
--   'public.useme_payment_submissions','INSERT') as anon_can_insert,
--   has_function_privilege('authenticated',
--   'public.useme_customer_submit_payment_reference(uuid,text,numeric,text)','EXECUTE')
--   as authenticated_can_submit,
--   has_function_privilege('authenticated',
--   'public.useme_customer_set_payment_method(uuid,text)','EXECUTE')
--   as authenticated_can_select_method;
-- Expected: both direct INSERT privileges false; both RPC EXECUTE privileges true.
--
-- Required isolated tests:
-- * Eligible, quoted, unpaid bank-transfer order with valid uploaded receipt: success.
-- * Cancelled or delivered order: method selection and new submission denied.
-- * Pending verification / duplicate pending submission: retry denied.
-- * Wrong amount, missing receipt, foreign user's receipt path, missing object: denied.
-- * Another customer's order, COD order, unpaid/unquoted order: denied.
-- * Owner can still review a genuine pending submission; rejected transfer can be
--   resubmitted after the order returns to payment_rejected.
-- * COD flow remains unchanged.
--
-- No production write or deployment is authorized by this prepared patch.
