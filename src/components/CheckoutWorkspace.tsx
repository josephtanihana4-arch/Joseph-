import { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, RefreshCw, Search, ShieldCheck, Wallet } from 'lucide-react';
import { ASSET_META, FIAT_META } from '../shared/providers';
import type {
  FiatCurrency,
  OnrampQuote,
  SolanaAccountSummary,
  SolanaAsset,
  SolanaNetwork,
} from '../shared/onrampTypes';
import { shortenAddress, validateSolanaAddress } from '../lib/solana';
import { ProviderBadge } from './ProviderBadge';

interface CheckoutWorkspaceProps {
  fiatCurrency: FiatCurrency;
  fiatAmount: number;
  asset: SolanaAsset;
  walletAddress: string;
  network: SolanaNetwork;
  customerEmail: string;
  accountSummary: SolanaAccountSummary | null;
  loadingAccount: boolean;
  quotes: OnrampQuote[];
  loadingQuotes: boolean;
  rateSource: 'live' | 'reference';
  selectedProviderId: string;
  creatingSession: boolean;
  sessionError: string | null;
  onChangeFiatCurrency: (c: FiatCurrency) => void;
  onChangeFiatAmount: (a: number) => void;
  onChangeAsset: (a: SolanaAsset) => void;
  onChangeWalletAddress: (w: string) => void;
  onChangeNetwork: (n: SolanaNetwork) => void;
  onChangeCustomerEmail: (email: string) => void;
  onSelectProvider: (id: string) => void;
  onRefreshQuotes: () => void;
  onOpenWalletModal: () => void;
  onLaunchCheckout: () => void;
}

const PRESET_AMOUNTS = [25, 100, 250, 500];
const FIAT_LIST = Object.keys(FIAT_META) as FiatCurrency[];
const ASSET_LIST = Object.keys(ASSET_META) as SolanaAsset[];

export function CheckoutWorkspace({
  fiatCurrency,
  fiatAmount,
  asset,
  walletAddress,
  network,
  customerEmail,
  accountSummary,
  loadingAccount,
  quotes,
  loadingQuotes,
  rateSource,
  selectedProviderId,
  creatingSession,
  sessionError,
  onChangeFiatCurrency,
  onChangeFiatAmount,
  onChangeAsset,
  onChangeWalletAddress,
  onChangeNetwork,
  onChangeCustomerEmail,
  onSelectProvider,
  onRefreshQuotes,
  onOpenWalletModal,
  onLaunchCheckout,
}: CheckoutWorkspaceProps) {
  const [quoteFilter, setQuoteFilter] = useState<'all' | 'available'>('available');
  const [searchQuery, setSearchQuery] = useState('');

  const walletCheck = useMemo(() => validateSolanaAddress(walletAddress), [walletAddress]);
  const fiatSym = FIAT_META[fiatCurrency].symbol;
  const assetDecimals = ASSET_META[asset].decimals;

  const availableCount = useMemo(() => quotes.filter((q) => q.available).length, [quotes]);

  const filteredQuotes = useMemo(() => {
    const qLower = searchQuery.trim().toLowerCase();
    return quotes.filter((q) => {
      if (quoteFilter === 'available' && !q.available) return false;
      if (qLower && !q.providerName.toLowerCase().includes(qLower) && !q.providerId.includes(qLower)) {
        return false;
      }
      return true;
    });
  }, [quotes, quoteFilter, searchQuery]);

  const activeQuote = useMemo(() => {
    const exact = quotes.find((q) => q.providerId === selectedProviderId && q.available);
    if (exact) return exact;
    return quotes.find((q) => q.available) ?? null;
  }, [quotes, selectedProviderId]);

  const canSubmit = Boolean(activeQuote && fiatAmount > 0 && !creatingSession);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      {/* Left Column: PaymeGate Onramp Checkout */}
      <section
        aria-label="PaymeGate Onramp Checkout"
        className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">PaymeGate Checkout</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Live Merchant API v1 · {availableCount} of {quotes.length} methods ready
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(['mainnet-beta', 'devnet'] as SolanaNetwork[]).map((net) => (
              <button
                key={net}
                type="button"
                onClick={() => onChangeNetwork(net)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  network === net
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {net === 'mainnet-beta' ? 'Mainnet' : 'Devnet'}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 space-y-4">
          {/* Amount & Fiat */}
          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="fiat-amount-input" className="text-xs font-medium text-slate-700">
                Order Amount
              </label>
              <div className="flex items-center gap-1.5">
                {PRESET_AMOUNTS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onChangeFiatAmount(preset)}
                    className={`rounded-md px-2 py-0.5 font-mono text-xs transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                      fiatAmount === preset
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                    }`}
                  >
                    {fiatSym}
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-2 flex items-stretch gap-2">
              <div className="relative flex-1">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-sm text-slate-400">
                  {fiatSym}
                </span>
                <input
                  id="fiat-amount-input"
                  type="number"
                  min={1}
                  step="any"
                  value={Number.isFinite(fiatAmount) ? fiatAmount : ''}
                  onChange={(e) => {
                    const next = parseFloat(e.target.value);
                    onChangeFiatAmount(Number.isFinite(next) ? next : 0);
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 font-mono text-base font-semibold text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                />
              </div>
              <select
                aria-label="Fiat Currency"
                value={fiatCurrency}
                onChange={(e) => onChangeFiatCurrency(e.target.value as FiatCurrency)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-sm font-medium text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                {FIAT_LIST.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Target Asset Selector */}
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700">Target Solana Asset</span>
              <span className="font-mono text-xs text-slate-500">
                {ASSET_META[asset].mintLabel}
              </span>
            </div>
            <div className="mt-2 grid grid-cols-5 gap-1.5">
              {ASSET_LIST.map((token) => (
                <button
                  key={token}
                  type="button"
                  onClick={() => onChangeAsset(token)}
                  className={`rounded-lg border py-2 text-center font-mono text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    asset === token
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {token}
                </button>
              ))}
            </div>
          </div>

          {/* Customer Receipt Email */}
          <div>
            <label htmlFor="customer-email-input" className="block text-xs font-medium text-slate-700">
              Customer Receipt Email
            </label>
            <input
              id="customer-email-input"
              type="email"
              value={customerEmail}
              onChange={(e) => onChangeCustomerEmail(e.target.value)}
              placeholder="customer@example.com"
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          {/* Solana Destination Wallet */}
          <div className="border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between">
              <label htmlFor="solana-wallet-input" className="text-xs font-medium text-slate-700">
                Solana Destination Wallet
              </label>
              <button
                type="button"
                onClick={onOpenWalletModal}
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap shrink-0"
              >
                <Wallet className="h-3.5 w-3.5" />
                Connect Wallet
              </button>
            </div>
            <input
              id="solana-wallet-input"
              type="text"
              value={walletAddress}
              onChange={(e) => onChangeWalletAddress(e.target.value)}
              placeholder="Paste Solana Base58 address..."
              className={`mt-2 w-full rounded-lg border bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:outline-none ${
                walletCheck.valid
                  ? 'border-slate-200 focus:border-slate-900'
                  : 'border-slate-300 focus:border-slate-900'
              }`}
            />
            <div className="mt-2 flex items-center justify-between text-xs">
              {walletCheck.valid ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    Valid Base58 ·{' '}
                    {loadingAccount
                      ? 'Querying RPC...'
                      : accountSummary?.rpcReachable && accountSummary.solBalance !== null
                        ? `${accountSummary.solBalance.toFixed(4)} SOL on ${network}`
                        : `Verified (${shortenAddress(walletAddress, 4)})`}
                  </span>
                </span>
              ) : (
                <span className="text-slate-500">{walletCheck.error}</span>
              )}
            </div>
          </div>

          {/* Selected Provider Summary */}
          <div className="border-t border-slate-100 pt-4">
            {activeQuote ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <ProviderBadge
                      shortCode={activeQuote.shortCode}
                      accentHex={activeQuote.accentHex}
                      size="sm"
                    />
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {activeQuote.providerName}
                      </div>
                      <div className="font-mono text-xs text-slate-500">
                        key: {activeQuote.providerId}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-lg font-semibold text-slate-900 tabular-nums">
                      ~{activeQuote.estimatedCryptoAmount.toFixed(assetDecimals)} {asset}
                    </div>
                    <div className="font-mono text-xs text-slate-500 tabular-nums">
                      Spot {fiatSym}
                      {activeQuote.unitPriceFiat.toFixed(asset === 'BONK' ? 6 : 2)}
                    </div>
                  </div>
                </div>

                <div className="space-y-1 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                  <div className="flex justify-between">
                    <span>PaymeGate Platform Fee (1%)</span>
                    <span className="font-mono tabular-nums">
                      {fiatSym}
                      {activeQuote.platformFeeFiat.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Estimated Provider Fee</span>
                    <span className="font-mono tabular-nums">
                      {activeQuote.feesDescription}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                No active PaymeGate methods meet the minimum amount for this order. Increase the amount or enable methods in the directory.
              </div>
            )}
          </div>

          {sessionError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {sessionError}
            </div>
          )}

          <button
            type="button"
            disabled={!canSubmit}
            onClick={onLaunchCheckout}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            <span>
              {creatingSession
                ? 'Creating PaymeGate Order...'
                : activeQuote
                  ? `Create Order via ${activeQuote.providerName}`
                  : 'Select an Available Method'}
            </span>
            <ArrowRight className="h-4 w-4 shrink-0" />
          </button>

          <p className="flex items-center justify-center gap-1.5 text-center text-xs text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
            <span>Creates a live PaymeGate order via POST /v1/orders</span>
          </p>
        </div>
      </section>

      {/* Right Column: Live PaymeGate Payment Methods Router */}
      <section
        aria-label="Live PaymeGate Payment Methods"
        className="lg:col-span-7 rounded-xl border border-slate-200 bg-white"
      >
        <div className="flex flex-col gap-4 border-b border-slate-100 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              PaymeGate Payment Methods ({quotes.length} Live)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {availableCount} available for {fiatSym}
              {fiatAmount || 0} {fiatCurrency} · {rateSource === 'live' ? 'Live Spot FX' : 'Reference Spot FX'}
            </p>
          </div>
          <button
            type="button"
            onClick={onRefreshQuotes}
            disabled={loadingQuotes}
            className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingQuotes ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {/* Filter & Search Toolbar */}
        <div className="flex flex-col gap-3 border-b border-slate-100 px-6 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {[
              { id: 'available', label: `Available (${availableCount})` },
              { id: 'all', label: `All (${quotes.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setQuoteFilter(tab.id as 'all' | 'available')}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  quoteFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter methods..."
              aria-label="Filter payment methods"
              className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-slate-900 focus:outline-none sm:w-48"
            />
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {loadingQuotes && quotes.length === 0 ? (
            Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="flex items-center justify-between px-6 py-3.5">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-lg bg-slate-100" />
                  <div className="space-y-1.5">
                    <div className="h-3.5 w-28 rounded bg-slate-100" />
                    <div className="h-3 w-40 rounded bg-slate-100" />
                  </div>
                </div>
                <div className="h-4 w-24 rounded bg-slate-100" />
              </div>
            ))
          ) : filteredQuotes.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-slate-900">No payment methods match your filter</p>
              <button
                type="button"
                onClick={() => {
                  setQuoteFilter('all');
                  setSearchQuery('');
                }}
                className="mt-4 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            filteredQuotes.map((q) => {
              const isSelected = activeQuote?.providerId === q.providerId;
              return (
                <button
                  key={q.providerId}
                  type="button"
                  disabled={!q.available}
                  onClick={() => onSelectProvider(q.providerId)}
                  className={`flex w-full items-center justify-between gap-4 px-6 py-3.5 text-left transition-colors ${
                    !q.available
                      ? 'cursor-not-allowed bg-slate-50/60 opacity-60'
                      : isSelected
                        ? 'bg-emerald-50/45'
                        : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <ProviderBadge shortCode={q.shortCode} accentHex={q.accentHex} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-slate-900">
                          {q.providerName}
                        </span>
                        {q.isRecommended && q.available && (
                          <span className="text-xs font-semibold text-emerald-700 whitespace-nowrap shrink-0">
                            Lowest Fee
                          </span>
                        )}
                        {isSelected && q.available && !q.isRecommended && (
                          <span className="text-xs font-medium text-slate-700 whitespace-nowrap shrink-0">
                            Selected
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 truncate text-xs text-slate-500">
                        {q.available
                          ? `${q.feesDescription} · Min ${q.minimumAmount.toFixed(2)} ${q.minimumCurrency}`
                          : q.unavailableReason}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    {q.available ? (
                      <>
                        <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                          ~{q.estimatedCryptoAmount.toFixed(assetDecimals)} {q.asset}
                        </div>
                        <div className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                          Fee ~{fiatSym}
                          {q.totalFeesFiat.toFixed(2)}
                        </div>
                      </>
                    ) : (
                      <span className="text-xs font-medium text-slate-400 whitespace-nowrap">
                        Unavailable
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
