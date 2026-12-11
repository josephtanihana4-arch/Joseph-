import { useState } from 'react';
import { Check, CheckCircle2, Copy, ExternalLink, Loader2, RefreshCw, X } from 'lucide-react';
import { onrampConnect } from '../lib/onramp-connect';
import { shortenAddress } from '../lib/solana';
import type { OnrampSession } from '../shared/onrampTypes';

interface CheckoutSessionModalProps {
  session: OnrampSession | null;
  onClose: () => void;
  onSessionUpdated: (updated: OnrampSession) => void;
  onViewLedger: () => void;
}

export function CheckoutSessionModal({
  session,
  onClose,
  onSessionUpdated,
  onViewLedger,
}: CheckoutSessionModalProps) {
  const [txInput, setTxInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedSig, setCopiedSig] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!session) return null;

  const handleRefreshStatus = async () => {
    setRefreshing(true);
    setError(null);
    try {
      const updated = await onrampConnect.refreshSession(session.id);
      onSessionUpdated(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to refresh order status');
    } finally {
      setRefreshing(false);
    }
  };

  const handleVerifyOnChain = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const updated = await onrampConnect.verifySessionSignature(
        session.id,
        txInput,
        session.network,
      );
      onSessionUpdated(updated);
      setTxInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify signature on Solana RPC');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyText = async (text: string, type: 'url' | 'sig') => {
    try {
      await navigator.clipboard.writeText(text);
      if (type === 'url') {
        setCopiedUrl(true);
        setTimeout(() => setCopiedUrl(false), 1800);
      } else {
        setCopiedSig(true);
        setTimeout(() => setCopiedSig(false), 1800);
      }
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-session-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 id="checkout-session-title" className="text-lg font-semibold text-slate-900">
              PaymeGate Order · {session.providerName}
            </h2>
            <p className="mt-1 font-mono text-xs text-slate-500">
              {session.id}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close order dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Order Summary */}
        <div className="mt-4 space-y-2.5 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-slate-500">Order Status</span>
            <span
              className={`font-mono text-xs font-semibold ${
                session.status === 'PAID' || session.status === 'VERIFIED_ONCHAIN'
                  ? 'text-emerald-700'
                  : 'text-slate-900'
              }`}
            >
              {session.status}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">Order Amount</span>
            <span className="font-mono font-medium text-slate-900 tabular-nums">
              {session.fiatAmount.toFixed(2)} {session.fiatCurrency}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">PaymeGate Platform Fee (1%)</span>
            <span className="font-mono text-slate-700 tabular-nums">
              {session.platformFeeAmount.toFixed(2)} {session.fiatCurrency}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">Net Order Value</span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {session.netAmount.toFixed(2)} {session.fiatCurrency}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">Solana Destination ({session.network})</span>
            <span className="font-mono text-xs text-slate-700">
              {session.walletAddress ? shortenAddress(session.walletAddress, 8) : '—'}
            </span>
          </div>
        </div>

        {/* Live PaymeGate Hosted Checkout Link */}
        <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-700">PaymeGate Hosted Checkout URL</span>
            <button
              type="button"
              onClick={() => handleCopyText(session.checkoutUrl, 'url')}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              {copiedUrl ? <Check className="h-3 w-3 text-emerald-700" /> : <Copy className="h-3 w-3" />}
              {copiedUrl ? 'Copied' : 'Copy URL'}
            </button>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[11px] text-slate-700 break-all">
            {session.checkoutUrl}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={session.directPaymentLink || session.checkoutUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap"
            >
              <span>Open PaymeGate Checkout</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            </a>
            <button
              type="button"
              disabled={refreshing}
              onClick={handleRefreshStatus}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh Status
            </button>
          </div>
        </div>

        {/* Optional On-Chain Signature Verification */}
        {!session.txSignature ? (
          <form onSubmit={handleVerifyOnChain} className="mt-5 space-y-2 border-t border-slate-100 pt-4">
            <label htmlFor="verify-tx-sig" className="block text-xs font-medium text-slate-700">
              Verify On-Chain Solana Signature ({session.network})
            </label>
            <div className="flex gap-2">
              <input
                id="verify-tx-sig"
                type="text"
                value={txInput}
                onChange={(e) => {
                  setTxInput(e.target.value);
                  setError(null);
                }}
                placeholder="Paste Solana tx signature after settlement..."
                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Verify RPC
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50/60 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Verified on Solana {session.network}
                {session.confirmedSlot ? ` · Slot ${session.confirmedSlot.toLocaleString()}` : ''}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <code className="truncate font-mono text-xs text-emerald-900">{session.txSignature}</code>
              <button
                type="button"
                onClick={() => handleCopyText(session.txSignature!, 'sig')}
                className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-white px-2.5 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-50 whitespace-nowrap shrink-0"
              >
                <Copy className="h-3 w-3" />
                {copiedSig ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        )}

        {error && <p className="mt-3 text-xs text-red-600">{error}</p>}

        <div className="mt-6 flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onViewLedger();
            }}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            View in Settlement Ledger
          </button>
        </div>
      </div>
    </div>
  );
}
