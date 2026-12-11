import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  RefreshCw,
  Search,
} from 'lucide-react';
import {
  fetchSolanaSignatures,
  requestDevnetAirdrop,
  shortenAddress,
  validateSolanaAddress,
} from '../lib/solana';
import type {
  OnChainSignature,
  OnrampSession,
  SolanaNetwork,
} from '../shared/onrampTypes';

interface SettlementLedgerProps {
  sessions: OnrampSession[];
  loadingSessions: boolean;
  walletAddress: string;
  network: SolanaNetwork;
  onRefreshSessions: () => void;
  onInspectSession: (session: OnrampSession) => void;
  onGoToCheckout: () => void;
  onBalanceChanged: () => void;
}

export function SettlementLedger({
  sessions,
  loadingSessions,
  walletAddress,
  network,
  onRefreshSessions,
  onInspectSession,
  onGoToCheckout,
  onBalanceChanged,
}: SettlementLedgerProps) {
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [onChainSigs, setOnChainSigs] = useState<OnChainSignature[]>([]);
  const [loadingSigs, setLoadingSigs] = useState(false);
  const [rpcError, setRpcError] = useState<string | null>(null);
  const [airdropping, setAirdropping] = useState(false);
  const [airdropMsg, setAirdropMsg] = useState<string | null>(null);

  const walletCheck = useMemo(() => validateSolanaAddress(walletAddress), [walletAddress]);

  const loadSignatures = async () => {
    if (!walletCheck.valid) {
      setOnChainSigs([]);
      setRpcError(null);
      return;
    }
    setLoadingSigs(true);
    setRpcError(null);
    try {
      const resp = await fetchSolanaSignatures(walletAddress, network);
      setOnChainSigs(resp.signatures);
      if (!resp.rpcReachable && resp.error) {
        setRpcError(resp.error);
      }
    } catch {
      setRpcError('Unable to reach Solana RPC node');
    } finally {
      setLoadingSigs(false);
    }
  };

  useEffect(() => {
    void loadSignatures();
  }, [walletAddress, network]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sessions.filter((s) => {
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
      if (
        q &&
        !s.id.toLowerCase().includes(q) &&
        !s.externalId.toLowerCase().includes(q) &&
        !s.providerName.toLowerCase().includes(q) &&
        !s.walletAddress.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [sessions, statusFilter, query]);

  const copySignature = async (sig: string, id: string) => {
    try {
      await navigator.clipboard.writeText(sig);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleDevnetAirdrop = async () => {
    if (!walletCheck.valid) return;
    setAirdropping(true);
    setAirdropMsg(null);
    try {
      const res = await requestDevnetAirdrop(walletAddress);
      setAirdropMsg(`Confirmed 1 SOL Devnet airdrop: ${shortenAddress(res.signature, 8)}`);
      onBalanceChanged();
      await loadSignatures();
    } catch (err) {
      setAirdropMsg(err instanceof Error ? err.message : 'Devnet airdrop failed');
    } finally {
      setAirdropping(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live PaymeGate Orders */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-4 border-b border-slate-100 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Live PaymeGate Orders ({sessions.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Synced directly from <code className="font-mono">GET /v1/orders</code>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search order UUID, wallet..."
                aria-label="Search PaymeGate orders"
                className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-slate-900 focus:outline-none sm:w-60"
              />
            </div>
            <button
              type="button"
              disabled={loadingSessions}
              onClick={onRefreshSessions}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingSessions ? 'animate-spin' : ''}`} />
              Refresh Orders
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 border-b border-slate-100 px-6 py-3">
          {[
            { id: 'ALL', label: 'All Orders' },
            { id: 'PAID', label: 'Paid' },
            { id: 'UNPAID', label: 'Unpaid' },
            { id: 'VERIFIED_ONCHAIN', label: 'Verified On-Chain' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500">
                <th className="py-3 pl-6 pr-3 font-medium">Order UUID & Created</th>
                <th className="px-3 py-3 font-medium">Method</th>
                <th className="px-3 py-3 font-medium">Destination Wallet</th>
                <th className="px-3 py-3 text-right font-medium">Amount</th>
                <th className="px-3 py-3 text-right font-medium">Net Value</th>
                <th className="px-3 py-3 font-medium">Status</th>
                <th className="py-3 pl-3 pr-6 text-right font-medium">Checkout / Verify</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center">
                    <p className="text-sm font-medium text-slate-900">No PaymeGate orders match this filter</p>
                    <button
                      type="button"
                      onClick={onGoToCheckout}
                      className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
                    >
                      Create Order in Checkout
                    </button>
                  </td>
                </tr>
              ) : (
                filtered.map((s) => {
                  const isPaid = s.status === 'PAID' || s.status === 'VERIFIED_ONCHAIN';
                  return (
                    <tr key={s.id} className="transition-colors hover:bg-slate-50/80">
                      <td className="py-3 pl-6 pr-3">
                        <div className="font-mono font-medium text-slate-900">
                          {shortenAddress(s.id, 6)}
                        </div>
                        <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                          {new Date(s.createdAt).toLocaleString()}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-semibold text-slate-900 whitespace-nowrap">
                          {s.providerName}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 whitespace-nowrap">
                          {s.paymentMethodsKeys.join(', ')}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-mono text-slate-800 whitespace-nowrap">
                          {s.walletAddress ? shortenAddress(s.walletAddress, 6) : '—'}
                        </div>
                        <div className="text-[11px] text-slate-400 whitespace-nowrap">{s.network}</div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-900 tabular-nums whitespace-nowrap">
                        {s.fiatAmount.toFixed(2)} {s.fiatCurrency}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {s.netAmount.toFixed(2)} {s.fiatCurrency}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex items-center gap-1.5 font-mono text-xs font-medium whitespace-nowrap ${
                            isPaid ? 'text-emerald-700' : 'text-slate-700'
                          }`}
                        >
                          {isPaid ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <Clock className="h-3.5 w-3.5 shrink-0" />
                          )}
                          {s.status}
                        </span>
                      </td>
                      <td className="py-3 pl-3 pr-6 text-right">
                        <div className="inline-flex items-center gap-2">
                          {s.checkoutUrl && (
                            <a
                              href={s.directPaymentLink || s.checkoutUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                            >
                              Pay
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => onInspectSession(s)}
                            className="rounded-md bg-slate-900 px-3 py-1 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                          >
                            Inspect
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Live On-Chain Solana Signatures via @solana/web3.js */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-4 border-b border-slate-100 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              On-Chain Solana Wallet History ({network})
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {walletCheck.valid
                ? `Live @solana/web3.js signatures for ${shortenAddress(walletAddress, 6)}`
                : 'Connect or enter a valid Solana address in Checkout to inspect on-chain history'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {network === 'devnet' && walletCheck.valid && (
              <button
                type="button"
                disabled={airdropping}
                onClick={handleDevnetAirdrop}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {airdropping && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Request 1 SOL Devnet Airdrop
              </button>
            )}
            <button
              type="button"
              disabled={!walletCheck.valid || loadingSigs}
              onClick={() => void loadSignatures()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingSigs ? 'animate-spin' : ''}`} />
              Refresh RPC
            </button>
          </div>
        </div>

        {airdropMsg && (
          <div className="border-b border-slate-100 bg-slate-50 px-6 py-2.5 font-mono text-xs text-slate-700">
            {airdropMsg}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500">
                <th className="py-3 pl-6 pr-3 font-medium">Signature</th>
                <th className="px-3 py-3 text-right font-medium">Slot</th>
                <th className="px-3 py-3 font-medium">Block Time</th>
                <th className="px-3 py-3 font-medium">Confirmation</th>
                <th className="py-3 pl-3 pr-6 text-right font-medium">Copy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!walletCheck.valid ? (
                <tr>
                  <td colSpan={5} className="px-6 py-10 text-center text-slate-500">
                    No Solana wallet connected yet. Connect Phantom/Solflare or enter a Base58 public key to query on-chain signatures.
                  </td>
                </tr>
              ) : rpcError ? (
                <tr>
                  <td colSpan={5} className="px-6 py-10 text-center text-amber-700">
                    {rpcError}
                  </td>
                </tr>
              ) : onChainSigs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-10 text-center text-slate-500">
                    {loadingSigs
                      ? 'Fetching recent Solana signatures...'
                      : `No transactions recorded on ${network} for ${shortenAddress(walletAddress, 6)}.`}
                  </td>
                </tr>
              ) : (
                onChainSigs.map((item) => (
                  <tr key={item.signature} className="hover:bg-slate-50/80">
                    <td className="py-3 pl-6 pr-3 font-mono text-slate-900 whitespace-nowrap">
                      {shortenAddress(item.signature, 10)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                      {item.slot.toLocaleString()}
                    </td>
                    <td className="px-3 py-3 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                      {item.blockTime ? new Date(item.blockTime * 1000).toLocaleString() : '—'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span className={item.err ? 'text-red-600 font-medium' : 'text-emerald-700 font-medium'}>
                        {item.err ? 'Error' : item.confirmationStatus || 'Confirmed'}
                      </span>
                    </td>
                    <td className="py-3 pl-3 pr-6 text-right">
                      <button
                        type="button"
                        onClick={() => copySignature(item.signature, item.signature)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 font-mono text-[11px] text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        <Copy className="h-3 w-3" />
                        {copiedId === item.signature ? 'Copied' : 'Copy'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
