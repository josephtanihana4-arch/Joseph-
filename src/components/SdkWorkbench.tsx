import { useState } from 'react';
import { Check, Copy, Play } from 'lucide-react';
import { onrampConnect } from '../lib/onramp-connect';
import type {
  FiatCurrency,
  SolanaAsset,
  SolanaNetwork,
} from '../shared/onrampTypes';

interface SdkWorkbenchProps {
  apiKeyMask: string;
  activeProviders: number;
  totalProviders: number;
  fiatCurrency: FiatCurrency;
  fiatAmount: number;
  asset: SolanaAsset;
  selectedProviderId: string;
  walletAddress: string;
  network: SolanaNetwork;
}

export function SdkWorkbench({
  apiKeyMask,
  activeProviders,
  totalProviders,
  fiatCurrency,
  fiatAmount,
  asset,
  selectedProviderId,
  walletAddress,
  network,
}: SdkWorkbenchProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [testing, setTesting] = useState(false);
  const [apiResponse, setApiResponse] = useState<string | null>(null);

  const codeSnippet = `import { Connection, PublicKey, clusterApiUrl } from '@solana/web3.js';

// 1. Verify destination Solana wallet via @solana/web3.js
const destination = new PublicKey('${walletAddress}');
const connection = new Connection(clusterApiUrl('${network}'), 'confirmed');

// 2. Create live PaymeGate order (server-side with X-API-Key)
const response = await fetch('https://api.paymegate.com/v1/orders', {
  method: 'POST',
  headers: {
    'X-API-Key': process.env.PAYMEGATE_API_KEY!,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    externalId: \`onramp_\${Date.now()}\`,
    amount: '${fiatAmount.toFixed(2)}',
    currency: '${fiatCurrency}',
    paymentMethodsKeys: ['${selectedProviderId || '*'}'],
    metadata: {
      network: '${network}',
      blockchain: 'solana',
      solanaWallet: destination.toBase58(),
      asset: '${asset}',
      custodyMode: 'external-wallet-no-create',
    },
  }),
});

const order = await response.json();
console.log('Checkout URL:', order.data?.checkoutUrl ?? order.checkoutUrl);`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeSnippet);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleRunLiveQuotes = async () => {
    setTesting(true);
    try {
      const resp = await onrampConnect.getQuotes({
        fiatCurrency,
        fiatAmount,
        asset,
        walletAddress,
        network,
      });
      setApiResponse(
        JSON.stringify(
          {
            apiKeyMask: resp.apiKeyMask,
            walletValid: resp.walletValid,
            rateSource: resp.rateSource,
            activeProviders: resp.activeProviders,
            topQuotes: resp.quotes.filter((q) => q.available).slice(0, 4),
          },
          null,
          2,
        ),
      );
    } catch (err) {
      setApiResponse(
        JSON.stringify({ error: err instanceof Error ? err.message : 'Request failed' }, null, 2),
      );
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-slate-900">PaymeGate API Environment</h2>
        <p className="mt-1 text-xs text-slate-500">
          Server-side <code className="font-mono">X-API-Key</code> active for <code className="font-mono">api.paymegate.com</code>
        </p>

        <div className="mt-5 divide-y divide-slate-100 border-t border-slate-100 text-xs">
          <div className="flex items-center justify-between py-3">
            <span className="text-slate-500">Active Key ID</span>
            <code className="font-mono font-medium text-slate-900">{apiKeyMask}</code>
          </div>
          <div className="flex items-center justify-between py-3">
            <span className="text-slate-500">Live Payment Methods</span>
            <span className="font-mono font-medium text-emerald-700 tabular-nums">
              {activeProviders} / {totalProviders} Active
            </span>
          </div>
          <div className="flex items-center justify-between py-3">
            <span className="text-slate-500">Solana Web3 SDK</span>
            <code className="font-mono text-slate-900">@solana/web3.js ^1.98.0</code>
          </div>
          <div className="flex items-center justify-between py-3">
            <span className="text-slate-500">Merchant Endpoint</span>
            <code className="font-mono text-slate-900">api.paymegate.com/v1/orders</code>
          </div>
        </div>

        <div className="mt-5 border-t border-slate-100 pt-5">
          <button
            type="button"
            disabled={testing}
            onClick={handleRunLiveQuotes}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
          >
            <Play className="h-3.5 w-3.5" />
            {testing ? 'Querying PaymeGate...' : 'Query Live Payment Methods'}
          </button>

          {apiResponse && (
            <pre className="mt-4 max-h-72 overflow-auto rounded-lg border border-slate-200 bg-slate-950 p-4 font-mono text-[11px] leading-relaxed text-slate-100">
              {apiResponse}
            </pre>
          )}
        </div>
      </section>

      <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              PaymeGate v1 Order Integration
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Synced with your active checkout parameters
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedCode ? 'Copied' : 'Copy Code'}
          </button>
        </div>

        <pre className="mt-4 overflow-x-auto rounded-lg border border-slate-200 bg-slate-950 p-5 font-mono text-xs leading-relaxed text-slate-100">
          {codeSnippet}
        </pre>
      </section>
    </div>
  );
}
