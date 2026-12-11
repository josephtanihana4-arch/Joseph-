import { useMemo, useState } from 'react';
import { Check, Search } from 'lucide-react';
import type { OnrampProvider } from '../shared/onrampTypes';
import { ProviderBadge } from './ProviderBadge';

interface ProvidersDirectoryProps {
  providers: OnrampProvider[];
  togglingId: string | null;
  onToggleProvider: (id: string, active: boolean) => void;
  onActivateAll: () => void;
}

export function ProvidersDirectory({
  providers,
  togglingId,
  onToggleProvider,
  onActivateAll,
}: ProvidersDirectoryProps) {
  const [search, setSearch] = useState('');

  const activeCount = useMemo(() => providers.filter((p) => p.active).length, [providers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return providers.filter((p) => {
      if (q && !p.name.toLowerCase().includes(q) && !p.id.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [providers, search]);

  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-col gap-4 border-b border-slate-100 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            PaymeGate Payment Methods ({activeCount} / {providers.length})
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Synced live from <code className="font-mono">GET /v1/payment-methods</code>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search method or key..."
              aria-label="Search payment methods"
              className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-slate-900 focus:outline-none sm:w-52"
            />
          </div>

          {activeCount < providers.length ? (
            <button
              type="button"
              onClick={onActivateAll}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Check className="h-3.5 w-3.5" />
              Activate All {providers.length}
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap shrink-0">
              <Check className="h-3.5 w-3.5" />
              All {providers.length} active
            </span>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500">
              <th className="py-3 pl-6 pr-3 font-medium">Payment Method</th>
              <th className="px-3 py-3 font-medium">Method Key</th>
              <th className="px-3 py-3 font-medium">PaymeGate Status</th>
              <th className="px-3 py-3 font-medium">Fee Schedule</th>
              <th className="px-3 py-3 text-right font-medium">Minimum Order</th>
              <th className="py-3 pl-3 pr-6 text-right font-medium">Router State</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-6 py-10 text-center text-slate-500">
                  No PaymeGate payment methods match your search.
                </td>
              </tr>
            ) : (
              filtered.map((p) => (
                <tr key={p.id} className="transition-colors hover:bg-slate-50/80">
                  <td className="py-3 pl-6 pr-3">
                    <div className="flex items-center gap-2.5">
                      <ProviderBadge shortCode={p.shortCode} accentHex={p.accentHex} size="sm" />
                      <span className="font-semibold text-slate-900 whitespace-nowrap">{p.name}</span>
                    </div>
                  </td>
                  <td className="px-3 py-3 font-mono text-slate-700 whitespace-nowrap">{p.id}</td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    <span className={p.status === 'AVAILABLE' ? 'font-medium text-emerald-700' : 'text-amber-700'}>
                      {p.status}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-slate-600 whitespace-nowrap">{p.feesDescription}</td>
                  <td className="px-3 py-3 text-right font-mono text-slate-900 tabular-nums whitespace-nowrap">
                    {p.minimumAmount.toFixed(2)} {p.minimumCurrency}
                  </td>
                  <td className="py-3 pl-3 pr-6 text-right">
                    <button
                      type="button"
                      disabled={togglingId === p.id}
                      onClick={() => onToggleProvider(p.id, !p.active)}
                      className={`rounded-md border px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        p.active
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                      }`}
                    >
                      {p.active ? 'Active' : 'Paused'}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
