export interface MarketMetric {
  marketId: number;
  volume: number;
  volume24h: number;
  trades: number;
  traders: number;
  lastTradeAt: number | null;
}
