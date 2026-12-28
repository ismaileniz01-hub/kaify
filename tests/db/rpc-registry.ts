/**
 * Classification of public SECURITY DEFINER functions.
 * Completeness is enforced at runtime against pg_proc when DB tests run.
 *
 * Original audit counted 43 names; Wave 5 clean schema has 41 SECURITY DEFINER functions.
 * Gem ledger → kai_state sync trigger adds trg_sync_kai_gems_from_ledger (42).
 * Library workout increment adds increment_analytics_workouts (43).
 * Admin support inbox RPC adds admin_list_support_inbox (44).
 * K-006 adds analytics_daily_ensure_row and K-009 adds account_delete_preflight (46).
 * K-120 adds credit_gem_purchase and mark_gem_purchase_refunded, K-121 buy_freezies
 * and K-122 buy_app_icon, all service_role only (50).
 * credit_freezie_purchase and mark_freezie_purchase_refunded ($0.99 Freezie), service_role only (52).
 * list_my_sessions and revoke_my_session for the device list in settings (55).
 * The 4 removed names are NOT prosecdef on live schema:
 *   build_usage_node, is_valid_timezone, set_updated_at, protect_profile_columns.
 */
export type RpcAccessMode =
  | "client_callable"
  | "service_only"
  | "trigger_only"
  | "internal";

export type RpcRegistryEntry = {
  name: string;
  mode: RpcAccessMode;
  note?: string;
};

/** Live clean-schema SECURITY DEFINER count (pg_proc.prosecdef). */
export const AUDIT_SECURITY_DEFINER_COUNT = 56;

export const RPC_REGISTRY: readonly RpcRegistryEntry[] = [
  // ---- client_callable (EXECUTE granted to authenticated and/or anon) ----
  { name: "activate_user", mode: "client_callable" },
  { name: "claim_pending_gift", mode: "client_callable" },
  { name: "complete_onboarding", mode: "client_callable" },
  { name: "get_usage_status", mode: "client_callable" },
  { name: "get_user_rank", mode: "client_callable" },
  { name: "is_admin", mode: "client_callable" },
  { name: "mark_notifications_read", mode: "client_callable" },
  { name: "rate_coach_message", mode: "client_callable" },
  { name: "list_my_sessions", mode: "client_callable", note: "Only the caller's own sessions" },
  { name: "revoke_my_session", mode: "client_callable", note: "Never the session in use" },
  {
    name: "admin_get_cache_hit_stats",
    mode: "client_callable",
    note: "EXECUTE to authenticated; body gated by is_admin()/service_role",
  },
  {
    name: "get_country_leaderboard",
    mode: "client_callable",
    note: "anon + authenticated; no user identifiers",
  },

  // ---- service_only (PostgREST: authenticated EXECUTE must fail) ----
  {
    name: "get_global_leaderboard",
    mode: "service_only",
    note: "SEC-009: returns raw user_id; HTTP API only (service_role). Not PostgREST for anon/authenticated",
  },
  { name: "admin_create_pending_gift", mode: "service_only" },
  { name: "credit_gem_purchase", mode: "service_only", note: "K-120: store receipt verified server-side first" },
  { name: "mark_gem_purchase_refunded", mode: "service_only", note: "K-120: store refund webhooks" },
  { name: "credit_freezie_purchase", mode: "service_only", note: "$0.99 Freezie: store receipt verified server-side first" },
  { name: "mark_freezie_purchase_refunded", mode: "service_only", note: "$0.99 Freezie: store refund webhooks" },
  { name: "buy_freezies", mode: "service_only", note: "K-121: gem spend + freezie grant in one transaction" },
  { name: "buy_app_icon", mode: "service_only", note: "K-122: gem spend + icon grant in one transaction" },
  { name: "admin_list_support_inbox", mode: "service_only" },
  { name: "admin_search_users", mode: "service_only" },
  { name: "admin_get_ai_cost_by_user", mode: "service_only" },
  { name: "admin_get_ai_cost_summary", mode: "service_only" },
  { name: "admin_get_overview_stats", mode: "service_only" },
  { name: "admin_get_quota_events", mode: "service_only" },
  { name: "apply_daily_chest_reward", mode: "service_only" },
  { name: "apply_subscription", mode: "service_only" },
  { name: "check_and_increment_usage", mode: "service_only" },
  { name: "claim_pending_streak_rewards", mode: "service_only" },
  { name: "claim_streak_gem_rewards", mode: "service_only" },
  { name: "confirm_analytics_pending", mode: "service_only" },
  { name: "earn_gems", mode: "service_only" },
  { name: "grant_freezie", mode: "service_only" },
  { name: "increment_analytics_meals", mode: "service_only" },
  { name: "increment_analytics_workouts", mode: "service_only" },
  { name: "perform_daily_check_in", mode: "service_only", note: "faz0 locked to service_role" },
  { name: "process_referral", mode: "service_only" },
  { name: "purchase_market_item", mode: "service_only" },
  { name: "record_cron_run", mode: "service_only" },
  { name: "refund_usage", mode: "service_only" },
  { name: "require_service_role", mode: "service_only" },
  { name: "service_get_ai_cost_snapshot", mode: "service_only" },
  { name: "service_get_outbox_backlog", mode: "service_only" },
  { name: "set_active_aura", mode: "service_only" },
  { name: "spend_gems", mode: "service_only" },
  { name: "upsert_analytics_daily", mode: "service_only" },
  { name: "analytics_daily_ensure_row", mode: "service_only" },
  { name: "account_delete_preflight", mode: "service_only" },
  { name: "increment_condense_counter", mode: "service_only" },
  { name: "reconcile_ai_daily_usage", mode: "service_only" },

  // ---- trigger_only (SECURITY DEFINER) ----
  { name: "handle_new_user", mode: "trigger_only" },
  { name: "trg_unlock_team_chat_on_streak", mode: "trigger_only" },
  { name: "trg_ai_usage_ledger_daily_agg", mode: "trigger_only" },
  { name: "trg_sync_kai_gems_from_ledger", mode: "trigger_only" },

  // ---- internal helpers that ARE SECURITY DEFINER ----
  {
    name: "generate_referral_code",
    mode: "internal",
    note: "Called from handle_new_user; not a client RPC",
  },
] as const;

export function rpcNames(): string[] {
  return RPC_REGISTRY.map((e) => e.name).sort();
}

export function rpcByMode(mode: RpcAccessMode): RpcRegistryEntry[] {
  return RPC_REGISTRY.filter((e) => e.mode === mode);
}
