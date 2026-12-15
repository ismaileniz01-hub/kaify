-- A weekly share of the monthly chat tokens, so one busy day cannot use up
-- the whole month. There is no daily limit: the app only says when today went
-- past its even share of the week.
--
-- Weeks start on Monday (UTC), as Leo's photos already do. Everyone starts
-- their first week at zero.

alter table public.user_usage_counters
  add column if not exists text_week_used  bigint not null default 0 check (text_week_used >= 0),
  add column if not exists text_week_start date   not null default date_trunc('week', (now() at time zone 'utc'))::date,
  add column if not exists text_day_used   bigint not null default 0 check (text_day_used >= 0),
  add column if not exists text_day        date   not null default (now() at time zone 'utc')::date;

-- A quarter of the month per week: four full weeks still reach all of it.
create or replace function public.usage_week_limit(p_month_limit bigint)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select p_month_limit / 4;
$$;

revoke all on function public.usage_week_limit(bigint) from public, anon, authenticated;
grant execute on function public.usage_week_limit(bigint) to service_role;

create or replace function public.check_and_increment_usage(
  p_user_id  uuid,
  p_resource public.usage_resource,
  p_amount   integer default 1
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today       date := (now() at time zone 'utc')::date;
  v_month_start date;
  v_resets_at   timestamptz;
  v_week_start  date := date_trunc('week',  (now() at time zone 'utc'))::date;
  v_tier        public.subscription_tier;
  v_limit       bigint;
  v_used        bigint;
  v_new_used    bigint;
  v_counters    public.user_usage_counters;
  v_allowed     boolean;
  v_warning     text := null;
  v_percent     numeric(6, 2);
  v_remaining   bigint;
  v_week_limit  bigint;
  v_week_used   bigint;
  v_day_used    bigint;
  v_period      text := null;
begin
  if p_user_id is null then
    raise exception 'user_id is required' using errcode = 'P0001';
  end if;
  if p_amount is null or p_amount < 0 then
    raise exception 'amount must be >= 0' using errcode = 'P0001';
  end if;

  select tier into v_tier from public.profiles where id = p_user_id;
  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;

  -- No paid plan yet (or revoked): block AI usage without hard error.
  if v_tier is null then
    return jsonb_build_object(
      'allowed',         false,
      'warning_trigger', 'LIMIT_100',
      'resource',        p_resource,
      'tier',            null,
      'used',            0,
      'limit',           0,
      'remaining',       0,
      'percent',         100
    );
  end if;

  select case p_resource
    when 'text_tokens' then tl.monthly_text_tokens
    when 'maya_photo'  then tl.maya_photos_daily::bigint
    when 'leo_photo'   then tl.leo_photos_weekly::bigint
  end
  into v_limit
  from public.tier_limits tl
  where tl.tier = v_tier;

  if v_limit is null then
    raise exception 'Tier limits not configured' using errcode = 'P0001';
  end if;

  select period_start, resets_at into v_month_start, v_resets_at
  from public.usage_billing_month(p_user_id);
  if p_resource = 'maya_photo' then
    v_resets_at := (v_today + 1)::timestamp at time zone 'utc';
  elsif p_resource = 'leo_photo' then
    v_resets_at := (v_week_start + 7)::timestamp at time zone 'utc';
  end if;

  insert into public.user_usage_counters (user_id) values (p_user_id)
    on conflict (user_id) do nothing;

  select * into v_counters from public.user_usage_counters
  where user_id = p_user_id
  for update;

  if p_resource = 'text_tokens' then
    v_used := case when v_counters.text_period_start = v_month_start
                then v_counters.text_tokens_used else 0 end;
    v_week_limit := public.usage_week_limit(v_limit);
    v_week_used := case when v_counters.text_week_start = v_week_start
                     then v_counters.text_week_used else 0 end;
    v_day_used := case when v_counters.text_day = v_today
                    then v_counters.text_day_used else 0 end;
    -- Answer for the allowance that ends first, so "remaining" is always true.
    v_period := 'month';
    if v_week_limit - v_week_used < v_limit - v_used then
      v_period    := 'week';
      v_limit     := v_week_limit;
      v_resets_at := (v_week_start + 7)::timestamp at time zone 'utc';
    end if;
  elsif p_resource = 'maya_photo' then
    v_used := case when v_counters.maya_period_date = v_today
                then v_counters.maya_photos_used else 0 end;
  else
    v_used := case when v_counters.leo_week_start = v_week_start
                then v_counters.leo_photos_used else 0 end;
  end if;

  v_new_used := case when v_period = 'week' then v_week_used else v_used end;
  if v_new_used >= v_limit or (p_amount > 0 and v_new_used + p_amount > v_limit) then
    v_allowed  := false;
    v_warning  := 'LIMIT_100';
  else
    v_allowed  := true;
    v_new_used := v_new_used + p_amount;

    if p_amount > 0 then
      if p_resource = 'text_tokens' then
        update public.user_usage_counters
          set text_tokens_used = v_used + p_amount, text_period_start = v_month_start,
              text_week_used = v_week_used + p_amount, text_week_start = v_week_start,
              text_day_used = v_day_used + p_amount, text_day = v_today
          where user_id = p_user_id;
      elsif p_resource = 'maya_photo' then
        update public.user_usage_counters
          set maya_photos_used = v_new_used, maya_period_date = v_today
          where user_id = p_user_id;
      else
        update public.user_usage_counters
          set leo_photos_used = v_new_used, leo_week_start = v_week_start
          where user_id = p_user_id;
      end if;
    end if;
  end if;

  v_remaining := greatest(v_limit - v_new_used, 0);
  v_percent := case when v_limit > 0
                 then round((v_new_used::numeric / v_limit::numeric) * 100, 2)
                 else 100 end;

  if v_allowed then
    if v_new_used >= v_limit then
      v_warning := 'LIMIT_100';
    elsif v_percent >= 80 then
      v_warning := 'LIMIT_80';
    end if;
  end if;

  if v_warning is not null or not v_allowed then
    insert into public.usage_events (user_id, resource, event_type, usage_percent, used, limit_value, metadata)
    values (
      p_user_id, p_resource,
      case when not v_allowed then 'BLOCKED' else v_warning end,
      v_percent, v_new_used, v_limit,
      jsonb_build_object('amount', p_amount)
    );
  end if;

  return jsonb_build_object(
    'allowed',         v_allowed,
    'warning_trigger', v_warning,
    'resource',        p_resource,
    'tier',            v_tier,
    'used',            v_new_used,
    'limit',           v_limit,
    'remaining',       v_remaining,
    'percent',         v_percent,
    'resets_at',       v_resets_at,
    'period',          v_period
  );
end;
$$;

create or replace function public.get_usage_status()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id     uuid := auth.uid();
  v_today       date := (now() at time zone 'utc')::date;
  v_month_start date;
  v_resets_at   timestamptz;
  v_week_start  date := date_trunc('week',  (now() at time zone 'utc'))::date;
  v_tier        public.subscription_tier;
  v_c           public.user_usage_counters;
  v_text_limit  bigint;
  v_maya_limit  bigint;
  v_leo_limit   bigint;
  v_text_used   bigint;
  v_maya_used   bigint;
  v_leo_used    bigint;
  v_week_limit  bigint;
  v_week_used   bigint;
  v_day_used    bigint;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = 'P0001';
  end if;

  select tier into v_tier from public.profiles where id = v_user_id;
  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;

  if v_tier is null then
    return jsonb_build_object(
      'tier',        null,
      'text_tokens', public.build_usage_node(0, 0),
      'maya_photo',  public.build_usage_node(0, 0),
      'leo_photo',   public.build_usage_node(0, 0)
    );
  end if;

  select monthly_text_tokens, maya_photos_daily::bigint, leo_photos_weekly::bigint
  into v_text_limit, v_maya_limit, v_leo_limit
  from public.tier_limits where tier = v_tier;

  select period_start, resets_at into v_month_start, v_resets_at
  from public.usage_billing_month(v_user_id);

  insert into public.user_usage_counters (user_id) values (v_user_id)
    on conflict (user_id) do nothing;

  select * into v_c from public.user_usage_counters where user_id = v_user_id;

  v_text_used := case when v_c.text_period_start = v_month_start then v_c.text_tokens_used else 0 end;
  v_week_limit := public.usage_week_limit(coalesce(v_text_limit, 0));
  v_week_used := case when v_c.text_week_start = v_week_start then v_c.text_week_used else 0 end;
  v_day_used := case when v_c.text_day = v_today then v_c.text_day_used else 0 end;
  v_maya_used := case when v_c.maya_period_date = v_today then v_c.maya_photos_used else 0 end;
  v_leo_used  := case when v_c.leo_week_start = v_week_start then v_c.leo_photos_used else 0 end;

  return jsonb_build_object(
    'tier',        v_tier,
    'text_tokens', public.build_usage_node(v_text_used, coalesce(v_text_limit, 0))
      || jsonb_build_object('resets_at', v_resets_at),
    'text_week',   public.build_usage_node(v_week_used, v_week_limit)
      || jsonb_build_object('resets_at', (v_week_start + 7)::timestamp at time zone 'utc'),
    -- Today's even share: what was left this morning, over the days left in
    -- the week. Information only, nothing stops at it.
    'text_day',    public.build_usage_node(
        v_day_used,
        greatest(v_week_limit - (v_week_used - v_day_used), 0) / (v_week_start + 7 - v_today)
      ) || jsonb_build_object('resets_at', (v_today + 1)::timestamp at time zone 'utc'),
    'maya_photo',  public.build_usage_node(v_maya_used, coalesce(v_maya_limit, 0))
      || jsonb_build_object('resets_at', (v_today + 1)::timestamp at time zone 'utc'),
    'leo_photo',   public.build_usage_node(v_leo_used, coalesce(v_leo_limit, 0))
      || jsonb_build_object('resets_at', (v_week_start + 7)::timestamp at time zone 'utc')
  );
end;
$$;

create or replace function public.refund_usage(
  p_user_id  uuid,
  p_resource public.usage_resource,
  p_amount   integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today       date := (now() at time zone 'utc')::date;
  v_month_start date;
  v_week_start  date := date_trunc('week',  (now() at time zone 'utc'))::date;
begin
  if p_user_id is null or p_amount is null or p_amount <= 0 then
    return;
  end if;

  select period_start into v_month_start from public.usage_billing_month(p_user_id);

  insert into public.user_usage_counters (user_id) values (p_user_id)
    on conflict (user_id) do nothing;

  if p_resource = 'text_tokens' then
    update public.user_usage_counters
    set text_tokens_used = greatest(
      case when text_period_start = v_month_start then text_tokens_used else 0 end - p_amount,
      0
    ),
    text_period_start = v_month_start,
    text_week_used = greatest(
      case when text_week_start = v_week_start then text_week_used else 0 end - p_amount,
      0
    ),
    text_week_start = v_week_start,
    text_day_used = greatest(
      case when text_day = v_today then text_day_used else 0 end - p_amount,
      0
    ),
    text_day = v_today
    where user_id = p_user_id;
  elsif p_resource = 'maya_photo' then
    update public.user_usage_counters
    set maya_photos_used = greatest(
      case when maya_period_date = v_today then maya_photos_used else 0 end - p_amount,
      0
    ),
    maya_period_date = v_today
    where user_id = p_user_id;
  else
    update public.user_usage_counters
    set leo_photos_used = greatest(
      case when leo_week_start = v_week_start then leo_photos_used else 0 end - p_amount,
      0
    ),
    leo_week_start = v_week_start
    where user_id = p_user_id;
  end if;
end;
$$;

notify pgrst, 'reload schema';
