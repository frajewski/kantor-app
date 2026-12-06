export interface User { id: string; email: string; firstName: string; lastName: string }
export interface Rate { code: string; name: string; bid: string; ask: string }
export interface CurrentRates { tableNo: string; effectiveDate: string; rates: Rate[]; stale: boolean }
export interface HistoryPoint { tableNo: string; effectiveDate: string; bid: string; ask: string }
export interface Balance { currency: string; amount: string }
export interface WalletData { balances: Balance[]; estimatedTotalPln: string | null }
export type TxType = "TOPUP" | "BUY" | "SELL";
export interface Tx {
  id: string; type: TxType; sourceCurrency: string; targetCurrency: string; sourceAmount: string; targetAmount: string;
  exchangeRate: string | null; nbpTableNo: string | null; rateEffectiveDate: string | null; createdAt: string;
}
export interface TxResult { transaction: Tx; balances: Balance[]; replayed: boolean }
export interface TxPage { items: Tx[]; page: number; pageSize: number; total: number }
