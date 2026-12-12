import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { ApiError } from "@/lib/api/errors";
import { mapRpcError } from "@/lib/supabase/rpc-errors";
import { logger } from "@/lib/logger";
import { cached } from "@/lib/cache";
import { CacheKeys, CacheTTL } from "@/lib/cache/keys";
import { createDomainEvent } from "@/lib/events/types";
import { emitDomainEvent } from "@/lib/events/emit";
import { invalidateSessionSliceCaches } from "@/lib/cache/invalidate";

/** Purchases run service-role-only RPCs (purchase_market_item, buy_freezies). */
function serviceDb() {
  return createAdminSupabaseClient();
}

export type MarketItemDTO = {
  id: string;
  nameKey: string;
  price: number;
  colorHex: string;
  owned: boolean;
};

export type MarketStateDTO = {
  items: MarketItemDTO[];
  activeAura: string;
  ownedIds: string[];
  /** Alternate app icons the user bought (K-122). */
  ownedIcons: string[];
};

type MarketItemRow = {
  id: string;
  name_key: string;
  price: number;
  color_hex: string;
  sort_order: number;
};

export async function getMarketState(userId: string): Promise<MarketStateDTO> {
  const supabase = await createServerSupabaseClient();

  // The catalog is the same for everyone and changes rarely → cache it.
  // The user's owned items and active aura are per-user → always live.
  const [items, { data: owned, error: ownedError }, { data: kai, error: kaiError }, ownedIcons] =
    await Promise.all([
      cached<MarketItemRow[]>(CacheKeys.marketItems(), CacheTTL.marketCatalog, async () => {
        const { data, error } = await supabase
          .from("market_items")
          .select("id, name_key, price, color_hex, sort_order")
          .order("sort_order");
        if (error) {
          logger.error("[market.service] items read error", { error: error.message });
          throw new ApiError("INTERNAL_ERROR", "Could not load the market.");
        }
        return data ?? [];
      }),
      supabase.from("user_market_inventory").select("item_id").eq("user_id", userId),
      supabase
        .from("user_kai_state")
        .select("active_aura")
        .eq("user_id", userId)
        .maybeSingle(),
      readOwnedAppIcons(supabase, userId),
    ]);

  if (ownedError) {
    logger.error("[market.service] inventory read error", { error: ownedError.message });
    throw new ApiError("INTERNAL_ERROR", "Could not load the market inventory.");
  }
  if (kaiError) {
    logger.error("[market.service] kai read error", { error: kaiError.message });
    throw new ApiError("INTERNAL_ERROR", "Could not load Kai's status.");
  }

  const ownedSet = new Set((owned ?? []).map((r) => r.item_id));

  return {
    items: (items ?? []).map((item) => ({
      id: item.id,
      nameKey: item.name_key,
      price: item.price,
      colorHex: item.color_hex,
      owned: ownedSet.has(item.id),
    })),
    activeAura: kai?.active_aura ?? "default",
    ownedIds: [...ownedSet],
    ownedIcons,
  };
}

/**
 * Icons the user owns. A failure here (for example before the K-122
 * migration is applied) must not take the whole market down: log it and
 * show none as owned.
 */
async function readOwnedAppIcons(
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>,
  userId: string,
): Promise<string[]> {
  const { data, error } = await supabase
    .from("user_app_icons")
    .select("icon_id")
    .eq("user_id", userId);
  if (error) {
    logger.warn("[market.service] app icons read error", { error: error.message });
    return [];
  }
  return (data ?? []).map((row) => row.icon_id);
}

export async function purchaseMarketItem(
  userId: string,
  itemId: string,
): Promise<{ balance: number; itemId: string; activeAura: string }> {
  const admin = serviceDb();
  const idempotencyKey = `market:${userId}:${itemId}`;

  const { data, error } = await admin.rpc("purchase_market_item", {
    p_user_id: userId,
    p_item_id: itemId,
    p_idempotency_key: idempotencyKey,
  });

  if (error) {
    mapRpcError(error, "[market.service] purchase", "The purchase failed.");
  }

  if (!data || typeof data !== "object") {
    throw new ApiError("INTERNAL_ERROR", "The purchase failed.");
  }

  const result = data as { balance?: number; item_id?: string; active_aura?: string };

  emitDomainEvent(
    createDomainEvent("market.purchased", userId, { itemId, balance: result.balance }, userId),
  );
  void invalidateSessionSliceCaches(userId).catch(() => undefined);

  return {
    balance: result.balance ?? 0,
    itemId: result.item_id ?? itemId,
    activeAura: result.active_aura ?? itemId,
  };
}

export async function applyMarketAura(
  userId: string,
  itemId: string,
): Promise<{ activeAura: string }> {
  const admin = serviceDb();

  const { data: owned } = await admin
    .from("user_market_inventory")
    .select("item_id")
    .eq("user_id", userId)
    .eq("item_id", itemId)
    .maybeSingle();

  if (!owned && itemId !== "default") {
    throw new ApiError("FORBIDDEN", "You do not own this effect.");
  }

  const { data, error } = await admin.rpc("set_active_aura", {
    p_user_id: userId,
    p_item_id: itemId,
  });

  if (error) {
    mapRpcError(error, "[market.service] set_active_aura", "Could not apply the aura.");
  }

  const activeAura =
    data && typeof data === "object" && "active_aura" in data
      ? String((data as { active_aura: string }).active_aura)
      : itemId;

  return { activeAura };
}

export type FreezieOffer = "single" | "triple";

/**
 * Buys freezies with gems (K-121). The offer's price and count live in the
 * database function; `attemptKey` names this purchase attempt, so a retry
 * charges and grants once.
 */
export async function buyFreezies(
  userId: string,
  offer: FreezieOffer,
  attemptKey: string,
): Promise<{ gemBalance: number; freezieBalance: number }> {
  const { data, error } = await serviceDb().rpc("buy_freezies", {
    p_user_id: userId,
    p_offer: offer,
    p_idempotency_key: `freezie:${userId}:${attemptKey}`,
  });
  if (error) mapRpcError(error, "[market.service] buy_freezies", "The purchase failed.");
  const result = (data ?? {}) as { gem_balance?: number; freezie_balance?: number };
  void invalidateSessionSliceCaches(userId).catch(() => undefined);
  return {
    gemBalance: Number(result.gem_balance ?? 0),
    freezieBalance: Number(result.freezie_balance ?? 0),
  };
}

/** Buy an alternate app icon with gems (K-122). Owning it twice charges nothing. */
export async function buyAppIcon(
  userId: string,
  iconId: string,
  attemptKey: string,
): Promise<{ gemBalance: number; iconId: string; duplicate: boolean }> {
  const { data, error } = await serviceDb().rpc("buy_app_icon", {
    p_user_id: userId,
    p_icon_id: iconId,
    p_idempotency_key: `app-icon:${userId}:${attemptKey}`,
  });
  if (error) mapRpcError(error, "[market.service] buy_app_icon", "The purchase failed.");
  const result = (data ?? {}) as { gem_balance?: number; icon_id?: string; duplicate?: boolean };
  void invalidateSessionSliceCaches(userId).catch(() => undefined);
  return {
    gemBalance: Number(result.gem_balance ?? 0),
    iconId: result.icon_id ?? iconId,
    duplicate: Boolean(result.duplicate),
  };
}
