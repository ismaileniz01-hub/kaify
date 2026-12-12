/** Virtual economy & market catalog (DB single source of truth). */
export {
  getMarketState,
  purchaseMarketItem,
  applyMarketAura,
  buyFreezies,
  buyAppIcon,
  type FreezieOffer,
  type MarketItemDTO,
  type MarketStateDTO,
} from "@/lib/services/market.service";
