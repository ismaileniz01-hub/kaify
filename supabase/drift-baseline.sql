-- Known production schema drift (supabase db diff --linked --schema public),
-- recorded 2026-12-20 from the daily DB migrations run. Production predates
-- the migration chain and keeps a legacy shape the code supports. The drift
-- job fails only on lines that are not here (scripts/ops/check-schema-drift.mjs).
-- Remove lines once production no longer differs; never add a line without
-- understanding why production differs.
create extension if not exists "pg_net" with schema "public";
create sequence "public"."gem_ledger_id_seq";
drop trigger if exists "trg_profiles_protect_columns" on "public"."profiles";
drop trigger if exists "trg_profiles_updated_at" on "public"."profiles";
drop policy "admin_audit_select_admin" on "public"."admin_audit_log";
alter table "public"."gem_ledger" drop constraint "gem_ledger_amount_check";
alter table "public"."gem_ledger" drop constraint "gem_ledger_unique_idempotency";
alter table "public"."profiles" drop constraint "profiles_bio_check";
alter table "public"."profiles" drop constraint "profiles_height_cm_check";
alter table "public"."profiles" drop constraint "profiles_no_self_referral";
alter table "public"."profiles" drop constraint "profiles_referral_code_format";
alter table "public"."profiles" drop constraint "profiles_referred_by_code_fkey";
alter table "public"."profiles" drop constraint "profiles_weight_kg_check";
alter table "public"."chat_messages" drop constraint "chat_messages_reply_to_message_id_fkey";
alter table "public"."user_settings" drop constraint "user_settings_primary_goal_check";
drop view if exists "public"."user_gem_balances";
drop index if exists "public"."billing_events_created_at_idx";
drop index if exists "public"."gem_ledger_unique_idempotency";
drop index if exists "public"."idx_gem_ledger_user_created";
drop index if exists "public"."idx_profiles_country";
drop index if exists "public"."idx_profiles_onboarding_status";
drop index if exists "public"."idx_profiles_referred_by_code";
drop index if exists "public"."idx_profiles_tier";
alter table "public"."profiles" alter column "onboarding_status" drop default;
alter type "public"."gem_transaction_type" rename to "gem_transaction_type__old_version_to_be_dropped";
create type "public"."gem_transaction_type" as enum ('credit', 'debit', 'welcome_bonus', 'daily_chest', 'market_purchase', 'daily_check_in', 'chat_message', 'workout_complete', 'streak_milestone', 'weekly_goal', 'trophy_unlock', 'referral_bonus', 'admin_adjustment', 'iap_purchase');
alter type "public"."onboarding_status" rename to "onboarding_status__old_version_to_be_dropped";
create type "public"."onboarding_status" as enum ('PAID', 'FORMS_COMPLETED', 'ACTIVE', 'completed');
alter type "public"."subscription_tier" rename to "subscription_tier__old_version_to_be_dropped";
create type "public"."subscription_tier" as enum ('FREE', 'PREMIUM', 'PREMIUM_MAX', 'essential', 'pro', 'premium_max', 'trial');
alter table "public"."profiles" alter column onboarding_status type "public"."onboarding_status" using onboarding_status::text::"public"."onboarding_status";
alter table "public"."profiles" alter column tier type "public"."subscription_tier" using tier::text::"public"."subscription_tier";
alter table "public"."tier_limits" alter column tier type "public"."subscription_tier" using tier::text::"public"."subscription_tier";
alter table "public"."profiles" alter column "onboarding_status" set default 'PAID'::public.onboarding_status;
drop type "public"."gem_transaction_type__old_version_to_be_dropped";
drop type "public"."onboarding_status__old_version_to_be_dropped";
drop type "public"."subscription_tier__old_version_to_be_dropped";
alter table "public"."gem_ledger" drop column "metadata";
alter table "public"."gem_ledger" drop column "type";
alter table "public"."gem_ledger" add column "transaction_type" public.gem_transaction_type not null;
alter table "public"."gem_ledger" alter column "id" set default nextval('public.gem_ledger_id_seq'::regclass);
alter table "public"."gem_ledger" alter column "id" set data type bigint using "id"::bigint;
alter table "public"."profiles" add column "discount_applied" boolean default false;
alter table "public"."profiles" add column "experience" text;
alter table "public"."profiles" add column "full_name" text;
alter table "public"."profiles" add column "height" integer;
alter table "public"."profiles" add column "subscription_tier" public.subscription_tier default 'FREE'::public.subscription_tier;
alter table "public"."profiles" add column "weight" integer;
alter table "public"."profiles" alter column "country_code" drop default;
alter table "public"."profiles" alter column "country_code" drop not null;
alter table "public"."profiles" alter column "display_name" drop default;
alter table "public"."profiles" alter column "display_name" drop not null;
alter table "public"."profiles" alter column "is_natural" drop default;
alter table "public"."profiles" alter column "is_natural" drop not null;
alter table "public"."profiles" alter column "locale" drop not null;
alter sequence "public"."gem_ledger_id_seq" owned by "public"."gem_ledger"."id";
CREATE UNIQUE INDEX gem_ledger_idempotency_key_key ON public.gem_ledger USING btree (idempotency_key);
alter table "public"."gem_ledger" add constraint "gem_ledger_idempotency_key_key" UNIQUE using index "gem_ledger_idempotency_key_key";
alter table "public"."profiles" add constraint "check_height" CHECK (((height IS NULL) OR ((height > 50) AND (height < 250)))) not valid;
alter table "public"."profiles" validate constraint "check_height";
alter table "public"."profiles" add constraint "check_referral_format" CHECK ((referral_code ~ '^[A-Z0-9]{8}$'::text)) not valid;
alter table "public"."profiles" validate constraint "check_referral_format";
alter table "public"."profiles" add constraint "check_weight" CHECK (((weight IS NULL) OR ((weight > 20) AND (weight < 300)))) not valid;
alter table "public"."profiles" validate constraint "check_weight";
alter table "public"."chat_messages" add constraint "chat_messages_reply_to_message_id_fkey" FOREIGN KEY (reply_to_message_id) REFERENCES public.chat_messages(id) ON DELETE CASCADE not valid;
alter table "public"."chat_messages" validate constraint "chat_messages_reply_to_message_id_fkey";
alter table "public"."user_settings" add constraint "user_settings_primary_goal_check" CHECK (((primary_goal IS NULL) OR (primary_goal = ANY (ARRAY['lose_weight'::text, 'build_muscle'::text, 'stay_fit'::text, 'endurance'::text])))) not valid;
alter table "public"."user_settings" validate constraint "user_settings_primary_goal_check";
set check_function_bodies = off;
CREATE OR REPLACE FUNCTION public.purchase_market_item(p_user_id uuid, p_item_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_price integer;
  v_user_gems integer;
begin
  -- 1. Ürünün fiyatını ve kullanıcının gem'ini al (transaction içindeyiz)
  select price into v_price from public.market_items where id = p_item_id;
  if not found then raise exception 'Ürün bulunamadı'; end if;
  select gems into v_user_gems from public.profiles where id = p_user_id;
  -- 2. Yeterli gem var mı?
  if v_user_gems < v_price then
    return jsonb_build_object('success', false, 'message', 'Yetersiz gem');
  end if;
  -- 3. Gem'i düşür
  update public.profiles 
  set gems = gems - v_price 
  where id = p_user_id;
  -- 4. Envantere ekle
  insert into public.user_market_inventory (user_id, item_id)
  values (p_user_id, p_item_id);
  -- 5. Başarılı ise onayla
  return jsonb_build_object('success', true, 'message', 'Satın alma başarılı');
  -- Eğer buraya kadar bir hata oluşursa, PostgreSQL otomatik olarak 
  -- her şeyi geri alır (Rollback).
exception when others then
  return jsonb_build_object('success', false, 'message', SQLERRM);
end;
$function$
;
CREATE OR REPLACE FUNCTION public.rls_auto_enable()
 RETURNS event_trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.activate_user()
 RETURNS public.profiles
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user_id uuid := auth.uid();
  v_status  public.onboarding_status;
  v_row     public.profiles;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = 'P0001';
  end if;
  select onboarding_status into v_status
  from public.profiles
  where id = v_user_id
  for update;
  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;
  -- Zaten aktifse hicbir sey yapma (idempotent).
  if v_status = 'ACTIVE' then
    select * into v_row from public.profiles where id = v_user_id;
    return v_row;
  end if;
  if v_status <> 'FORMS_COMPLETED' then
    raise exception 'Onboarding forms must be completed first'
      using errcode = 'P0001';
  end if;
  perform set_config('app.guard_bypass', 'on', true);
  update public.profiles
  set onboarding_status = 'ACTIVE'
  where id = v_user_id
  returning * into v_row;
  return v_row;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.analytics_safe_numeric(p_text text, p_lo numeric, p_hi numeric)
 RETURNS numeric
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare
  v numeric;
begin
  if p_text is null or btrim(p_text) = '' then
    return null;
  end if;
  begin
    v := p_text::numeric;
  exception when others then
    return null;
  end;
  if v is null then
    return null;
  end if;
  return least(p_hi, greatest(p_lo, v));
end;
$function$
;
CREATE OR REPLACE FUNCTION public.apply_subscription(p_user_id uuid, p_tier public.subscription_tier, p_billing_cycle text, p_expires_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS public.profiles
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_now     timestamptz := now();
  v_expires timestamptz;
  v_row     public.profiles;
  v_prev    public.profiles;
begin
  if p_user_id is null then
    raise exception 'user_id is required' using errcode = 'P0001';
  end if;
  if p_billing_cycle not in ('monthly', 'yearly') then
    raise exception 'invalid billing_cycle' using errcode = 'P0001';
  end if;
  select * into v_prev from public.profiles where id = p_user_id;
  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;
  v_expires := coalesce(
    p_expires_at,
    case
      when p_billing_cycle = 'yearly' then v_now + interval '1 year'
      else v_now + interval '1 month'
    end
  );
  perform set_config('app.guard_bypass', 'on', true);
  update public.profiles
  set tier              = p_tier,
      billing_cycle     = p_billing_cycle,
      tier_started_at   = case
        when v_prev.tier is distinct from p_tier or v_prev.tier_started_at is null
          then v_now
        else v_prev.tier_started_at
      end,
      tier_expires_at   = v_expires,
      onboarding_status = case
        when onboarding_status in ('FORMS_COMPLETED', 'ACTIVE') then 'ACTIVE'::public.onboarding_status
        else onboarding_status
      end
  where id = p_user_id
  returning * into v_row;
  return v_row;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bound_profile_values()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_new   jsonb := to_jsonb(new);
  v_old   jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
  v_patch jsonb := '{}'::jsonb;
  v_col   text;
  v_max   int;
  v_num   numeric;
  v_min   numeric;
  v_max_num numeric;
  v_date  date;
begin
  -- Free text: cap at the API's limits (lib/validations/profile.schema.ts).
  for v_col, v_max in
    select * from (values ('display_name', 80), ('full_name', 80), ('bio', 1000), ('city_name', 100)) t(c, m)
  loop
    if jsonb_typeof(v_new -> v_col) = 'string'
       and char_length(v_new ->> v_col) > v_max then
      v_patch := v_patch || jsonb_build_object(v_col, left(v_new ->> v_col, v_max));
    end if;
  end loop;
  if v_patch <> '{}'::jsonb then
    new := jsonb_populate_record(new, v_patch);
  end if;
  -- Numbers: refuse out-of-range values when they change.
  for v_col, v_min, v_max_num in
    select * from (values ('height_cm', 50::numeric, 280::numeric), ('weight_kg', 20, 500)) t(c, lo, hi)
  loop
    if jsonb_typeof(v_new -> v_col) = 'number'
       and (v_new -> v_col) is distinct from (v_old -> v_col) then
      v_num := (v_new ->> v_col)::numeric;
      if v_num < v_min or v_num > v_max_num then
        raise exception '% out of range', v_col using errcode = '23514';
      end if;
    end if;
  end loop;
  -- Birth date: 16+ (lib/compliance/age.ts) and plausible.
  if jsonb_typeof(v_new -> 'birth_date') = 'string'
     and (v_new -> 'birth_date') is distinct from (v_old -> 'birth_date') then
    v_date := (v_new ->> 'birth_date')::date;
    if v_date > (current_date - interval '16 years')::date or v_date < date '1900-01-01' then
      raise exception 'birth_date out of range' using errcode = '23514';
    end if;
  end if;
  if jsonb_typeof(v_new -> 'country_code') = 'string'
     and (v_new -> 'country_code') is distinct from (v_old -> 'country_code')
     and (v_new ->> 'country_code') !~ '^[A-Z]{2}$' then
    raise exception 'country_code out of range' using errcode = '23514';
  end if;
  return new;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.build_usage_node(p_used bigint, p_limit bigint)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'used',      p_used,
    'limit',     p_limit,
    'remaining', greatest(p_limit - p_used, 0),
    'percent',   case when p_limit > 0
                   then round((p_used::numeric / p_limit::numeric) * 100, 2)
                   else 100 end,
    'warning',   case
                   when p_limit > 0 and p_used >= p_limit then 'LIMIT_100'
                   when p_limit > 0 and (p_used::numeric / p_limit::numeric) >= 0.8 then 'LIMIT_80'
                   else null
                 end
  );
$function$
;
CREATE OR REPLACE FUNCTION public.complete_onboarding(p_display_name text, p_gender text, p_height_cm smallint, p_weight_kg numeric, p_experience_level text, p_is_natural boolean, p_bio text, p_locale text, p_birth_date date DEFAULT NULL::date, p_primary_goal text DEFAULT NULL::text, p_activity_level text DEFAULT NULL::text, p_training_days_per_week smallint DEFAULT NULL::smallint, p_dietary_preference text DEFAULT NULL::text, p_allergies text DEFAULT NULL::text, p_disliked_foods text DEFAULT NULL::text, p_health_conditions text DEFAULT NULL::text, p_country_code text DEFAULT NULL::text, p_equipment_access text DEFAULT NULL::text, p_calorie_goal integer DEFAULT NULL::integer, p_workouts_target integer DEFAULT NULL::integer)
 RETURNS public.profiles
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select public.complete_onboarding(
    p_display_name => p_display_name,
    p_gender => p_gender,
    p_height_cm => p_height_cm,
    p_weight_kg => p_weight_kg,
    p_experience_level => p_experience_level,
    p_is_natural => p_is_natural,
    p_bio => p_bio,
    p_locale => p_locale,
    p_maintenance_calorie_goal => null,
    p_birth_date => p_birth_date,
    p_primary_goal => p_primary_goal,
    p_activity_level => p_activity_level,
    p_training_days_per_week => p_training_days_per_week,
    p_dietary_preference => p_dietary_preference,
    p_allergies => p_allergies,
    p_disliked_foods => p_disliked_foods,
    p_health_conditions => p_health_conditions,
    p_country_code => p_country_code,
    p_equipment_access => p_equipment_access,
    p_calorie_goal => p_calorie_goal,
    p_workouts_target => p_workouts_target
  );
$function$
;
CREATE OR REPLACE FUNCTION public.complete_onboarding(p_display_name text, p_gender text, p_height_cm smallint, p_weight_kg numeric, p_experience_level text, p_is_natural boolean, p_bio text, p_locale text, p_maintenance_calorie_goal integer, p_birth_date date DEFAULT NULL::date, p_primary_goal text DEFAULT NULL::text, p_activity_level text DEFAULT NULL::text, p_training_days_per_week smallint DEFAULT NULL::smallint, p_dietary_preference text DEFAULT NULL::text, p_allergies text DEFAULT NULL::text, p_disliked_foods text DEFAULT NULL::text, p_health_conditions text DEFAULT NULL::text, p_country_code text DEFAULT NULL::text, p_equipment_access text DEFAULT NULL::text, p_calorie_goal integer DEFAULT NULL::integer, p_workouts_target integer DEFAULT NULL::integer)
 RETURNS public.profiles
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user_id uuid := auth.uid();
  v_status  public.onboarding_status;
  v_row     public.profiles;
  v_country text;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = 'P0001';
  end if;
  select onboarding_status into v_status
  from public.profiles
  where id = v_user_id
  for update;
  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;
  if v_status = 'ACTIVE' then
    raise exception 'Onboarding already completed' using errcode = 'P0001';
  end if;
  if p_primary_goal is null
     or p_primary_goal not in (
       'lose_weight',
       'build_muscle',
       'recomposition',
       'stay_fit',
       'endurance'
     ) then
    raise exception 'Invalid primary goal' using errcode = 'P0001';
  end if;
  if p_equipment_access is null
     or p_equipment_access not in ('home', 'gym', 'limited') then
    raise exception 'Invalid equipment access' using errcode = 'P0001';
  end if;
  if p_maintenance_calorie_goal < 800
     or p_maintenance_calorie_goal > 6000 then
    raise exception 'Invalid maintenance calorie goal' using errcode = 'P0001';
  end if;
  if p_calorie_goal is null or p_calorie_goal < 800 or p_calorie_goal > 6000 then
    raise exception 'Invalid calorie goal' using errcode = 'P0001';
  end if;
  if p_workouts_target is null
     or p_workouts_target < 1
     or p_workouts_target > 14 then
    raise exception 'Invalid workouts target' using errcode = 'P0001';
  end if;
  v_country := nullif(upper(trim(coalesce(p_country_code, ''))), '');
  if v_country is not null and v_country !~ '^[A-Z]{2}$' then
    raise exception 'Invalid country code' using errcode = 'P0001';
  end if;
  perform set_config('app.guard_bypass', 'on', true);
  update public.profiles
  set display_name           = p_display_name,
      gender                 = p_gender,
      height_cm              = p_height_cm,
      weight_kg              = p_weight_kg,
      experience_level       = p_experience_level,
      is_natural             = p_is_natural,
      bio                    = nullif(p_bio, ''),
      locale                 = p_locale,
      birth_date             = coalesce(p_birth_date, birth_date),
      activity_level         = coalesce(p_activity_level, activity_level),
      training_days_per_week = coalesce(p_training_days_per_week, training_days_per_week),
      equipment_access       = p_equipment_access,
      dietary_preference     = coalesce(p_dietary_preference, dietary_preference),
      allergies              = coalesce(nullif(p_allergies, ''), allergies),
      disliked_foods         = coalesce(nullif(p_disliked_foods, ''), disliked_foods),
      health_conditions      = coalesce(nullif(p_health_conditions, ''), health_conditions),
      country_code           = coalesce(v_country, country_code),
      onboarding_status      = 'FORMS_COMPLETED'
  where id = v_user_id
  returning * into v_row;
  insert into public.analytics_daily (
    user_id,
    entry_date,
    maintenance_calorie_goal,
    calorie_goal,
    workouts_target
  )
  values (
    v_user_id,
    (timezone('utc', now()))::date,
    p_maintenance_calorie_goal,
    p_calorie_goal,
    p_workouts_target
  )
  on conflict (user_id, entry_date) do update
    set maintenance_calorie_goal =
          coalesce(public.analytics_daily.maintenance_calorie_goal,
                   excluded.maintenance_calorie_goal),
        -- calorie_goal may already be a user-authored value; never replace it.
        calorie_goal = public.analytics_daily.calorie_goal,
        workouts_target = excluded.workouts_target,
        updated_at = now();
  insert into public.user_settings (user_id, primary_goal, goals_configured)
  values (v_user_id, p_primary_goal, true)
  on conflict (user_id) do update
    set primary_goal = excluded.primary_goal,
        goals_configured = true;
  return v_row;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.generate_referral_code()
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    chars TEXT := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    result TEXT := '';
    i INTEGER;
    exists_code BOOLEAN;
BEGIN
    LOOP
        result := '';
        FOR i IN 1..8 LOOP
            result := result || substr(chars, floor(random() * length(chars) + 1)::integer, 1);
        END LOOP;
        -- Üretilen kodun veritabanında daha önce alınıp alınmadığını kontrol et
        SELECT EXISTS(SELECT 1 FROM public.profiles WHERE referral_code = result) INTO exists_code;
        IF NOT exists_code THEN
            RETURN result;
        END IF;
    END LOOP;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.increment_condense_counter(p_user_id uuid, p_delta integer DEFAULT 1)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_count integer;
begin
  if p_user_id is null then
    raise exception 'user_id is required' using errcode = 'P0001';
  end if;
  insert into public.user_coaching_state (user_id, message_count_since_condense)
  values (p_user_id, greatest(p_delta, 0))
  on conflict (user_id) do update
    set message_count_since_condense =
          public.user_coaching_state.message_count_since_condense + greatest(p_delta, 0)
  returning message_count_since_condense into v_count;
  return v_count;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  )
  and coalesce(auth.jwt() ->> 'aal', '') = 'aal2';
$function$
;
CREATE OR REPLACE FUNCTION public.is_valid_timezone(p_tz text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from pg_timezone_names where name = p_tz
  );
$function$
;
CREATE OR REPLACE FUNCTION public.kai_level_for_streak(p_streak integer)
 RETURNS smallint
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select (case
    when p_streak >= 120 then 4
    when p_streak >= 61  then 3
    when p_streak >= 32  then 2
    else 1
  end)::smallint;
$function$
;
CREATE OR REPLACE FUNCTION public.mark_notifications_read(p_ids uuid[] DEFAULT NULL::uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user_id uuid := auth.uid();
  v_count   integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = 'P0001';
  end if;
  update public.notifications
  set read = true, read_at = now()
  where user_id = v_user_id
    and not read
    and (p_ids is null or id = any(p_ids));
  get diagnostics v_count = row_count;
  return v_count;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.process_referral(p_referred_id uuid, p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_code            text := upper(trim(coalesce(p_code, '')));
  v_referrer        uuid;
  v_existing        uuid;
  v_referral_id     uuid;
  v_bonus           integer := 100;
  v_recent_count    integer;
  v_referrer_cap    constant integer := 25;
  v_award_referrer  boolean := true;
  v_skin_id         constant text := 'thunder';
  v_type_col        text;
  v_label           text;
  v_conflict_cols   text;
  v_ledger_sql      text;
begin
  if p_referred_id is null or length(v_code) < 6 then
    raise exception 'invalid referral input' using errcode = 'P0001';
  end if;
  select id into v_referrer from public.profiles where referral_code = v_code;
  if v_referrer is null then
    raise exception 'Referral code not found' using errcode = 'P0002';
  end if;
  if v_referrer = p_referred_id then
    raise exception 'Cannot refer yourself' using errcode = 'P0001';
  end if;
  select id into v_existing from public.referrals where referred_id = p_referred_id;
  if v_existing is not null then
    return jsonb_build_object(
      'applied', false, 'duplicate', true, 'referrer_id', v_referrer
    );
  end if;
  select count(*) into v_recent_count
    from public.referrals
    where referrer_id = v_referrer
      and created_at > now() - interval '24 hours';
  if v_recent_count >= v_referrer_cap then
    v_award_referrer := false;
  end if;
  -- K-011: resolve the ledger shape at run time (type vs transaction_type,
  -- referral_bonus vs legacy credit, idempotency unique target), like earn_gems.
  select case
    when exists (
      select 1 from information_schema.columns
      where table_schema = 'public'
        and table_name = 'gem_ledger'
        and column_name = 'transaction_type'
    ) then 'transaction_type'
    else 'type'
  end into v_type_col;
  select e.enumlabel into v_label
  from pg_catalog.pg_enum e
  join pg_catalog.pg_type t on e.enumtypid = t.oid
  join pg_catalog.pg_namespace n on t.typnamespace = n.oid
  where n.nspname = 'public'
    and t.typname = 'gem_transaction_type'
    and e.enumlabel in ('referral_bonus', 'credit')
  order by case e.enumlabel when 'referral_bonus' then 1 else 2 end
  limit 1;
  if v_label is null then
    raise exception 'No compatible gem transaction type' using errcode = 'P0001';
  end if;
  select case
    when exists (
      select 1
      from pg_catalog.pg_constraint c
      join pg_catalog.pg_class t on c.conrelid = t.oid
      join pg_catalog.pg_namespace n on t.relnamespace = n.oid
      where n.nspname = 'public'
        and t.relname = 'gem_ledger'
        and c.contype = 'u'
        and pg_catalog.pg_get_constraintdef(c.oid) like '%user_id%'
        and pg_catalog.pg_get_constraintdef(c.oid) like '%idempotency_key%'
    ) then 'user_id, idempotency_key'
    when exists (
      select 1
      from pg_catalog.pg_constraint c
      join pg_catalog.pg_class t on c.conrelid = t.oid
      join pg_catalog.pg_namespace n on t.relnamespace = n.oid
      where n.nspname = 'public'
        and t.relname = 'gem_ledger'
        and c.contype = 'u'
        and pg_catalog.pg_get_constraintdef(c.oid) like '%idempotency_key%'
    ) then 'idempotency_key'
    else null
  end into v_conflict_cols;
  -- "do nothing" on a repeated key, with or without a matching unique constraint.
  v_ledger_sql := format(
    'insert into public.gem_ledger (user_id, amount, %I, description, idempotency_key)
     select $1, $2, $3::public.gem_transaction_type, $4, $5
     where not exists (
       select 1 from public.gem_ledger where user_id = $1 and idempotency_key = $5
     )',
    v_type_col
  );
  if v_conflict_cols is not null then
    v_ledger_sql := v_ledger_sql || format(' on conflict (%s) do nothing', v_conflict_cols);
  end if;
  perform set_config('app.guard_bypass', 'on', true);
  update public.profiles set referred_by_code = v_code where id = p_referred_id;
  insert into public.referrals (referrer_id, referred_id, code, discount_applied)
  values (v_referrer, p_referred_id, v_code, true)
  returning id into v_referral_id;
  insert into public.referral_events (referral_id, referrer_id, referred_id, event_type, metadata)
  values (
    v_referral_id, v_referrer, p_referred_id,
    case when v_award_referrer then 'signup' else 'signup_capped' end,
    jsonb_build_object(
      'code', v_code,
      'referrer_rewarded', v_award_referrer,
      'skin_reward', v_skin_id,
      'invitee_skin_claim', 'pending'
    )
  );
  execute v_ledger_sql
  using p_referred_id, v_bonus, v_label, 'Referral signup bonus',
        'referral_referred:' || p_referred_id::text;
  -- Invitee Thunder is claimed in-app (POST /api/referral/claim), not here.
  if v_award_referrer then
    execute v_ledger_sql
    using v_referrer, v_bonus, v_label, 'Referral reward',
          'referral_referrer:' || p_referred_id::text;
    insert into public.user_market_inventory (user_id, item_id)
    values (v_referrer, v_skin_id)
    on conflict (user_id, item_id) do nothing;
  end if;
  return jsonb_build_object(
    'applied',           true,
    'duplicate',         false,
    'referrer_id',       v_referrer,
    'referral_id',       v_referral_id,
    'discount_applied',  true,
    'referrer_rewarded', v_award_referrer,
    'bonus',             v_bonus,
    'skin_reward',       v_skin_id,
    'invitee_skin_claim', 'pending'
  );
end;
$function$
;
CREATE OR REPLACE FUNCTION public.reconcile_ai_daily_usage(p_day date DEFAULT (timezone('UTC'::text, now()))::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_users int;
  v_platform_tokens bigint;
  v_platform_micro bigint;
begin
  if coalesce(auth.jwt()->>'role', '') <> 'service_role' then
    raise exception 'service_role required' using errcode = '42501';
  end if;
  delete from public.ai_daily_usage where usage_date = p_day;
  delete from public.ai_platform_daily_usage where usage_date = p_day;
  insert into public.ai_daily_usage (user_id, usage_date, total_tokens, estimated_usd_micro)
  select
    l.user_id,
    p_day,
    coalesce(sum(l.total_tokens), 0),
    coalesce(sum(l.estimated_usd_micro), 0)
  from public.ai_usage_ledger l
  where l.user_id is not null
    and (timezone('UTC', l.created_at))::date = p_day
  group by l.user_id;
  get diagnostics v_users = row_count;
  select
    coalesce(sum(l.total_tokens), 0),
    coalesce(sum(l.estimated_usd_micro), 0)
  into v_platform_tokens, v_platform_micro
  from public.ai_usage_ledger l
  where (timezone('UTC', l.created_at))::date = p_day;
  insert into public.ai_platform_daily_usage (usage_date, total_tokens, estimated_usd_micro)
  values (p_day, v_platform_tokens, v_platform_micro);
  return jsonb_build_object(
    'usage_date', p_day,
    'user_rows', v_users,
    'platform_tokens', v_platform_tokens,
    'platform_usd_micro', v_platform_micro
  );
end;
$function$
;
CREATE OR REPLACE FUNCTION public.service_get_ai_cost_snapshot()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_today_start timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc';
  v_since_7d timestamptz := now() - interval '7 days';
  v_today_micro bigint;
  v_today_tokens bigint;
  v_week_micro bigint;
  v_distinct_days integer;
  v_top jsonb;
begin
  if coalesce(auth.jwt()->>'role', '') <> 'service_role' then
    raise exception 'Forbidden' using errcode = 'P0001';
  end if;
  select
    coalesce(sum(estimated_usd_micro), 0),
    coalesce(sum(total_tokens), 0)
  into v_today_micro, v_today_tokens
  from public.ai_usage_ledger
  where created_at >= v_today_start;
  select
    coalesce(sum(estimated_usd_micro), 0),
    greatest(count(distinct ((created_at at time zone 'utc')::date)), 1)
  into v_week_micro, v_distinct_days
  from public.ai_usage_ledger
  where created_at >= v_since_7d;
  select coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb)
  into v_top
  from (
    select
      l.user_id,
      coalesce(nullif(trim(p.display_name), ''), 'Unknown') as display_name,
      sum(l.total_tokens)::bigint as total_tokens,
      sum(l.estimated_usd_micro)::bigint as estimated_usd_micro
    from public.ai_usage_ledger l
    left join public.profiles p on p.id = l.user_id
    where l.created_at >= v_today_start
      and l.user_id is not null
    group by l.user_id, p.display_name
    order by sum(l.total_tokens) desc
    limit 50
  ) t;
  return jsonb_build_object(
    'today_usd_micro', v_today_micro,
    'today_tokens', v_today_tokens,
    'week_usd_micro', v_week_micro,
    'week_distinct_days', v_distinct_days,
    'top_users', v_top
  );
end;
$function$
;
CREATE OR REPLACE FUNCTION public.service_get_outbox_backlog()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_pending integer;
  v_oldest timestamptz;
  v_poison integer;
begin
  if coalesce(auth.jwt()->>'role', '') <> 'service_role' then
    raise exception 'Forbidden' using errcode = 'P0001';
  end if;
  select count(*), min(occurred_at)
  into v_pending, v_oldest
  from public.domain_events
  where processed_at is null;
  select count(*)
  into v_poison
  from public.domain_events
  where processed_at is null
    and attempt_count >= 5;
  return jsonb_build_object(
    'pending', coalesce(v_pending, 0),
    'oldest_occurred_at', v_oldest,
    'poison', coalesce(v_poison, 0)
  );
end;
$function$
;
CREATE OR REPLACE FUNCTION public.set_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  new.updated_at := now();
  return new;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.streak_graded_drop(p_streak integer)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case
    when p_streak >= 121 then 62  -- band4 -> band3 taban
    when p_streak >= 62  then 32  -- band3 -> band2 taban
    when p_streak >= 32  then 1   -- band2 -> band1 taban
    else 1                        -- band1 -> taban 1 (sifirlanmaz)
  end;
$function$
;
CREATE OR REPLACE FUNCTION public.trg_ai_usage_ledger_daily_agg()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_day date := (timezone('UTC', new.created_at))::date;
  v_tokens bigint := coalesce(new.total_tokens, 0);
  v_micro bigint := coalesce(new.estimated_usd_micro, 0);
begin
  if new.user_id is not null then
    insert into public.ai_daily_usage as d (user_id, usage_date, total_tokens, estimated_usd_micro)
    values (new.user_id, v_day, v_tokens, v_micro)
    on conflict (user_id, usage_date) do update
      set total_tokens = d.total_tokens + excluded.total_tokens,
          estimated_usd_micro = d.estimated_usd_micro + excluded.estimated_usd_micro;
  end if;
  insert into public.ai_platform_daily_usage as p (usage_date, total_tokens, estimated_usd_micro)
  values (v_day, v_tokens, v_micro)
  on conflict (usage_date) do update
    set total_tokens = p.total_tokens + excluded.total_tokens,
        estimated_usd_micro = p.estimated_usd_micro + excluded.estimated_usd_micro;
  return new;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.trg_unlock_team_chat_on_streak()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.current_streak >= 7 then
    update public.profiles
    set
      team_chat_unlocked = true,
      team_chat_unlocked_at = coalesce(team_chat_unlocked_at, now())
    where id = new.user_id
      and team_chat_unlocked = false;
  end if;
  return new;
end;
$function$
;
create or replace view "public"."user_gem_balances" as  SELECT user_id,
    COALESCE(sum(amount), (0)::bigint) AS balance,
    COALESCE(sum(amount) FILTER (WHERE (amount > 0)), (0)::bigint) AS total_earned,
    COALESCE(abs(sum(amount) FILTER (WHERE (amount < 0))), (0)::bigint) AS total_spent
   FROM public.gem_ledger
  GROUP BY user_id;
grant delete on table "public"."admin_audit_log" to "anon";
grant insert on table "public"."admin_audit_log" to "anon";
grant select on table "public"."admin_audit_log" to "anon";
grant update on table "public"."admin_audit_log" to "anon";
grant delete on table "public"."admin_audit_log" to "authenticated";
grant insert on table "public"."admin_audit_log" to "authenticated";
grant update on table "public"."admin_audit_log" to "authenticated";
grant delete on table "public"."analytics_daily" to "anon";
grant insert on table "public"."analytics_daily" to "anon";
grant select on table "public"."analytics_daily" to "anon";
grant update on table "public"."analytics_daily" to "anon";
grant delete on table "public"."analytics_daily" to "authenticated";
grant insert on table "public"."analytics_daily" to "authenticated";
grant update on table "public"."analytics_daily" to "authenticated";
grant delete on table "public"."analytics_pending_confirmations" to "anon";
grant insert on table "public"."analytics_pending_confirmations" to "anon";
grant select on table "public"."analytics_pending_confirmations" to "anon";
grant update on table "public"."analytics_pending_confirmations" to "anon";
grant delete on table "public"."analytics_pending_confirmations" to "authenticated";
grant insert on table "public"."analytics_pending_confirmations" to "authenticated";
grant update on table "public"."analytics_pending_confirmations" to "authenticated";
grant delete on table "public"."chat_messages" to "anon";
grant insert on table "public"."chat_messages" to "anon";
grant select on table "public"."chat_messages" to "anon";
grant update on table "public"."chat_messages" to "anon";
grant delete on table "public"."chat_messages" to "authenticated";
grant update on table "public"."chat_messages" to "authenticated";
grant delete on table "public"."coaches" to "anon";
grant insert on table "public"."coaches" to "anon";
grant select on table "public"."coaches" to "anon";
grant update on table "public"."coaches" to "anon";
grant delete on table "public"."coaches" to "authenticated";
grant insert on table "public"."coaches" to "authenticated";
grant update on table "public"."coaches" to "authenticated";
grant delete on table "public"."coaching_memory" to "anon";
grant insert on table "public"."coaching_memory" to "anon";
grant select on table "public"."coaching_memory" to "anon";
grant update on table "public"."coaching_memory" to "anon";
grant delete on table "public"."coaching_memory" to "authenticated";
grant insert on table "public"."coaching_memory" to "authenticated";
grant update on table "public"."coaching_memory" to "authenticated";
grant delete on table "public"."daily_chest_claims" to "anon";
grant insert on table "public"."daily_chest_claims" to "anon";
grant select on table "public"."daily_chest_claims" to "anon";
grant update on table "public"."daily_chest_claims" to "anon";
grant delete on table "public"."daily_chest_claims" to "authenticated";
grant insert on table "public"."daily_chest_claims" to "authenticated";
grant update on table "public"."daily_chest_claims" to "authenticated";
grant delete on table "public"."gem_ledger" to "anon";
grant insert on table "public"."gem_ledger" to "anon";
grant select on table "public"."gem_ledger" to "anon";
grant update on table "public"."gem_ledger" to "anon";
grant delete on table "public"."gem_ledger" to "authenticated";
grant insert on table "public"."gem_ledger" to "authenticated";
grant update on table "public"."gem_ledger" to "authenticated";
grant delete on table "public"."health_steps" to "anon";
grant insert on table "public"."health_steps" to "anon";
grant select on table "public"."health_steps" to "anon";
grant update on table "public"."health_steps" to "anon";
grant delete on table "public"."health_steps" to "authenticated";
grant insert on table "public"."health_steps" to "authenticated";
grant update on table "public"."health_steps" to "authenticated";
grant delete on table "public"."market_items" to "anon";
grant insert on table "public"."market_items" to "anon";
grant select on table "public"."market_items" to "anon";
grant update on table "public"."market_items" to "anon";
grant delete on table "public"."market_items" to "authenticated";
grant insert on table "public"."market_items" to "authenticated";
grant update on table "public"."market_items" to "authenticated";
grant delete on table "public"."native_push_tokens" to "anon";
grant insert on table "public"."native_push_tokens" to "anon";
grant select on table "public"."native_push_tokens" to "anon";
grant update on table "public"."native_push_tokens" to "anon";
grant delete on table "public"."native_push_tokens" to "authenticated";
grant insert on table "public"."native_push_tokens" to "authenticated";
grant update on table "public"."native_push_tokens" to "authenticated";
grant delete on table "public"."notifications" to "anon";
grant insert on table "public"."notifications" to "anon";
grant select on table "public"."notifications" to "anon";
grant update on table "public"."notifications" to "anon";
grant delete on table "public"."notifications" to "authenticated";
grant insert on table "public"."notifications" to "authenticated";
grant update on table "public"."notifications" to "authenticated";
grant delete on table "public"."pending_gifts" to "anon";
grant insert on table "public"."pending_gifts" to "anon";
grant select on table "public"."pending_gifts" to "anon";
grant update on table "public"."pending_gifts" to "anon";
grant delete on table "public"."pending_gifts" to "authenticated";
grant insert on table "public"."pending_gifts" to "authenticated";
grant update on table "public"."pending_gifts" to "authenticated";
grant delete on table "public"."profiles" to "anon";
grant insert on table "public"."profiles" to "anon";
grant select on table "public"."profiles" to "anon";
grant update on table "public"."profiles" to "anon";
grant delete on table "public"."profiles" to "authenticated";
grant insert on table "public"."profiles" to "authenticated";
grant delete on table "public"."push_subscriptions" to "anon";
grant insert on table "public"."push_subscriptions" to "anon";
grant select on table "public"."push_subscriptions" to "anon";
grant update on table "public"."push_subscriptions" to "anon";
grant delete on table "public"."push_subscriptions" to "authenticated";
grant insert on table "public"."push_subscriptions" to "authenticated";
grant update on table "public"."push_subscriptions" to "authenticated";
grant delete on table "public"."referral_events" to "anon";
grant insert on table "public"."referral_events" to "anon";
grant select on table "public"."referral_events" to "anon";
grant update on table "public"."referral_events" to "anon";
grant delete on table "public"."referral_events" to "authenticated";
grant insert on table "public"."referral_events" to "authenticated";
grant update on table "public"."referral_events" to "authenticated";
grant delete on table "public"."referrals" to "anon";
grant insert on table "public"."referrals" to "anon";
grant select on table "public"."referrals" to "anon";
grant update on table "public"."referrals" to "anon";
grant delete on table "public"."referrals" to "authenticated";
grant insert on table "public"."referrals" to "authenticated";
grant update on table "public"."referrals" to "authenticated";
grant select on table "public"."scan_corrections" to "anon";
grant delete on table "public"."streak_gem_claims" to "anon";
grant insert on table "public"."streak_gem_claims" to "anon";
grant select on table "public"."streak_gem_claims" to "anon";
grant update on table "public"."streak_gem_claims" to "anon";
grant select on table "public"."support_messages" to "anon";
grant select on table "public"."support_tickets" to "anon";
grant delete on table "public"."tier_limits" to "anon";
grant insert on table "public"."tier_limits" to "anon";
grant select on table "public"."tier_limits" to "anon";
grant update on table "public"."tier_limits" to "anon";
grant delete on table "public"."tier_limits" to "authenticated";
grant insert on table "public"."tier_limits" to "authenticated";
grant update on table "public"."tier_limits" to "authenticated";
grant delete on table "public"."usage_events" to "anon";
grant insert on table "public"."usage_events" to "anon";
grant select on table "public"."usage_events" to "anon";
grant update on table "public"."usage_events" to "anon";
grant delete on table "public"."usage_events" to "authenticated";
grant insert on table "public"."usage_events" to "authenticated";
grant update on table "public"."usage_events" to "authenticated";
grant delete on table "public"."user_coaching_state" to "anon";
grant insert on table "public"."user_coaching_state" to "anon";
grant select on table "public"."user_coaching_state" to "anon";
grant update on table "public"."user_coaching_state" to "anon";
grant delete on table "public"."user_coaching_state" to "authenticated";
grant insert on table "public"."user_coaching_state" to "authenticated";
grant update on table "public"."user_coaching_state" to "authenticated";
grant delete on table "public"."user_kai_state" to "anon";
grant insert on table "public"."user_kai_state" to "anon";
grant select on table "public"."user_kai_state" to "anon";
grant update on table "public"."user_kai_state" to "anon";
grant delete on table "public"."user_kai_state" to "authenticated";
grant insert on table "public"."user_kai_state" to "authenticated";
grant update on table "public"."user_kai_state" to "authenticated";
grant delete on table "public"."user_market_inventory" to "anon";
grant insert on table "public"."user_market_inventory" to "anon";
grant select on table "public"."user_market_inventory" to "anon";
grant update on table "public"."user_market_inventory" to "anon";
grant delete on table "public"."user_market_inventory" to "authenticated";
grant insert on table "public"."user_market_inventory" to "authenticated";
grant update on table "public"."user_market_inventory" to "authenticated";
grant delete on table "public"."user_settings" to "anon";
grant insert on table "public"."user_settings" to "anon";
grant select on table "public"."user_settings" to "anon";
grant update on table "public"."user_settings" to "anon";
grant delete on table "public"."user_streaks" to "anon";
grant insert on table "public"."user_streaks" to "anon";
grant select on table "public"."user_streaks" to "anon";
grant update on table "public"."user_streaks" to "anon";
grant delete on table "public"."user_streaks" to "authenticated";
grant insert on table "public"."user_streaks" to "authenticated";
grant update on table "public"."user_streaks" to "authenticated";
grant delete on table "public"."user_usage_counters" to "anon";
grant insert on table "public"."user_usage_counters" to "anon";
grant select on table "public"."user_usage_counters" to "anon";
grant update on table "public"."user_usage_counters" to "anon";
grant delete on table "public"."user_usage_counters" to "authenticated";
grant insert on table "public"."user_usage_counters" to "authenticated";
grant update on table "public"."user_usage_counters" to "authenticated";
grant select on table "public"."workout_plan_items" to "anon";
grant delete on table "public"."workout_plans" to "anon";
grant insert on table "public"."workout_plans" to "anon";
grant select on table "public"."workout_plans" to "anon";
grant update on table "public"."workout_plans" to "anon";
grant delete on table "public"."workout_plans" to "authenticated";
grant insert on table "public"."workout_plans" to "authenticated";
grant update on table "public"."workout_plans" to "authenticated";
grant select on table "public"."workout_sessions" to "anon";
grant select on table "public"."workout_set_logs" to "anon";
  create policy "admin_audit_select_admin"
  on "public"."admin_audit_log"
  as permissive
  for select
  to authenticated
using (public.is_admin());
CREATE TRIGGER on_profile_update_protect BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.protect_profile_columns();
