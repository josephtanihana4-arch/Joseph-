export type FiatCurrency = 'USD' | 'EUR' | 'GBP' | 'CAD' | 'AUD' | 'JPY' | 'SGD' | 'BRL';

export type SolanaAsset = 'SOL' | 'USDC' | 'USDT' | 'JUP' | 'BONK';

export type SolanaNetwork = 'mainnet-beta' | 'devnet';

export interface OnrampProvider {
  id: string; // PaymeGate paymentMethod key (e.g. 'stripe', 'coinbase', 'rampnetwork')
  name: string;
  shortCode: string;
  accentHex: string;
  minimumAmount: number;
  minimumCurrency: string;
  feesDescription: string;
  status: string; // e.g. 'AVAILABLE'
  estimatedFeePct: number;
  active: boolean;
}

export interface OnrampQuoteRequest {
  fiatCurrency: FiatCurrency;
  fiatAmount: number;
  asset: SolanaAsset;
  walletAddress: string;
  network: SolanaNetwork;
}

export interface OnrampQuote {
  providerId: string;
  providerName: string;
  shortCode: string;
  accentHex: string;
  fiatCurrency: FiatCurrency;
  fiatAmount: number;
  asset: SolanaAsset;
  feesDescription: string;
  unitPriceFiat: number;
  platformFeeFiat: number;
  estimatedProviderFeeFiat: number;
  totalFeesFiat: number;
  estimatedCryptoAmount: number;
  minimumAmount: number;
  minimumCurrency: string;
  isRecommended: boolean;
  available: boolean;
  unavailableReason?: string;
}

export interface OnrampSession {
  id: string; // orderUUID
  externalId: string;
  createdAt: string;
  updatedAt: string;
  providerId: string;
  providerName: string;
  paymentMethodsKeys: string[];
  fiatCurrency: string;
  fiatAmount: number;
  platformFeeAmount: number;
  netAmount: number;
  asset: SolanaAsset;
  walletAddress: string;
  network: SolanaNetwork;
  status: string; // UNPAID, PAID, EXPIRED, etc.
  checkoutUrl: string;
  directPaymentLink?: string;
  txSignature?: string;
  confirmedSlot?: number;
}

export interface OnChainSignature {
  signature: string;
  slot: number;
  blockTime: number | null;
  confirmationStatus: string | null;
  err: string | null;
}

export interface SolanaAccountSummary {
  valid: boolean;
  address: string;
  network: SolanaNetwork;
  lamports: number | null;
  solBalance: number | null;
  executable: boolean;
  slot: number | null;
  rpcReachable: boolean;
  error?: string;
}

export interface MarketRatesResponse {
  baseUsd: Record<SolanaAsset, number>;
  fiatPerUsd: Record<FiatCurrency, number>;
  source: 'live' | 'reference';
  updatedAt: string;
}
