import type {
  OnrampProvider,
  OnrampQuote,
  OnrampQuoteRequest,
  OnrampSession,
  SolanaNetwork,
} from '../shared/onrampTypes';

export interface OnrampConfigResponse {
  sdk: string;
  solanaSdk: string;
  apiKeyConfigured: boolean;
  apiKeyMask: string;
  environment: string;
  totalProviders: number;
  activeProviders: number;
  providers: OnrampProvider[];
}

export interface QuoteBatchResponse {
  apiKeyMask: string;
  walletValid: boolean;
  rateSource: 'live' | 'reference';
  quotes: OnrampQuote[];
  activeProviders: number;
}

export class OnrampConnectClient {
  async getConfig(): Promise<OnrampConfigResponse> {
    const res = await fetch('/api/onramp/config');
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Failed to load PaymeGate configuration');
    }
    return res.json() as Promise<OnrampConfigResponse>;
  }

  async getQuotes(request: OnrampQuoteRequest): Promise<QuoteBatchResponse> {
    const res = await fetch('/api/onramp/quotes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Failed to fetch PaymeGate quotes');
    }
    return res.json() as Promise<QuoteBatchResponse>;
  }

  async toggleProvider(providerId: string, active?: boolean): Promise<{
    provider: OnrampProvider;
    activeProviders: number;
  }> {
    const res = await fetch(`/api/onramp/providers/${encodeURIComponent(providerId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active }),
    });
    if (!res.ok) throw new Error('Failed to update provider status');
    return res.json() as Promise<{ provider: OnrampProvider; activeProviders: number }>;
  }

  async activateAllProviders(): Promise<{ activeProviders: number; providers: OnrampProvider[] }> {
    const res = await fetch('/api/onramp/providers/activate-all', { method: 'POST' });
    if (!res.ok) throw new Error('Failed to activate all providers');
    return res.json() as Promise<{ activeProviders: number; providers: OnrampProvider[] }>;
  }

  async listSessions(): Promise<OnrampSession[]> {
    const res = await fetch('/api/onramp/sessions');
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Failed to fetch PaymeGate orders');
    }
    const data = (await res.json()) as { sessions: OnrampSession[] };
    return data.sessions;
  }

  async createSession(
    params: OnrampQuoteRequest & {
      providerId: string;
      customerEmail?: string;
      customerName?: string;
    },
  ): Promise<OnrampSession> {
    const res = await fetch('/api/onramp/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Failed to create PaymeGate order');
    }
    const data = (await res.json()) as { session: OnrampSession };
    return data.session;
  }

  async refreshSession(orderUUID: string): Promise<OnrampSession> {
    const res = await fetch(`/api/onramp/sessions/${encodeURIComponent(orderUUID)}`);
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Failed to refresh PaymeGate order');
    }
    const data = (await res.json()) as { session: OnrampSession };
    return data.session;
  }

  async verifySessionSignature(
    orderUUID: string,
    txSignature: string,
    network: SolanaNetwork,
  ): Promise<OnrampSession> {
    const res = await fetch(`/api/onramp/sessions/${encodeURIComponent(orderUUID)}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ txSignature, network }),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Failed to verify Solana transaction signature');
    }
    const data = (await res.json()) as { session: OnrampSession };
    return data.session;
  }
}

export const onrampConnect = new OnrampConnectClient();
