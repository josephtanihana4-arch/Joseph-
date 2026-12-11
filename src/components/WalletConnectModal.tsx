import { useState } from 'react';
import { Check, Trash2, Wallet, X } from 'lucide-react';
import {
  getInjectedWallet,
  shortenAddress,
  validateSolanaAddress,
} from '../lib/solana';
import type { SolanaNetwork } from '../shared/onrampTypes';

interface WalletConnectModalProps {
  isOpen: boolean;
  currentAddress: string;
  recentWallets: string[];
  network: SolanaNetwork;
  onClose: () => void;
  onSelectWallet: (address: string, label: string) => void;
  onRemoveRecentWallet: (address: string) => void;
}

export function WalletConnectModal({
  isOpen,
  currentAddress,
  recentWallets,
  network,
  onClose,
  onSelectWallet,
  onRemoveRecentWallet,
}: WalletConnectModalProps) {
  const [manualInput, setManualInput] = useState(currentAddress);
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);

  if (!isOpen) return null;

  const injected = getInjectedWallet();

  const handleBrowserConnect = async () => {
    if (!injected) {
      setError('No browser wallet extension detected in this frame. Paste your Solana Base58 public key below.');
      return;
    }
    setConnecting(true);
    setError(null);
    try {
      const resp = await injected.provider.connect();
      const addr = resp.publicKey.toString();
      onSelectWallet(addr, injected.name);
      onClose();
    } catch {
      setError(`${injected.name} connection was cancelled or declined.`);
    } finally {
      setConnecting(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateSolanaAddress(manualInput);
    if (!check.valid || !check.normalized) {
      setError(check.error || 'Invalid Solana Base58 address');
      return;
    }
    onSelectWallet(check.normalized, 'Connected Wallet');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wallet-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 id="wallet-modal-title" className="text-lg font-semibold text-slate-900">
              Connect Solana Wallet
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Destination address verified with <code className="font-mono text-xs">@solana/web3.js</code>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-slate-900"
            aria-label="Close wallet dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          <button
            type="button"
            onClick={handleBrowserConnect}
            disabled={connecting}
            className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-left transition-colors hover:border-slate-300 hover:bg-slate-100 disabled:opacity-60"
          >
            <div className="flex items-center gap-3">
              <Wallet className="h-4 w-4 text-slate-700" />
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  {injected ? `Connect ${injected.name}` : 'Browser Extension (Phantom / Solflare)'}
                </div>
                <div className="text-xs text-slate-500">
                  {injected
                    ? 'Extension detected · Click to authorize'
                    : 'Not injected in this browser context · Enter address below'}
                </div>
              </div>
            </div>
            <span className="text-xs font-medium text-slate-700 whitespace-nowrap shrink-0">
              {connecting ? 'Connecting...' : 'Connect'}
            </span>
          </button>

          <form onSubmit={handleManualSubmit} className="space-y-2.5">
            <label htmlFor="manual-solana-address" className="block text-xs font-medium text-slate-700">
              Solana Base58 Public Key ({network})
            </label>
            <div className="flex gap-2">
              <input
                id="manual-solana-address"
                type="text"
                value={manualInput}
                onChange={(e) => {
                  setManualInput(e.target.value);
                  setError(null);
                }}
                placeholder="Paste your Solana wallet address..."
                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                Use Address
              </button>
            </div>
            {error && <p className="text-xs text-red-600">{error}</p>}
          </form>

          {recentWallets.length > 0 && (
            <div className="border-t border-slate-100 pt-4">
              <div className="mb-2.5 text-xs font-medium text-slate-500">
                Recently Connected Wallets
              </div>
              <div className="space-y-2">
                {recentWallets.map((addr) => {
                  const isSelected = currentAddress === addr;
                  return (
                    <div
                      key={addr}
                      className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 ${
                        isSelected
                          ? 'border-emerald-600 bg-emerald-50/40'
                          : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectWallet(addr, 'Connected Wallet');
                          onClose();
                        }}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <span className="truncate font-mono text-xs text-slate-800 tabular-nums">
                          {shortenAddress(addr, 8)}
                        </span>
                        {isSelected && <Check className="h-3.5 w-3.5 text-emerald-700 shrink-0" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveRecentWallet(addr)}
                        className="ml-2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        aria-label={`Remove ${shortenAddress(addr, 4)}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
