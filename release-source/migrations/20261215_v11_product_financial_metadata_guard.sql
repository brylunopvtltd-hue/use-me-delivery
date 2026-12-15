-- USE ME v1.1: protect seller settlement/source metadata on products.
-- Prepared only. Apply in an isolated non-production project after review.
-- No production database changes are made by adding this file to GitHub.

begin;

create or replace function public.useme_protect_product_commission_fields()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  -- The platform Owner may manage commission and internal accounting metadata.
  if public.is_owner() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    -- Sellers may create ordinary partner products only. Internal source and
    -- cost/payable metadata must be assigned by USE ME Owner.
    if new.commission_type is distinct from 'percent'
       or new.commission_value is distinct from 0::numeric then
      raise exception 'Only USE ME Owner can set product commission settings';
    end if;

    if new.useme_product_source is distinct from 'partner'
       or new.purchase_cost_lkr is not null
       or new.seller_agreed_lkr is not null then
      raise exception 'Only USE ME Owner can set product source and financial metadata';
    end if;
  else
    if new.commission_type is distinct from old.commission_type
       or new.commission_value is distinct from old.commission_value then
      raise exception 'Only USE ME Owner can change product commission settings';
    end if;

    if new.useme_product_source is distinct from old.useme_product_source
       or new.purchase_cost_lkr is distinct from old.purchase_cost_lkr
       or new.seller_agreed_lkr is distinct from old.seller_agreed_lkr then
      raise exception 'Only USE ME Owner can change product source and financial metadata';
    end if;
  end if;

  return new;
end;
$function$;

drop trigger if exists useme_protect_product_commission_fields on public.products;

create trigger useme_protect_product_commission_fields
before insert or update on public.products
for each row
execute function public.useme_protect_product_commission_fields();

commit;

-- Isolated regression checklist:
-- 1. Seller INSERT with defaults (partner, percent, 0, NULL, NULL) succeeds.
-- 2. Seller INSERT specifying source='useme' is rejected.
-- 3. Seller INSERT specifying purchase_cost_lkr or seller_agreed_lkr is rejected.
-- 4. Seller INSERT specifying non-default commission is rejected.
-- 5. Seller UPDATE of name/description/price/stock/active/image remains subject
--    to existing product RLS and pickup/photo constraints and succeeds when valid.
-- 6. Seller UPDATE changing commission/source/cost/agreed metadata is rejected.
-- 7. Owner INSERT/UPDATE of all protected fields succeeds.
-- 8. Checkout order_items trigger snapshots the database product metadata.
-- 9. Seller settlement totals include eligible partner items and exclude no
--    legitimate partner items; verify before/after with synthetic test orders.
