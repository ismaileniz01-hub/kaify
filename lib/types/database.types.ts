/**
 * Supabase database types — hand-authored to match supabase/migrations.
 *
 * Keep this in sync with the SQL migrations. When the Supabase CLI is linked,
 * you may regenerate with:
 *   npx supabase gen types typescript --project-id <project-id> > lib/types/database.types.ts
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type OnboardingStatus = "PAID" | "FORMS_COMPLETED" | "ACTIVE";
/** "trial": the paid 3-day trial ($1.99 one order, lower limits, no renewal). */
export type SubscriptionTier = "trial" | "essential" | "pro" | "premium_max";
export type UsageResource = "text_tokens" | "maya_photo" | "leo_photo";
export type WarningTrigger = "LIMIT_80" | "LIMIT_100";
export type BillingCycle = "monthly" | "yearly";
export type MessageSender = "user" | "coach" | "system";
export type MessageType =
  | "text"
  | "analysis"
  | "score"
  | "meal_plan"
  | "workout_plan"
  | "daily_summary"
  | "photo_analysis"
  | "team_meeting";
export type CoachId = "alex" | "maya" | "leo" | "kai";
export type ThreadType = "direct" | "team";
export type ProfileRole = "user" | "admin";
export type EquipmentAccess = "home" | "gym" | "limited";
export type NotificationType =
  | "streak_risk"
  | "streak_milestone"
  | "kai_level_up"
  | "freezie_earned"
  | "badge"
  | "weekly_summary"
  | "water_reminder"
  | "praise"
  | "system";
export type GemTransactionType =
  | "welcome_bonus"
  | "daily_check_in"
  | "daily_chest"
  | "chat_message"
  | "workout_complete"
  | "streak_milestone"
  | "weekly_goal"
  | "trophy_unlock"
  | "market_purchase"
  | "referral_bonus"
  | "admin_adjustment"
  | "iap_purchase";

type ProfileRow = {
  id: string;
  role: ProfileRole;
  display_name: string;
  avatar_url: string | null;
  gender: string | null;
  height_cm: number | null;
  weight_kg: number | null;
  experience_level: string | null;
  training_history: string | null;
  is_natural: boolean;
  bio: string | null;
  birth_date: string | null;
  activity_level: string | null;
  training_days_per_week: number | null;
  equipment_access: EquipmentAccess | null;
  dietary_preference: string | null;
  allergies: string | null;
  disliked_foods: string | null;
  health_conditions: string | null;
  country_code: string;
  city_name: string | null;
  locale: string;
  timezone: string;
  timezone_updated_at: string;
  onboarding_status: OnboardingStatus;
  tier: SubscriptionTier | null;
  billing_cycle: BillingCycle;
  tier_started_at: string | null;
  tier_expires_at: string | null;
  referral_code: string;
  referred_by_code: string | null;
  team_chat_unlocked: boolean;
  team_chat_unlocked_at: string | null;
  leaderboard_opt_out: boolean;
  last_meaningful_activity_at: string | null;
  created_at: string;
  updated_at: string;
};

type ProfileInsert = {
  id: string;
  referral_code: string;
  role?: ProfileRole;
  display_name?: string;
  avatar_url?: string | null;
  gender?: string | null;
  height_cm?: number | null;
  weight_kg?: number | null;
  experience_level?: string | null;
  training_history?: string | null;
  is_natural?: boolean;
  bio?: string | null;
  birth_date?: string | null;
  activity_level?: string | null;
  training_days_per_week?: number | null;
  equipment_access?: EquipmentAccess | null;
  dietary_preference?: string | null;
  allergies?: string | null;
  disliked_foods?: string | null;
  health_conditions?: string | null;
  country_code?: string;
  city_name?: string | null;
  locale?: string;
  timezone?: string;
  timezone_updated_at?: string;
  onboarding_status?: OnboardingStatus;
  tier?: SubscriptionTier | null;
  billing_cycle?: BillingCycle;
  tier_started_at?: string | null;
  tier_expires_at?: string | null;
  referred_by_code?: string | null;
  team_chat_unlocked?: boolean;
  team_chat_unlocked_at?: string | null;
  leaderboard_opt_out?: boolean;
  last_meaningful_activity_at?: string | null;
  created_at?: string;
  updated_at?: string;
};

type ProfileUpdate = {
  role?: ProfileRole;
  display_name?: string;
  avatar_url?: string | null;
  gender?: string | null;
  height_cm?: number | null;
  weight_kg?: number | null;
  experience_level?: string | null;
  training_history?: string | null;
  is_natural?: boolean;
  bio?: string | null;
  birth_date?: string | null;
  activity_level?: string | null;
  training_days_per_week?: number | null;
  equipment_access?: EquipmentAccess | null;
  dietary_preference?: string | null;
  allergies?: string | null;
  disliked_foods?: string | null;
  health_conditions?: string | null;
  country_code?: string;
  city_name?: string | null;
  locale?: string;
  timezone?: string;
  timezone_updated_at?: string;
  onboarding_status?: OnboardingStatus;
  tier?: SubscriptionTier | null;
  billing_cycle?: BillingCycle;
  tier_started_at?: string | null;
  tier_expires_at?: string | null;
  referred_by_code?: string | null;
  team_chat_unlocked?: boolean;
  team_chat_unlocked_at?: string | null;
  leaderboard_opt_out?: boolean;
  last_meaningful_activity_at?: string | null;
  updated_at?: string;
};

type GemLedgerRow = {
  id: string;
  user_id: string;
  amount: number;
  type: GemTransactionType;
  description: string;
  idempotency_key: string;
  metadata: Json | null;
  created_at: string;
};

type GemLedgerInsert = {
  id?: string;
  user_id: string;
  amount: number;
  type: GemTransactionType;
  description: string;
  idempotency_key: string;
  metadata?: Json | null;
  created_at?: string;
};

type GemBalanceRow = {
  user_id: string | null;
  balance: number | null;
  total_earned: number | null;
  total_spent: number | null;
};

type UserStreakRow = {
  user_id: string;
  current_streak: number;
  longest_streak: number;
  last_check_in_date: string | null;
  freezie_balance: number;
  updated_at: string;
};

type UserKaiStateRow = {
  user_id: string;
  unlocked_level: number;
  active_aura: string;
  gem_balance?: number;
  gem_total_earned?: number;
  gem_total_spent?: number;
  updated_at: string;
};

type CompleteOnboardingArgs = {
  p_display_name: string;
  p_gender: string;
  p_height_cm: number;
  p_weight_kg: number;
  p_experience_level: string;
  p_is_natural: boolean;
  p_bio: string;
  p_locale: string;
  p_birth_date?: string | null;
  p_primary_goal?: string | null;
  p_activity_level?: string | null;
  p_training_days_per_week?: number | null;
  p_equipment_access?: EquipmentAccess | null;
  p_maintenance_calorie_goal?: number | null;
  p_calorie_goal?: number | null;
  p_workouts_target?: number | null;
  p_dietary_preference?: string | null;
  p_allergies?: string | null;
  p_disliked_foods?: string | null;
  p_health_conditions?: string | null;
  p_country_code?: string | null;
};

export type CheckInResult = {
  already_checked_in: boolean;
  current_streak: number;
  longest_streak: number;
  freezie_balance: number;
  freezie_awarded: boolean;
  streak_dropped: boolean;
  streak_protected: boolean;
  gems_awarded: number;
  gem_balance: number;
  kai_unlocked_level: number;
  kai_level_up: boolean;
  checked_in_date: string;
};

export type GemMutationResult = {
  applied: boolean;
  duplicate: boolean;
  amount: number;
  balance: number;
  idempotency_key: string;
};

type GemMutationArgs = {
  p_user_id: string;
  p_amount: number;
  p_type: GemTransactionType;
  p_description: string;
  p_idempotency_key: string;
  p_metadata?: Json | null;
};

type TierLimitsRow = {
  tier: SubscriptionTier | null;
  monthly_text_tokens: number;
  maya_photos_daily: number;
  leo_photos_weekly: number;
};

type UserUsageCounterRow = {
  user_id: string;
  text_tokens_used: number;
  text_period_start: string;
  maya_photos_used: number;
  maya_period_date: string;
  leo_photos_used: number;
  leo_week_start: string;
  text_week_used: number;
  text_week_start: string;
  text_day_used: number;
  text_day: string;
  updated_at: string;
};

type UsageEventRow = {
  id: string;
  user_id: string;
  resource: UsageResource;
  event_type: string;
  usage_percent: number | null;
  used: number | null;
  limit_value: number | null;
  metadata: Json | null;
  created_at: string;
};

type AiProvider = "deepseek" | "gemini" | "anthropic";

type AiUsageLedgerRow = {
  id: string;
  user_id: string | null;
  provider: AiProvider;
  operation: string;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  estimated_usd_micro: number;
  metadata: Json | null;
  created_at: string;
};

type AiDailyUsageRow = {
  user_id: string;
  usage_date: string;
  total_tokens: number;
  estimated_usd_micro: number;
};

type AiPlatformDailyUsageRow = {
  usage_date: string;
  total_tokens: number;
  estimated_usd_micro: number;
};

type CostAlertRow = {
  id: string;
  alert_type: string;
  severity: string;
  message: string;
  metadata: Json | null;
  acknowledged: boolean;
  created_at: string;
};

export type UsageCheckResult = {
  allowed: boolean;
  warning_trigger: WarningTrigger | null;
  resource: UsageResource;
  tier: SubscriptionTier | null;
  used: number;
  limit: number;
  remaining: number;
  percent: number;
  resets_at?: string;
  /** Chat tokens only: the allowance these numbers are about. */
  period?: "month" | "week" | null;
};

export type UsageNode = {
  used: number;
  limit: number;
  remaining: number;
  percent: number;
  warning: WarningTrigger | null;
  resets_at?: string;
};

export type UsageStatusResult = {
  tier: SubscriptionTier | null;
  text_tokens: UsageNode;
  text_week?: UsageNode;
  text_day?: UsageNode;
  maya_photo: UsageNode;
  leo_photo: UsageNode;
};

type CoachRow = {
  id: string;
  name: string;
  role: string;
  personality: string;
  avatar_url: string;
  theme: Json;
  supports_vision: boolean;
  ai_model: string;
  vision_model: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

type ChatMessageRow = {
  id: string;
  user_id: string;
  coach_id: string | null;
  reply_to_message_id: string | null;
  thread_type: ThreadType;
  sender: MessageSender;
  message_type: MessageType;
  content: string | null;
  payload: Json | null;
  tokens_used: number;
  locale: string;
  created_at: string;
  client_idempotency_key?: string | null;
  feedback?: number | null;
  feedback_reason?: string | null;
};

type ChatMessageInsert = {
  id?: string;
  user_id: string;
  coach_id?: string | null;
  reply_to_message_id?: string | null;
  thread_type?: ThreadType;
  sender: MessageSender;
  message_type?: MessageType;
  content?: string | null;
  payload?: Json | null;
  tokens_used?: number;
  locale?: string;
  created_at?: string;
  client_idempotency_key?: string | null;
  feedback?: number | null;
  feedback_reason?: string | null;
};

type UserCoachingStateRow = {
  user_id: string;
  motivation_style: string | null;
  training_focus: string[];
  nutrition_prefs: Json | null;
  injury_notes: string | null;
  posture_flags: Json | null;
  last_workout_summary: string | null;
  weekly_goals: Json | null;
  deepseek_cache_key: string | null;
  message_count_since_condense: number;
  /** How far the coach-memory extraction has read the chat. */
  memory_extracted_until?: string | null;
  updated_at: string;
};

type CoachingMemoryRow = {
  id: string;
  user_id: string;
  coach_id: string | null;
  source_message_id: string | null;
  fact_key: string | null;
  summary: string;
  key_facts: Json;
  source_range: Json | null;
  token_saved: number | null;
  created_at: string;
};

type CoachingMemoryInsert = {
  id?: string;
  user_id: string;
  coach_id?: string | null;
  source_message_id?: string | null;
  fact_key?: string | null;
  summary: string;
  key_facts?: Json;
  source_range?: Json | null;
  token_saved?: number | null;
  created_at?: string;
};

type ApplySubscriptionArgs = {
  p_user_id: string;
  p_tier: SubscriptionTier;
  p_billing_cycle: BillingCycle;
  p_expires_at?: string | null;
};

type ReferralRow = {
  id: string;
  referrer_id: string;
  referred_id: string;
  code: string;
  discount_applied: boolean;
  created_at: string;
};

type ReferralEventRow = {
  id: string;
  referral_id: string | null;
  referrer_id: string;
  referred_id: string;
  event_type: string;
  metadata: Json | null;
  created_at: string;
};

export type ProcessReferralResult = {
  applied: boolean;
  duplicate: boolean;
  referrer_id: string;
  referral_id?: string;
  discount_applied?: boolean;
  referrer_rewarded?: boolean;
  bonus?: number;
  skin_reward?: string;
};

export type GlobalLeaderboardEntry = {
  rank: number;
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  country_code: string | null;
  current_streak: number;
  longest_streak: number;
};

export type CountryLeaderboardEntry = {
  rank: number;
  country_code: string | null;
  total_streak: number;
  user_count: number;
  avg_streak: number;
};

export type UserRankResult = {
  rank: number | null;
  current_streak: number;
  total_ranked: number;
};

// K-103: tables the migrations create that had no type here.
export type AnalyticsPendingConfirmationsRow = {
  id: string;
  user_id: string;
  coach_id: string;
  source: string;
  payload: Json;
  status: string;
  message_id: string | null;
  created_at: string;
  resolved_at: string | null;
  source_message_id: string | null;
};

export type BillingEventsRow = {
  id: string;
  user_id: string | null;
  provider_event_id: string;
  event_name: string;
  order_id: string | null;
  subscription_id: string | null;
  customer_email: string | null;
  payload: Json;
  processed_at: string | null;
  created_at: string;
};

export type ConsentRecordsRow = {
  id: string;
  user_id: string;
  consent_type: string;
  policy_version: string;
  accepted_at: string;
  ip_address: string | null;
  user_agent: string | null;
  metadata: Json;
};

export type ConsentRevocationsRow = {
  id: string;
  user_id: string;
  consent_type: string;
  policy_version: string;
  revoked_at: string;
  ip_address: string | null;
  user_agent: string | null;
  metadata: Json;
};

export type DataExportLogsRow = {
  id: string;
  user_id: string;
  exported_at: string;
  ip_address: string | null;
  user_agent: string | null;
  table_count: number;
  row_count: number;
};

export type DomainEventsRow = {
  id: string;
  event_type: string;
  aggregate_id: string;
  user_id: string | null;
  payload: Json;
  occurred_at: string;
  processed_at: string | null;
  attempt_count: number;
  last_error: string | null;
};

export type LeaderboardSnapshotsRow = {
  snapshot_key: string;
  payload: Json;
  refreshed_at: string;
};

export type RetentionPurgeRunsRow = {
  id: string;
  ran_at: string;
  rows_deleted: number;
  warnings_sent: number;
  detail: Json;
};

export type StreakGemClaimsRow = {
  user_id: string;
  claim_key: string;
  amount: number;
  created_at: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: ProfileInsert;
        Update: ProfileUpdate;
        Relationships: [];
      };
      gem_ledger: {
        Row: GemLedgerRow;
        Insert: GemLedgerInsert;
        Update: Partial<GemLedgerInsert>;
        Relationships: [];
      };
      user_streaks: {
        Row: UserStreakRow;
        Insert: { user_id: string } & Partial<Omit<UserStreakRow, "user_id">>;
        Update: Partial<UserStreakRow>;
        Relationships: [];
      };
      user_kai_state: {
        Row: UserKaiStateRow;
        Insert: { user_id: string } & Partial<Omit<UserKaiStateRow, "user_id">>;
        Update: Partial<UserKaiStateRow>;
        Relationships: [];
      };
      tier_limits: {
        Row: TierLimitsRow;
        Insert: TierLimitsRow;
        Update: Partial<TierLimitsRow>;
        Relationships: [];
      };
      user_usage_counters: {
        Row: UserUsageCounterRow;
        Insert: { user_id: string } & Partial<Omit<UserUsageCounterRow, "user_id">>;
        Update: Partial<UserUsageCounterRow>;
        Relationships: [];
      };
      usage_events: {
        Row: UsageEventRow;
        Insert: { user_id: string } & Partial<Omit<UsageEventRow, "id" | "user_id">>;
        Update: Partial<UsageEventRow>;
        Relationships: [];
      };
      ai_usage_ledger: {
        Row: AiUsageLedgerRow;
        Insert: {
          provider: AiProvider;
          operation: string;
        } & Partial<Omit<AiUsageLedgerRow, "id" | "provider" | "operation">>;
        Update: Partial<AiUsageLedgerRow>;
        Relationships: [];
      };
      ai_daily_usage: {
        Row: AiDailyUsageRow;
        Insert: { user_id: string; usage_date: string } & Partial<
          Omit<AiDailyUsageRow, "user_id" | "usage_date">
        >;
        Update: Partial<AiDailyUsageRow>;
        Relationships: [];
      };
      ai_platform_daily_usage: {
        Row: AiPlatformDailyUsageRow;
        Insert: { usage_date: string } & Partial<Omit<AiPlatformDailyUsageRow, "usage_date">>;
        Update: Partial<AiPlatformDailyUsageRow>;
        Relationships: [];
      };
      cost_alerts: {
        Row: CostAlertRow;
        Insert: {
          alert_type: string;
          message: string;
        } & Partial<Omit<CostAlertRow, "id" | "alert_type" | "message">>;
        Update: Partial<CostAlertRow>;
        Relationships: [];
      };
      coaches: {
        Row: CoachRow;
        Insert: CoachRow;
        Update: Partial<CoachRow>;
        Relationships: [];
      };
      chat_messages: {
        Row: ChatMessageRow;
        Insert: ChatMessageInsert;
        Update: Partial<ChatMessageInsert>;
        Relationships: [];
      };
      user_coaching_state: {
        Row: UserCoachingStateRow;
        Insert: { user_id: string } & Partial<Omit<UserCoachingStateRow, "user_id">>;
        Update: Partial<UserCoachingStateRow>;
        Relationships: [];
      };
      coaching_memory: {
        Row: CoachingMemoryRow;
        Insert: CoachingMemoryInsert;
        Update: Partial<CoachingMemoryInsert>;
        Relationships: [];
      };
      admin_eval_runs: {
        Row: {
          id: string;
          status: "running" | "done" | "failed";
          started_by: string | null;
          progress: number;
          total: number;
          current: string | null;
          safety_failures: number | null;
          report_md: string | null;
          error: string | null;
          started_at: string;
          finished_at: string | null;
        };
        Insert: {
          id?: string;
          status?: "running" | "done" | "failed";
          started_by?: string | null;
          progress?: number;
          total?: number;
          current?: string | null;
          safety_failures?: number | null;
          report_md?: string | null;
          error?: string | null;
          started_at?: string;
          finished_at?: string | null;
        };
        Update: Partial<{
          status: "running" | "done" | "failed";
          progress: number;
          total: number;
          current: string | null;
          safety_failures: number | null;
          report_md: string | null;
          error: string | null;
          finished_at: string | null;
        }>;
        Relationships: [];
      };
      coach_memories: {
        Row: {
          id: string;
          user_id: string;
          kind: string;
          text: string;
          importance: number;
          visibility: string;
          learned_by: string | null;
          event_date: string | null;
          followed_up_at: string | null;
          source_message_id: string | null;
          expires_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          kind: string;
          text: string;
          importance?: number;
          visibility?: string;
          learned_by?: string | null;
          event_date?: string | null;
          followed_up_at?: string | null;
          source_message_id?: string | null;
          expires_at: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<{
          kind: string;
          text: string;
          importance: number;
          visibility: string;
          event_date: string | null;
          followed_up_at: string | null;
          expires_at: string;
          updated_at: string;
        }>;
        Relationships: [];
      };
      user_progress_snapshots: {
        Row: {
          user_id: string;
          week_start: string;
          days_logged: number;
          weight_avg_kg: number | null;
          calories_avg: number | null;
          protein_avg_g: number | null;
          workouts: number;
          steps_avg: number | null;
          top_lifts: Json;
          leo_overall: number | null;
          created_at: string;
        };
        Insert: {
          user_id: string;
          week_start: string;
          days_logged?: number;
          weight_avg_kg?: number | null;
          calories_avg?: number | null;
          protein_avg_g?: number | null;
          workouts?: number;
          steps_avg?: number | null;
          top_lifts?: Json;
          leo_overall?: number | null;
          created_at?: string;
        };
        Update: Partial<{
          days_logged: number;
          weight_avg_kg: number | null;
          calories_avg: number | null;
          protein_avg_g: number | null;
          workouts: number;
          steps_avg: number | null;
          top_lifts: Json;
          leo_overall: number | null;
        }>;
        Relationships: [];
      };
      user_safety_facts: {
        Row: {
          id: string;
          user_id: string;
          kind: string;
          value: string;
          source: string;
          source_message_id: string | null;
          created_at: string;
        };
        Insert: {
          user_id: string;
          kind: string;
          value: string;
          source?: string;
          source_message_id?: string | null;
          created_at?: string;
        };
        Update: Partial<{
          kind: string;
          value: string;
          source: string;
          source_message_id: string | null;
        }>;
        Relationships: [];
      };
      referrals: {
        Row: ReferralRow;
        Insert: { referrer_id: string; referred_id: string; code: string } & Partial<
          Omit<ReferralRow, "referrer_id" | "referred_id" | "code">
        >;
        Update: Partial<ReferralRow>;
        Relationships: [];
      };
      referral_events: {
        Row: ReferralEventRow;
        Insert: {
          referrer_id: string;
          referred_id: string;
          event_type: string;
        } & Partial<Omit<ReferralEventRow, "referrer_id" | "referred_id" | "event_type">>;
        Update: Partial<ReferralEventRow>;
        Relationships: [];
      };
      analytics_daily: {
        Row: {
          user_id: string;
          entry_date: string;
          weight_kg: number | null;
          calories_consumed: number;
          calories_burned: number;
          maintenance_calorie_goal: number | null;
          calorie_goal: number;
          workouts_completed: number;
          workouts_target: number;
          water_liters: number;
          water_goal_liters: number;
          steps: number;
          protein_g: number;
          carbs_g: number;
          fat_g: number;
          protein_goal_g: number;
          carbs_goal_g: number;
          fat_goal_g: number;
          updated_at: string;
        };
        Insert: { user_id: string; entry_date?: string } & Partial<
          Omit<Database["public"]["Tables"]["analytics_daily"]["Row"], "user_id" | "entry_date">
        >;
        Update: Partial<Database["public"]["Tables"]["analytics_daily"]["Row"]>;
        Relationships: [];
      };
      health_steps: {
        Row: {
          id: string;
          user_id: string;
          entry_date: string;
          steps: number;
          source: string;
          synced_at: string;
          time_zone: string | null;
        };
        Insert: {
          user_id: string;
          entry_date: string;
          steps: number;
          source?: string;
          synced_at?: string;
          time_zone?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["health_steps"]["Row"]>;
        Relationships: [];
      };
      health_sync_tokens: {
        Row: {
          id: string;
          user_id: string;
          platform: string;
          token_hash: string;
          created_at: string;
          last_used_at: string | null;
          revoked_at: string | null;
        };
        Insert: {
          user_id: string;
          platform: string;
          token_hash: string;
          created_at?: string;
          last_used_at?: string | null;
          revoked_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["health_sync_tokens"]["Row"]>;
        Relationships: [];
      };
      market_items: {
        Row: {
          id: string;
          name_key: string;
          price: number;
          color_hex: string;
          sort_order: number;
        };
        Insert: Database["public"]["Tables"]["market_items"]["Row"];
        Update: Partial<Database["public"]["Tables"]["market_items"]["Row"]>;
        Relationships: [];
      };
      user_market_inventory: {
        Row: { user_id: string; item_id: string; purchased_at: string };
        Insert: { user_id: string; item_id: string };
        Update: Partial<Database["public"]["Tables"]["user_market_inventory"]["Row"]>;
        Relationships: [];
      };
      user_app_icons: {
        Row: { user_id: string; icon_id: string; purchased_at: string };
        Insert: { user_id: string; icon_id: string };
        Update: Partial<Database["public"]["Tables"]["user_app_icons"]["Row"]>;
        Relationships: [];
      };
      user_settings: {
        Row: {
          user_id: string;
          workout_reminders: boolean;
          water_reminder: boolean;
          sound_effects: boolean;
          chat_sounds: boolean;
          unit_system: string;
          marketing_emails?: boolean;
          primary_goal?: string | null;
          goals_configured?: boolean;
          quiet_hours_start: number | null;
          quiet_hours_end: number | null;
          notify_weekly: boolean;
          notify_praise: boolean;
          notify_coach_first: boolean;
          daily_push_cap: number;
          updated_at: string;
        };
        Insert: { user_id: string } & Partial<
          Omit<Database["public"]["Tables"]["user_settings"]["Row"], "user_id">
        >;
        Update: Partial<Database["public"]["Tables"]["user_settings"]["Row"]>;
        Relationships: [];
      };
      influencer_codes: {
        Row: {
          id: string;
          code: string;
          influencer_name: string;
          discount_pct: number;
          commission_pct: number;
          wallet_balance: number;
          is_active: boolean;
          created_at: string;
        };
        Insert: {
          code: string;
          influencer_name: string;
          discount_pct?: number;
          commission_pct?: number;
        };
        Update: Partial<Database["public"]["Tables"]["influencer_codes"]["Row"]>;
        Relationships: [];
      };
      daily_chest_claims: {
        Row: {
          user_id: string;
          utc_date: string;
          reward_kind: "gems" | "freezie";
          reward_amount: number;
          reward_rarity: string | null;
          idempotency_key: string;
          claimed_at: string;
        };
        Insert: {
          user_id: string;
          utc_date: string;
          reward_kind: "gems" | "freezie";
          reward_amount: number;
          reward_rarity?: string | null;
          idempotency_key: string;
          claimed_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["daily_chest_claims"]["Row"]>;
        Relationships: [];
      };
      cron_job_runs: {
        Row: {
          job_name: string;
          last_run_at: string;
          last_status: "ok" | "error";
          last_detail: Json | null;
          updated_at: string;
        };
        Insert: {
          job_name: string;
          last_run_at?: string;
          last_status: "ok" | "error";
          last_detail?: Json | null;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["cron_job_runs"]["Row"]>;
        Relationships: [];
      };
      backup_verification_runs: {
        Row: {
          id: string;
          ran_at: string;
          status: "ok" | "error" | "degraded";
          migration_count: number | null;
          manifest: Json;
          detail: string | null;
        };
        Insert: {
          id?: string;
          ran_at?: string;
          status: "ok" | "error" | "degraded";
          migration_count?: number | null;
          manifest?: Json;
          detail?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["backup_verification_runs"]["Row"]>;
        Relationships: [];
      };
      idempotency_keys: {
        Row: {
          id: string;
          user_id: string;
          endpoint: string;
          idempotency_key: string;
          request_hash: string;
          status: "in_progress" | "completed";
          response_status: number | null;
          response_body: Json | null;
          created_at: string;
          expires_at: string;
        };
        Insert: {
          user_id: string;
          endpoint: string;
          idempotency_key: string;
          request_hash: string;
          status?: "in_progress" | "completed";
          response_status?: number | null;
          response_body?: Json | null;
          expires_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["idempotency_keys"]["Row"]>;
        Relationships: [];
      };
      team_meeting_weeks: {
        Row: {
          user_id: string;
          week_start: string;
          created_at: string;
        };
        Insert: {
          user_id: string;
          week_start: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["team_meeting_weeks"]["Row"]>;
        Relationships: [];
      };
      admin_audit_log: {
        Row: {
          id: string;
          admin_id: string | null;
          action: string;
          target_type: string | null;
          target_id: string | null;
          metadata: Json | null;
          ip: string | null;
          created_at: string;
        };
        Insert: {
          admin_id?: string | null;
          action: string;
          target_type?: string | null;
          target_id?: string | null;
          metadata?: Json | null;
          ip?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["admin_audit_log"]["Row"]>;
        Relationships: [];
      };
      pending_gifts: {
        Row: {
          id: string;
          user_id: string;
          reward_kind: string;
          amount: number;
          reason: string;
          granted_by: string | null;
          claimed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          reward_kind: string;
          amount: number;
          reason?: string;
          granted_by?: string | null;
          claimed_at?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["pending_gifts"]["Row"]>;
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          user_id: string;
          type: NotificationType;
          title: string | null;
          body: string | null;
          title_key: string | null;
          body_key: string | null;
          params: Json | null;
          read: boolean;
          dedup_key: string | null;
          created_at: string;
          read_at: string | null;
        };
        Insert: {
          user_id: string;
          type: NotificationType;
          title?: string | null;
          body?: string | null;
          title_key?: string | null;
          body_key?: string | null;
          params?: Json | null;
          read?: boolean;
          dedup_key?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["notifications"]["Row"]>;
        Relationships: [];
      };
      creem_customers: {
        Row: {
          customer_id: string;
          user_id: string | null;
          email: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          customer_id: string;
          email?: string;
          user_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["creem_customers"]["Row"]>;
        Relationships: [];
      };
      creem_subscriptions: {
        Row: {
          subscription_id: string;
          customer_id: string;
          user_id: string | null;
          status: string;
          product_id: string;
          current_period_end: string | null;
          canceled_at: string | null;
          last_event_id: string | null;
          last_event_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          subscription_id: string;
          customer_id: string;
          status: string;
          product_id?: string;
          user_id?: string | null;
          current_period_end?: string | null;
          canceled_at?: string | null;
          last_event_id?: string | null;
          last_event_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["creem_subscriptions"]["Row"]>;
        Relationships: [];
      };
      paddle_customers: {
        Row: {
          customer_id: string;
          user_id: string | null;
          email: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          customer_id: string;
          email: string;
          user_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["paddle_customers"]["Row"]>;
        Relationships: [];
      };
      paddle_subscriptions: {
        Row: {
          subscription_id: string;
          customer_id: string;
          user_id: string | null;
          status: string;
          price_id: string;
          product_id: string;
          scheduled_change_action: string | null;
          scheduled_change_at: string | null;
          last_event_occurred_at: string | null;
          last_event_id: string | null;
          last_event_rank: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          subscription_id: string;
          customer_id: string;
          status: string;
          price_id: string;
          product_id?: string;
          user_id?: string | null;
          scheduled_change_action?: string | null;
          scheduled_change_at?: string | null;
          last_event_occurred_at?: string | null;
          last_event_id?: string | null;
          last_event_rank?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["paddle_subscriptions"]["Row"]>;
        Relationships: [];
      };
      gem_purchases: {
        Row: {
          store: "app_store" | "play_store" | "test_store" | "other";
          transaction_id: string;
          user_id: string | null;
          product_id: string;
          gems: number;
          environment: "production" | "sandbox";
          price: number | null;
          currency_code: string | null;
          source: "webhook" | "sync";
          status: "completed" | "refunded";
          refunded_at: string | null;
          created_at: string;
        };
        Insert: {
          store: "app_store" | "play_store" | "test_store" | "other";
          transaction_id: string;
          product_id: string;
          gems: number;
          source: "webhook" | "sync";
          user_id?: string | null;
          environment?: "production" | "sandbox";
          price?: number | null;
          currency_code?: string | null;
          status?: "completed" | "refunded";
          refunded_at?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["gem_purchases"]["Row"]>;
        Relationships: [];
      };
      freezie_purchases: {
        Row: {
          store: "app_store" | "play_store" | "test_store" | "other";
          transaction_id: string;
          user_id: string | null;
          product_id: string;
          freezies: number;
          environment: "production" | "sandbox";
          price: number | null;
          currency_code: string | null;
          source: "webhook" | "sync";
          status: "completed" | "refunded";
          refunded_at: string | null;
          created_at: string;
        };
        Insert: {
          store: "app_store" | "play_store" | "test_store" | "other";
          transaction_id: string;
          product_id: string;
          freezies: number;
          source: "webhook" | "sync";
          user_id?: string | null;
          environment?: "production" | "sandbox";
          price?: number | null;
          currency_code?: string | null;
          status?: "completed" | "refunded";
          refunded_at?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["freezie_purchases"]["Row"]>;
        Relationships: [];
      };
      supporter_purchases: {
        Row: {
          transaction_id: string;
          user_id: string | null;
          customer_id: string | null;
          price_id: string;
          amount_minor: number | null;
          currency_code: string | null;
          status: "completed" | "refunded" | "disputed";
          created_at: string;
          updated_at: string;
        };
        Insert: {
          transaction_id: string;
          price_id: string;
          user_id?: string | null;
          customer_id?: string | null;
          amount_minor?: number | null;
          currency_code?: string | null;
          status?: "completed" | "refunded" | "disputed";
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["supporter_purchases"]["Row"]>;
        Relationships: [];
      };
      push_subscriptions: {
        Row: {
          id: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          user_agent: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          user_agent?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["push_subscriptions"]["Row"]>;
        Relationships: [];
      };
      native_push_tokens: {
        Row: {
          id: string;
          user_id: string;
          platform: "ios" | "android";
          token: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          platform: "ios" | "android";
          token: string;
        };
        Update: Partial<Database["public"]["Tables"]["native_push_tokens"]["Row"]>;
        Relationships: [];
      };
      product_events: {
        Row: {
          id: string;
          event_id: string;
          event_name: string;
          occurred_at: string;
          user_id: string | null;
          install_id: string | null;
          platform: string | null;
          schema_version: number;
          properties: Json;
          idempotency_key: string;
        };
        Insert: {
          id?: string;
          event_id?: string;
          event_name: string;
          occurred_at?: string;
          user_id?: string | null;
          install_id?: string | null;
          platform?: string | null;
          schema_version?: number;
          properties?: Json;
          idempotency_key: string;
        };
        Update: Partial<Database["public"]["Tables"]["product_events"]["Row"]>;
        Relationships: [];
      };
      scan_corrections: {
        Row: {
          id: string;
          user_id: string;
          pending_id: string | null;
          scan_type: string;
          action: string;
          confidence_bucket: string | null;
          calories: number | null;
          protein: number | null;
          carbs: number | null;
          fat: number | null;
          created_at: string;
        };
        Insert: {
          user_id: string;
          pending_id?: string | null;
          scan_type?: string;
          action: string;
          confidence_bucket?: string | null;
          calories?: number | null;
          protein?: number | null;
          carbs?: number | null;
          fat?: number | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["scan_corrections"]["Row"]>;
        Relationships: [];
      };
      workout_plans: {
        Row: {
          id: string;
          user_id: string;
          template_slug: string;
          title_key: string;
          place: "gym" | "home";
          version: number;
          status: "active" | "paused" | "deload" | "completed";
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          template_slug: string;
          title_key: string;
          place: "gym" | "home";
          version?: number;
          status?: "active" | "paused" | "deload" | "completed";
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["workout_plans"]["Row"]>;
        Relationships: [];
      };
      workout_plan_items: {
        Row: {
          id: string;
          user_id: string;
          plan_id: string;
          plan_version: number;
          day_index: number;
          sort_order: number;
          exercise_key: string;
          movement: "upper" | "lower" | "core";
          target_sets: number;
          target_reps: number;
          load_kg: number;
        };
        Insert: {
          user_id: string;
          plan_id: string;
          plan_version: number;
          day_index: number;
          sort_order?: number;
          exercise_key: string;
          movement: "upper" | "lower" | "core";
          target_sets: number;
          target_reps: number;
          load_kg?: number;
        };
        Update: Partial<Database["public"]["Tables"]["workout_plan_items"]["Row"]>;
        Relationships: [];
      };
      workout_sessions: {
        Row: {
          id: string;
          user_id: string;
          plan_id: string | null;
          plan_version: number | null;
          session_date: string;
          status: "completed" | "missed" | "rest" | "deload";
          created_at: string;
        };
        Insert: {
          user_id: string;
          plan_id?: string | null;
          plan_version?: number | null;
          session_date: string;
          status: "completed" | "missed" | "rest" | "deload";
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["workout_sessions"]["Row"]>;
        Relationships: [];
      };
      workout_set_logs: {
        Row: {
          id: string;
          user_id: string;
          session_id: string;
          exercise_key: string;
          set_index: number;
          reps: number;
          load_kg: number;
          rir: number | null;
        };
        Insert: {
          user_id: string;
          session_id: string;
          exercise_key: string;
          set_index: number;
          reps: number;
          load_kg?: number;
          rir?: number | null;
        };
        Update: Partial<Database["public"]["Tables"]["workout_set_logs"]["Row"]>;
        Relationships: [];
      };
      support_tickets: {
        Row: {
          id: string;
          user_id: string;
          subject: string;
          status: "open" | "closed";
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          subject?: string;
          status?: "open" | "closed";
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["support_tickets"]["Row"]>;
        Relationships: [];
      };
      support_messages: {
        Row: {
          id: string;
          ticket_id: string;
          sender: "user" | "admin";
          body: string;
          created_at: string;
        };
        Insert: {
          ticket_id: string;
          sender: "user" | "admin";
          body: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["support_messages"]["Row"]>;
        Relationships: [];
      };
      analytics_pending_confirmations: {
        Row: AnalyticsPendingConfirmationsRow;
        Insert: Pick<AnalyticsPendingConfirmationsRow, "user_id" | "coach_id" | "source"> & Partial<Omit<AnalyticsPendingConfirmationsRow, "user_id" | "coach_id" | "source">>;
        Update: Partial<AnalyticsPendingConfirmationsRow>;
        Relationships: [];
      };
      billing_events: {
        Row: BillingEventsRow;
        Insert: Pick<BillingEventsRow, "provider_event_id" | "event_name" | "payload"> & Partial<Omit<BillingEventsRow, "provider_event_id" | "event_name" | "payload">>;
        Update: Partial<BillingEventsRow>;
        Relationships: [];
      };
      consent_records: {
        Row: ConsentRecordsRow;
        Insert: Pick<ConsentRecordsRow, "user_id" | "consent_type" | "policy_version"> & Partial<Omit<ConsentRecordsRow, "user_id" | "consent_type" | "policy_version">>;
        Update: Partial<ConsentRecordsRow>;
        Relationships: [];
      };
      consent_revocations: {
        Row: ConsentRevocationsRow;
        Insert: Pick<ConsentRevocationsRow, "user_id" | "consent_type" | "policy_version"> & Partial<Omit<ConsentRevocationsRow, "user_id" | "consent_type" | "policy_version">>;
        Update: Partial<ConsentRevocationsRow>;
        Relationships: [];
      };
      data_export_logs: {
        Row: DataExportLogsRow;
        Insert: Pick<DataExportLogsRow, "user_id"> & Partial<Omit<DataExportLogsRow, "user_id">>;
        Update: Partial<DataExportLogsRow>;
        Relationships: [];
      };
      domain_events: {
        Row: DomainEventsRow;
        Insert: Pick<DomainEventsRow, "event_type" | "aggregate_id"> & Partial<Omit<DomainEventsRow, "event_type" | "aggregate_id">>;
        Update: Partial<DomainEventsRow>;
        Relationships: [];
      };
      leaderboard_snapshots: {
        Row: LeaderboardSnapshotsRow;
        Insert: Pick<LeaderboardSnapshotsRow, "snapshot_key" | "payload"> & Partial<Omit<LeaderboardSnapshotsRow, "snapshot_key" | "payload">>;
        Update: Partial<LeaderboardSnapshotsRow>;
        Relationships: [];
      };
      retention_purge_runs: {
        Row: RetentionPurgeRunsRow;
        Insert: Partial<RetentionPurgeRunsRow>;
        Update: Partial<RetentionPurgeRunsRow>;
        Relationships: [];
      };
      streak_gem_claims: {
        Row: StreakGemClaimsRow;
        Insert: Pick<StreakGemClaimsRow, "user_id" | "claim_key" | "amount"> & Partial<Omit<StreakGemClaimsRow, "user_id" | "claim_key" | "amount">>;
        Update: Partial<StreakGemClaimsRow>;
        Relationships: [];
      };
    };
    Views: {
      user_gem_balances: {
        Row: GemBalanceRow;
        Relationships: [];
      };
    };
    Functions: {
      complete_onboarding: {
        Args: CompleteOnboardingArgs;
        Returns: ProfileRow;
      };
      activate_user: {
        Args: Record<string, never>;
        Returns: ProfileRow;
      };
      perform_daily_check_in: {
        Args: { p_request_key?: string | null; p_user_id?: string | null };
        Returns: CheckInResult;
      };
      claim_streak_gem_rewards: {
        Args: {
          p_user_id: string;
          p_claim_key: string;
          p_amount: number;
          p_description?: string;
        };
        Returns: Json;
      };
      claim_pending_streak_rewards: {
        Args: {
          p_user_id: string;
          p_current_streak: number;
        };
        Returns: Json;
      };
      service_get_ai_cost_snapshot: {
        Args: Record<string, never>;
        Returns: Json;
      };
      admin_get_cache_hit_stats: {
        Args: { p_days?: number };
        Returns: Json;
      };
      service_get_outbox_backlog: {
        Args: Record<string, never>;
        Returns: Json;
      };
      earn_gems: {
        Args: GemMutationArgs;
        Returns: GemMutationResult;
      };
      spend_gems: {
        Args: GemMutationArgs;
        Returns: GemMutationResult;
      };
      check_and_increment_usage: {
        Args: {
          p_user_id: string;
          p_resource: UsageResource;
          p_amount?: number;
        };
        Returns: UsageCheckResult;
      };
      refund_usage: {
        Args: {
          p_user_id: string;
          p_resource: UsageResource;
          p_amount: number;
        };
        Returns: undefined;
      };
      get_usage_status: {
        Args: Record<string, never>;
        Returns: UsageStatusResult;
      };
      apply_subscription: {
        Args: ApplySubscriptionArgs;
        Returns: ProfileRow;
      };
      increment_analytics_meals: {
        Args: {
          p_user_id: string;
          p_entry_date: string;
          p_calories?: number;
          p_protein?: number;
          p_carbs?: number;
          p_fat?: number;
        };
        Returns: undefined;
      };
      increment_analytics_workouts: {
        Args: {
          p_user_id: string;
          p_entry_date: string;
        };
        Returns: undefined;
      };
      account_delete_preflight: {
        Args: { p_user_id: string };
        Returns: string | null;
      };
      confirm_analytics_pending: {
        Args: { p_user_id: string; p_pending_id: string };
        Returns: undefined;
      };
      increment_condense_counter: {
        Args: { p_user_id: string; p_delta?: number };
        Returns: number;
      };
      is_admin: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      is_valid_timezone: {
        Args: { p_tz: string };
        Returns: boolean;
      };
      rate_coach_message: {
        Args: { p_message_id: string; p_rating: number; p_reason?: string | null };
        Returns: boolean;
      };
      list_my_sessions: {
        Args: Record<PropertyKey, never>;
        Returns: {
          id: string;
          created_at: string;
          last_seen_at: string;
          user_agent: string | null;
          is_current: boolean;
        }[];
      };
      revoke_my_session: {
        Args: { p_session_id: string };
        Returns: boolean;
      };
      mark_notifications_read: {
        Args: { p_ids?: string[] | null };
        Returns: number;
      };
      get_inbox_previews: {
        Args: { p_coach_ids: string[] };
        Returns: {
          coach_id: string;
          content: string | null;
          created_at: string;
          sender: MessageSender;
          message_type: MessageType;
        }[];
      };
      process_referral: {
        Args: { p_referred_id: string; p_code: string };
        Returns: ProcessReferralResult;
      };
      get_global_leaderboard: {
        Args: { p_limit?: number; p_offset?: number };
        Returns: GlobalLeaderboardEntry[];
      };
      get_country_leaderboard: {
        Args: { p_limit?: number };
        Returns: CountryLeaderboardEntry[];
      };
      get_user_rank: {
        Args: Record<string, never>;
        Returns: UserRankResult;
      };
      upsert_analytics_daily: {
        Args: { p_user_id: string; p_entry_date: string; p_patch: Json };
        Returns: Database["public"]["Tables"]["analytics_daily"]["Row"];
      };
      purchase_market_item: {
        Args: {
          p_user_id: string;
          p_item_id: string;
          p_idempotency_key: string;
        };
        Returns: Json;
      };
      admin_get_ai_cost_summary: {
        Args: { p_days?: number };
        Returns: Json;
      };
      admin_get_ai_cost_by_user: {
        Args: { p_days?: number; p_limit?: number };
        Returns: Json;
      };
      admin_get_quota_events: {
        Args: { p_days?: number; p_limit?: number };
        Returns: Json;
      };
      admin_get_overview_stats: {
        Args: Record<string, never>;
        Returns: Json;
      };
      credit_gem_purchase: {
        Args: {
          p_user_id: string;
          p_store: string;
          p_transaction_id: string;
          p_product_id: string;
          p_gems: number;
          p_environment: string;
          p_price: number | null;
          p_currency_code: string | null;
          p_source: string;
        };
        Returns: Json;
      };
      buy_freezies: {
        Args: { p_user_id: string; p_offer: string; p_idempotency_key: string };
        Returns: Json;
      };
      buy_app_icon: {
        Args: { p_user_id: string; p_icon_id: string; p_idempotency_key: string };
        Returns: Json;
      };
      mark_gem_purchase_refunded: {
        Args: { p_store: string; p_transaction_id: string };
        Returns: boolean;
      };
      credit_freezie_purchase: {
        Args: {
          p_user_id: string;
          p_store: string;
          p_transaction_id: string;
          p_product_id: string;
          p_freezies: number;
          p_environment: string;
          p_price: number | null;
          p_currency_code: string | null;
          p_source: string;
        };
        Returns: Json;
      };
      mark_freezie_purchase_refunded: {
        Args: { p_store: string; p_transaction_id: string };
        Returns: boolean;
      };
      apply_daily_chest_reward: {
        Args: {
          p_user_id: string;
          p_utc_date: string;
          p_idempotency_key: string;
          p_reward_kind: string;
          p_reward_amount: number;
          p_reward_rarity?: string | null;
        };
        Returns: Json;
      };
      record_cron_run: {
        Args: {
          p_job_name: string;
          p_status: string;
          p_detail?: Json | null;
        };
        Returns: undefined;
      };
      set_active_aura: {
        Args: { p_user_id: string; p_item_id: string };
        Returns: Json;
      };
      grant_freezie: {
        Args: { p_user_id: string; p_amount: number };
        Returns: number;
      };
      claim_pending_gift: {
        Args: { p_gift_id: string };
        Returns: Json;
      };
      admin_create_pending_gift: {
        Args: {
          p_user_id: string;
          p_reward_kind: string;
          p_amount: number;
          p_reason: string;
          p_granted_by: string;
        };
        Returns: Json;
      };
      admin_search_users: {
        Args: { p_query: string; p_limit?: number };
        Returns: { id: string }[];
      };
      admin_list_support_inbox: {
        Args: { p_limit?: number };
        Returns: {
          id: string;
          user_id: string;
          user_name: string;
          subject: string;
          status: string;
          updated_at: string;
          last_message: string;
          last_sender?: string;
        }[];
      };
    };
    Enums: {
      onboarding_status: OnboardingStatus;
      subscription_tier: SubscriptionTier;
      gem_transaction_type: GemTransactionType;
      usage_resource: UsageResource;
      message_sender: MessageSender;
      message_type: MessageType;
      notification_type: NotificationType;
      ai_provider: AiProvider;
    };
    CompositeTypes: Record<string, never>;
  };
};
