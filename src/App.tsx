import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Code2,
  Layers,
  ReceiptText,
  Wallet,
} from 'lucide-react';
import { CheckoutSessionModal } from './components/CheckoutSessionModal';
import { CheckoutWorkspace } from './components/CheckoutWorkspace';
import { ProvidersDirectory } from './components/ProvidersDirectory';
import { SdkWorkbench } from './components/SdkWorkbench';
import { SettlementLedger } from './components/SettlementLedger';
import { WalletConnectModal } from './components/WalletConnectModal';
import { onrampConnect } from './lib/onramp-connect';
import {
  fetchSolanaAccount,
  getInjectedWallet,
  shortenAddress,
  validateSolanaAddress,
} from './lib/solana';
import { FIAT_META } from './shared/providers';
import type {
  FiatCurrency,
  OnrampProvider,
  OnrampQuote,
  OnrampSession,
  SolanaAccountSummary,
  SolanaAsset,
  SolanaNetwork,
} from './shared/onrampTypes';

type WorkspaceTab = 'checkout' | 'providers' | 'ledger' | 'sdk';

const RECENT_WALLETS_KEY = 'paymegate_recent_solana_wallets';

const NAV_ITEMS: Array<{ id: WorkspaceTab; label: string; icon: typeof ArrowLeftRight }> = [
  { id: 'checkout', label: 'Onramp Checkout', icon: ArrowLeftRight },
  { id: 'providers', label: 'Payment Methods', icon: Layers },
  { id: 'ledger', label: 'Orders & Ledger', icon: ReceiptText },
  { id: 'sdk', label: 'SDK & API Key', icon: Code2 },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('checkout');

  // Gateway config & live PaymeGate providers
  const [providers, setProviders] = useState<OnrampProvider[]>([]);
  const [apiKeyMask, setApiKeyMask] = useState('Loading...');
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Checkout parameters
  const [fiatCurrency, setFiatCurrency] = useState<FiatCurrency>('USD');
  const [fiatAmount, setFiatAmount] = useState<number>(25);
  const [asset, setAsset] = useState<SolanaAsset>('SOL');
  const [network, setNetwork] = useState<SolanaNetwork>('mainnet-beta');
  const [customerEmail, setCustomerEmail] = useState<string>('customer@paymegate.com');
  const [walletAddress, setWalletAddress] = useState<string>('');
  const [walletLabel, setWalletLabel] = useState<string>('Wallet Required');
  const [recentWallets, setRecentWallets] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(RECENT_WALLETS_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  // Solana account lookup state
  const [accountSummary, setAccountSummary] = useState<SolanaAccountSummary | null>(null);
  const [loadingAccount, setLoadingAccount] = useState(false);

  // Live quotes state
  const [quotes, setQuotes] = useState<OnrampQuote[]>([]);
  const [loadingQuotes, setLoadingQuotes] = useState(false);
  const [rateSource, setRateSource] = useState<'live' | 'reference'>('reference');
  const [selectedProviderId, setSelectedProviderId] = useState<string>('stripe');

  // Live PaymeGate orders & modals
  const [sessions, setSessions] = useState<OnrampSession[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [activeSession, setActiveSession] = useState<OnrampSession | null>(null);
  const [creatingSession, setCreatingSession] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [walletModalOpen, setWalletModalOpen] = useState(false);

  const refreshSessions = useCallback(async () => {
    setLoadingSessions(true);
    try {
      const sessionList = await onrampConnect.listSessions();
      setSessions(sessionList);
    } catch {
      // Keep current list on transient error
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  // Load initial PaymeGate config, orders, and check trusted injected wallet
  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const [cfg, sessionList] = await Promise.all([
          onrampConnect.getConfig(),
          onrampConnect.listSessions(),
        ]);
        if (cancelled) return;
        setProviders(cfg.providers);
        setApiKeyMask(cfg.apiKeyMask);
        setSessions(sessionList);

        const injected = getInjectedWallet();
        if (injected?.provider.publicKey) {
          const addr = injected.provider.publicKey.toString();
          setWalletAddress(addr);
          setWalletLabel(injected.name);
        }
      } catch {
        // Handled cleanly in individual tabs
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, []);

  // Fetch quotes when parameters or active provider list change
  const refreshQuotes = useCallback(async () => {
    if (!Number.isFinite(fiatAmount) || fiatAmount <= 0) {
      setQuotes([]);
      return;
    }
    setLoadingQuotes(true);
    try {
      const resp = await onrampConnect.getQuotes({
        fiatCurrency,
        fiatAmount,
        asset,
        walletAddress,
        network,
      });
      setQuotes(resp.quotes);
      setRateSource(resp.rateSource);
      setApiKeyMask(resp.apiKeyMask);

      setSelectedProviderId((prev) => {
        const stillAvailable = resp.quotes.find((q) => q.providerId === prev && q.available);
        if (stillAvailable) return prev;
        const best = resp.quotes.find((q) => q.available);
        return best ? best.providerId : prev;
      });
    } catch {
      // Keep previous quotes on transient error
    } finally {
      setLoadingQuotes(false);
    }
  }, [fiatCurrency, fiatAmount, asset, walletAddress, network]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void refreshQuotes();
    }, 120);
    return () => clearTimeout(timer);
  }, [refreshQuotes, providers]);

  const refreshAccountBalance = useCallback(async () => {
    const check = validateSolanaAddress(walletAddress);
    if (!check.valid) {
      setAccountSummary(null);
      return;
    }
    setLoadingAccount(true);
    try {
      const summary = await fetchSolanaAccount(walletAddress, network);
      setAccountSummary(summary);
    } catch {
      setAccountSummary(null);
    } finally {
      setLoadingAccount(false);
    }
  }, [walletAddress, network]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void refreshAccountBalance();
    }, 200);
    return () => clearTimeout(timer);
  }, [refreshAccountBalance]);

  const activeProvidersCount = useMemo(
    () => providers.filter((p) => p.active).length,
    [providers],
  );

  const paidOrdersCount = useMemo(
    () => sessions.filter((s) => s.status === 'PAID' || s.status === 'VERIFIED_ONCHAIN').length,
    [sessions],
  );

  const bestQuote = useMemo(
    () => quotes.find((q) => q.available) ?? null,
    [quotes],
  );

  const saveRecentWallet = (addr: string) => {
    setRecentWallets((prev) => {
      const next = [addr, ...prev.filter((w) => w !== addr)].slice(0, 5);
      try {
        localStorage.setItem(RECENT_WALLETS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleRemoveRecentWallet = (addr: string) => {
    setRecentWallets((prev) => {
      const next = prev.filter((w) => w !== addr);
      try {
        localStorage.setItem(RECENT_WALLETS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleToggleProvider = async (id: string, active: boolean) => {
    setTogglingId(id);
    try {
      const resp = await onrampConnect.toggleProvider(id, active);
      setProviders((prev) => prev.map((p) => (p.id === id ? resp.provider : p)));
    } finally {
      setTogglingId(null);
    }
  };

  const handleActivateAll = async () => {
    const resp = await onrampConnect.activateAllProviders();
    setProviders(resp.providers);
  };

  const handleLaunchCheckout = async () => {
    const check = validateSolanaAddress(walletAddress);
    if (!check.valid) {
      setWalletModalOpen(true);
      return;
    }

    const chosen =
      quotes.find((q) => q.providerId === selectedProviderId && q.available) ??
      quotes.find((q) => q.available);
    if (!chosen) return;

    setCreatingSession(true);
    setSessionError(null);
    try {
      const session = await onrampConnect.createSession({
        providerId: chosen.providerId,
        fiatCurrency,
        fiatAmount,
        asset,
        walletAddress: check.normalized || walletAddress,
        network,
        customerEmail,
      });
      saveRecentWallet(check.normalized || walletAddress);
      setSessions((prev) => [session, ...prev]);
      setActiveSession(session);
    } catch (err) {
      setSessionError(err instanceof Error ? err.message : 'Unable to create PaymeGate order');
    } finally {
      setCreatingSession(false);
    }
  };

  const handleSessionUpdated = (updated: OnrampSession) => {
    setActiveSession(updated);
    setSessions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
  };

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Onramp Checkout';
  const walletCheck = validateSolanaAddress(walletAddress);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-slate-200 lg:bg-white lg:shrink-0">
        <div className="flex h-16 items-center border-b border-slate-200 px-6">
          <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            PaymeGate Onramp
          </span>
        </div>

        <nav aria-label="Workspace Navigation" className="flex-1 space-y-1 p-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-5 text-xs text-slate-500">
          <div className="font-medium text-slate-900">PaymeGate API Live</div>
          <div className="mt-1 font-mono text-[11px] text-slate-500">{apiKeyMask}</div>
          <div className="mt-2 text-[11px] text-emerald-700 font-medium">
            {activeProvidersCount} of {providers.length} methods active
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract */}
        <header className="flex h-16 items-center justify-between gap-8 border-b border-slate-200 bg-white px-6">
          <div className="flex min-w-0 items-center gap-2 text-sm">
            <span className="font-display font-bold text-slate-900 whitespace-nowrap lg:hidden">
              PaymeGate
            </span>
            <span className="text-slate-300 lg:hidden" aria-hidden="true">
              /
            </span>
            <span className="hidden text-slate-400 lg:inline whitespace-nowrap">Workspace</span>
            <span className="hidden text-slate-300 lg:inline" aria-hidden="true">
              /
            </span>
            <span className="truncate font-medium text-slate-900">{activeNavLabel}</span>
          </div>

          <button
            type="button"
            onClick={() => setWalletModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Wallet className="h-3.5 w-3.5 shrink-0" />
            <span>
              {walletCheck.valid ? shortenAddress(walletAddress, 4) : 'Connect Wallet'}
            </span>
          </button>
        </header>

        {/* Mobile Navigation Strip */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2 lg:hidden">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === item.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Main Viewport */}
        <main className="mx-auto w-full max-w-[1360px] flex-1 space-y-6 p-6">
          {/* Concise KPI Strip */}
          <div className="grid grid-cols-2 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="p-4">
              <div className="text-xs text-slate-500">Live PaymeGate Methods</div>
              <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                {activeProvidersCount} / {providers.length}
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500">Lowest Fee Method</div>
              <div className="mt-1 font-mono text-xl font-semibold text-emerald-700 tabular-nums truncate">
                {bestQuote ? bestQuote.providerName : '—'}
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500">
                Est. Output ({FIAT_META[fiatCurrency].symbol}{fiatAmount || 0})
              </div>
              <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                {bestQuote
                  ? `~${bestQuote.estimatedCryptoAmount.toFixed(asset === 'BONK' ? 0 : 4)} ${asset}`
                  : '—'}
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500">Merchant Orders</div>
              <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                {sessions.length} total · {paidOrdersCount} paid
              </div>
            </div>
          </div>

          {activeTab === 'checkout' && (
            <CheckoutWorkspace
              fiatCurrency={fiatCurrency}
              fiatAmount={fiatAmount}
              asset={asset}
              walletAddress={walletAddress}
              network={network}
              customerEmail={customerEmail}
              accountSummary={accountSummary}
              loadingAccount={loadingAccount}
              quotes={quotes}
              loadingQuotes={loadingQuotes}
              rateSource={rateSource}
              selectedProviderId={selectedProviderId}
              creatingSession={creatingSession}
              sessionError={sessionError}
              onChangeFiatCurrency={setFiatCurrency}
              onChangeFiatAmount={setFiatAmount}
              onChangeAsset={setAsset}
              onChangeWalletAddress={setWalletAddress}
              onChangeNetwork={setNetwork}
              onChangeCustomerEmail={setCustomerEmail}
              onSelectProvider={setSelectedProviderId}
              onRefreshQuotes={refreshQuotes}
              onOpenWalletModal={() => setWalletModalOpen(true)}
              onLaunchCheckout={handleLaunchCheckout}
            />
          )}

          {activeTab === 'providers' && (
            <ProvidersDirectory
              providers={providers}
              togglingId={togglingId}
              onToggleProvider={handleToggleProvider}
              onActivateAll={handleActivateAll}
            />
          )}

          {activeTab === 'ledger' && (
            <SettlementLedger
              sessions={sessions}
              loadingSessions={loadingSessions}
              walletAddress={walletAddress}
              network={network}
              onRefreshSessions={() => void refreshSessions()}
              onInspectSession={(s) => setActiveSession(s)}
              onGoToCheckout={() => setActiveTab('checkout')}
              onBalanceChanged={() => void refreshAccountBalance()}
            />
          )}

          {activeTab === 'sdk' && (
            <SdkWorkbench
              apiKeyMask={apiKeyMask}
              activeProviders={activeProvidersCount}
              totalProviders={providers.length}
              fiatCurrency={fiatCurrency}
              fiatAmount={fiatAmount}
              asset={asset}
              selectedProviderId={selectedProviderId}
              walletAddress={walletAddress || 'YOUR_SOLANA_WALLET_ADDRESS'}
              network={network}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      <WalletConnectModal
        isOpen={walletModalOpen}
        currentAddress={walletAddress}
        recentWallets={recentWallets}
        network={network}
        onClose={() => setWalletModalOpen(false)}
        onSelectWallet={(addr, label) => {
          setWalletAddress(addr);
          setWalletLabel(label);
          saveRecentWallet(addr);
        }}
        onRemoveRecentWallet={handleRemoveRecentWallet}
      />

      <CheckoutSessionModal
        session={activeSession}
        onClose={() => setActiveSession(null)}
        onSessionUpdated={handleSessionUpdated}
        onViewLedger={() => setActiveTab('ledger')}
      />
    </div>
  );
}
