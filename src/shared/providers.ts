import type {
  FiatCurrency,
  OnrampProvider,
  OnrampQuote,
  OnrampQuoteRequest,
  SolanaAsset,
} from './onrampTypes';

export const FIAT_META: Record<FiatCurrency, { symbol: string; label: string; perUsd: number }> = {
  USD: { symbol: '$', label: 'US Dollar', perUsd: 1 },
  EUR: { symbol: '€', label: 'Euro', perUsd: 0.92 },
  GBP: { symbol: '£', label: 'British Pound', perUsd: 0.79 },
  CAD: { symbol: 'CA$', label: 'Canadian Dollar', perUsd: 1.39 },
  AUD: { symbol: 'A$', label: 'Australian Dollar', perUsd: 1.54 },
  JPY: { symbol: '¥', label: 'Japanese Yen', perUsd: 152.4 },
  SGD: { symbol: 'S$', label: 'Singapore Dollar', perUsd: 1.34 },
  BRL: { symbol: 'R$', label: 'Brazilian Real', perUsd: 5.82 },
};

export const ASSET_META: Record<
  SolanaAsset,
  { name: string; decimals: number; referenceUsd: number; mintLabel: string }
> = {
  SOL: { name: 'Solana', decimals: 4, referenceUsd: 184.5, mintLabel: 'Native SOL' },
  USDC: { name: 'USD Coin', decimals: 2, referenceUsd: 1.0, mintLabel: 'EPjFWdd5...TDt1v' },
  USDT: { name: 'Tether USD', decimals: 2, referenceUsd: 1.0, mintLabel: 'Es9vMFrz...NYB' },
  JUP: { name: 'Jupiter', decimals: 2, referenceUsd: 1.12, mintLabel: 'JUPyiwrY...v95' },
  BONK: { name: 'Bonk', decimals: 0, referenceUsd: 0.000034, mintLabel: 'DezXAZ8z...B263' },
};

export const METHOD_STYLE: Record<string, { shortCode: string; accentHex: string; estimatedFeePct: number }> = {
  crypto: { shortCode: 'CR', accentHex: '#0F766E', estimatedFeePct: 1.0 },
  stripe: { shortCode: 'ST', accentHex: '#4F46E5', estimatedFeePct: 3.9 },
  creditcard: { shortCode: 'SX', accentHex: '#334155', estimatedFeePct: 6.5 },
  coinbase: { shortCode: 'CB', accentHex: '#0052FF', estimatedFeePct: 4.5 },
  skrill: { shortCode: 'SK', accentHex: '#7C3AED', estimatedFeePct: 4.9 },
  rampnetwork: { shortCode: 'RM', accentHex: '#16A34A', estimatedFeePct: 4.2 },
  paypal: { shortCode: 'PP', accentHex: '#1D4ED8', estimatedFeePct: 4.1 },
  robinhood: { shortCode: 'RH', accentHex: '#15803D', estimatedFeePct: 3.6 },
  revolut: { shortCode: 'RV', accentHex: '#0F172A', estimatedFeePct: 3.8 },
  topper: { shortCode: 'TP', accentHex: '#10B981', estimatedFeePct: 4.6 },
  googlepay: { shortCode: 'GP', accentHex: '#0284C7', estimatedFeePct: 6.2 },
  applepay: { shortCode: 'AP', accentHex: '#1E293B', estimatedFeePct: 6.2 },
  binance: { shortCode: 'BN', accentHex: '#D97706', estimatedFeePct: 3.9 },
  blockchaincom: { shortCode: 'BC', accentHex: '#2563EB', estimatedFeePct: 4.7 },
  particle: { shortCode: 'PT', accentHex: '#6366F1', estimatedFeePct: 4.0 },
  venmo: { shortCode: 'VM', accentHex: '#0EA5E9', estimatedFeePct: 3.8 },
  sardine: { shortCode: 'SD', accentHex: '#0369A1', estimatedFeePct: 4.1 },
  interac: { shortCode: 'IN', accentHex: '#B45309', estimatedFeePct: 3.9 },
};

export function parseEstimatedFeePct(feesDescription: string, key: string): number {
  if (METHOD_STYLE[key]) return METHOD_STYLE[key].estimatedFeePct;
  const match = feesDescription.match(/(\d+(?:\.\d+)?)\s*[–-]\s*(\d+(?:\.\d+)?)%\s*total/i);
  if (match) {
    return (Number(match[1]) + Number(match[2])) / 2;
  }
  return 4.5;
}

export function computeProviderQuotes(
  providers: OnrampProvider[],
  req: OnrampQuoteRequest,
  baseUsd: Record<SolanaAsset, number>,
  fiatPerUsd: Record<FiatCurrency, number>,
): OnrampQuote[] {
  const ratePerUsd = fiatPerUsd[req.fiatCurrency] || 1;
  const amountUsd = req.fiatAmount / ratePerUsd;
  const assetPriceUsd = baseUsd[req.asset] || ASSET_META[req.asset].referenceUsd;
  const assetPriceFiat = assetPriceUsd * ratePerUsd;

  const quotes: OnrampQuote[] = providers.map((p) => {
    if (!p.active) {
      return {
        providerId: p.id,
        providerName: p.name,
        shortCode: p.shortCode,
        accentHex: p.accentHex,
        fiatCurrency: req.fiatCurrency,
        fiatAmount: req.fiatAmount,
        asset: req.asset,
        feesDescription: p.feesDescription,
        unitPriceFiat: assetPriceFiat,
        platformFeeFiat: 0,
        estimatedProviderFeeFiat: 0,
        totalFeesFiat: 0,
        estimatedCryptoAmount: 0,
        minimumAmount: p.minimumAmount,
        minimumCurrency: p.minimumCurrency,
        isRecommended: false,
        available: false,
        unavailableReason: 'Paused in routing policy',
      };
    }

    if (p.status !== 'AVAILABLE') {
      return {
        providerId: p.id,
        providerName: p.name,
        shortCode: p.shortCode,
        accentHex: p.accentHex,
        fiatCurrency: req.fiatCurrency,
        fiatAmount: req.fiatAmount,
        asset: req.asset,
        feesDescription: p.feesDescription,
        unitPriceFiat: assetPriceFiat,
        platformFeeFiat: 0,
        estimatedProviderFeeFiat: 0,
        totalFeesFiat: 0,
        estimatedCryptoAmount: 0,
        minimumAmount: p.minimumAmount,
        minimumCurrency: p.minimumCurrency,
        isRecommended: false,
        available: false,
        unavailableReason: `PaymeGate status: ${p.status}`,
      };
    }

    const minCurrencyRate = fiatPerUsd[(p.minimumCurrency as FiatCurrency) in fiatPerUsd ? (p.minimumCurrency as FiatCurrency) : 'USD'] || 1;
    const minUsd = p.minimumAmount / minCurrencyRate;

    if (amountUsd < minUsd) {
      return {
        providerId: p.id,
        providerName: p.name,
        shortCode: p.shortCode,
        accentHex: p.accentHex,
        fiatCurrency: req.fiatCurrency,
        fiatAmount: req.fiatAmount,
        asset: req.asset,
        feesDescription: p.feesDescription,
        unitPriceFiat: assetPriceFiat,
        platformFeeFiat: 0,
        estimatedProviderFeeFiat: 0,
        totalFeesFiat: 0,
        estimatedCryptoAmount: 0,
        minimumAmount: p.minimumAmount,
        minimumCurrency: p.minimumCurrency,
        isRecommended: false,
        available: false,
        unavailableReason: `Min ${p.minimumAmount.toFixed(2)} ${p.minimumCurrency}`,
      };
    }

    // PaymeGate platform fee is 1% as returned in live /v1/orders (`feePercent: "1"`)
    const platformFeeFiat = req.fiatAmount * 0.01;
    const totalPct = Math.max(1, p.estimatedFeePct);
    const totalFeesFiat = req.fiatAmount * (totalPct / 100);
    const estimatedProviderFeeFiat = Math.max(0, totalFeesFiat - platformFeeFiat);
    const netFiat = Math.max(0, req.fiatAmount - totalFeesFiat);
    const estimatedCryptoAmount = netFiat / assetPriceFiat;

    return {
      providerId: p.id,
      providerName: p.name,
      shortCode: p.shortCode,
      accentHex: p.accentHex,
      fiatCurrency: req.fiatCurrency,
      fiatAmount: req.fiatAmount,
      asset: req.asset,
      feesDescription: p.feesDescription,
      unitPriceFiat: assetPriceFiat,
      platformFeeFiat,
      estimatedProviderFeeFiat,
      totalFeesFiat,
      estimatedCryptoAmount,
      minimumAmount: p.minimumAmount,
      minimumCurrency: p.minimumCurrency,
      isRecommended: false,
      available: true,
    };
  });

  quotes.sort((a, b) => {
    if (a.available && !b.available) return -1;
    if (!a.available && b.available) return 1;
    return b.estimatedCryptoAmount - a.estimatedCryptoAmount;
  });

  if (quotes.length > 0 && quotes[0].available) {
    quotes[0].isRecommended = true;
  }

  return quotes;
}
