import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Connection, LAMPORTS_PER_SOL, PublicKey, clusterApiUrl } from '@solana/web3.js';
import { createServer as createViteServer } from 'vite';
import {
  ASSET_META,
  FIAT_META,
  METHOD_STYLE,
  computeProviderQuotes,
  parseEstimatedFeePct,
} from './src/shared/providers.ts';
import type {
  FiatCurrency,
  MarketRatesResponse,
  OnChainSignature,
  OnrampProvider,
  OnrampQuoteRequest,
  OnrampSession,
  SolanaAsset,
  SolanaNetwork,
} from './src/shared/onrampTypes.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const PAYMEGATE_BASE_URL = 'https://api.paymegate.com';
const PAYMEGATE_API_KEY = process.env.PAYMEGATE_API_KEY || '';
const API_KEY_MASK = PAYMEGATE_API_KEY
  ? `${PAYMEGATE_API_KEY.slice(0, 12)}...${PAYMEGATE_API_KEY.slice(-4)}`
  : 'Not configured';

// Routing toggle overrides keyed by PaymeGate paymentMethod key
const routingPausedSet = new Set<string>();
// Local Solana signature verification overrides keyed by orderUUID
const verifiedSolanaTxMap = new Map<string, { txSignature: string; confirmedSlot?: number }>();

interface PaymeGateMethodRaw {
  key: string;
  displayName: string;
  minimumAmount: string;
  minimumCurrency: string;
  fees: string;
  status: string;
}

interface PaymeGateOrderRaw {
  orderUUID: string;
  externalId?: string;
  amount: string;
  currency: string;
  receivingWallet?: string;
  status: string;
  platformFeeAmount?: string;
  netAmount?: string;
  paymentMethodsKeys?: string[];
  checkoutUrl: string;
  directPaymentLink?: string;
  createdAt: string;
  updatedAt: string;
  metadata?: {
    network?: string;
    solanaWallet?: string;
    destinationWallet?: string;
    asset?: string;
  };
}

let cachedMethods: { data: OnrampProvider[]; expiresAt: number } | null = null;
let cachedRates: { data: MarketRatesResponse; expiresAt: number } | null = null;

async function paymegateRequest<T>(apiPath: string, init?: RequestInit): Promise<T> {
  if (!PAYMEGATE_API_KEY) {
    throw new Error('PAYMEGATE_API_KEY is not configured in server environment');
  }
  const resp = await fetch(`${PAYMEGATE_BASE_URL}${apiPath}`, {
    ...init,
    headers: {
      'X-API-Key': PAYMEGATE_API_KEY,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  const text = await resp.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`PaymeGate API returned non-JSON (${resp.status})`);
  }

  if (!resp.ok) {
    const errObj = parsed as { error?: { message?: string }; message?: string };
    throw new Error(
      errObj?.error?.message || errObj?.message || `PaymeGate API error (${resp.status})`,
    );
  }

  return parsed as T;
}

async function fetchLivePaymeGateProviders(force = false): Promise<OnrampProvider[]> {
  if (!force && cachedMethods && Date.now() < cachedMethods.expiresAt) {
    return cachedMethods.data.map((p) => ({ ...p, active: !routingPausedSet.has(p.id) }));
  }

  const res = await paymegateRequest<{
    success: boolean;
    data: { paymentMethods: PaymeGateMethodRaw[] };
  }>('/v1/payment-methods');

  const mapped: OnrampProvider[] = (res.data?.paymentMethods || []).map((m) => {
    const style = METHOD_STYLE[m.key];
    return {
      id: m.key,
      name: m.displayName,
      shortCode: style?.shortCode || m.displayName.slice(0, 2).toUpperCase(),
      accentHex: style?.accentHex || '#0F172A',
      minimumAmount: Number(m.minimumAmount) || 2,
      minimumCurrency: m.minimumCurrency || 'USD',
      feesDescription: m.fees || '1% + provider fee',
      status: m.status || 'AVAILABLE',
      estimatedFeePct: parseEstimatedFeePct(m.fees || '', m.key),
      active: !routingPausedSet.has(m.key),
    };
  });

  cachedMethods = { data: mapped, expiresAt: Date.now() + 60_000 };
  return mapped;
}

function mapOrderToSession(order: PaymeGateOrderRaw, providers: OnrampProvider[]): OnrampSession {
  const keys = order.paymentMethodsKeys || ['*'];
  const primaryKey = keys[0] || '*';
  const matchedProvider = providers.find((p) => p.id === primaryKey);
  const metaAsset = order.metadata?.asset;
  const asset: SolanaAsset =
    metaAsset && metaAsset in ASSET_META ? (metaAsset as SolanaAsset) : 'SOL';
  const network: SolanaNetwork =
    order.metadata?.network === 'devnet' ? 'devnet' : 'mainnet-beta';
  const walletAddress =
    order.metadata?.solanaWallet ||
    order.metadata?.destinationWallet ||
    order.receivingWallet ||
    '';

  const verified = verifiedSolanaTxMap.get(order.orderUUID);

  return {
    id: order.orderUUID,
    externalId: order.externalId || order.orderUUID,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    providerId: primaryKey,
    providerName:
      primaryKey === '*'
        ? 'All PaymeGate Methods'
        : matchedProvider?.name || primaryKey,
    paymentMethodsKeys: keys,
    fiatCurrency: order.currency || 'USD',
    fiatAmount: Number(order.amount) || 0,
    platformFeeAmount: Number(order.platformFeeAmount) || 0,
    netAmount: Number(order.netAmount) || Number(order.amount) || 0,
    asset,
    walletAddress,
    network,
    status: verified ? 'VERIFIED_ONCHAIN' : order.status || 'UNPAID',
    checkoutUrl: order.checkoutUrl,
    directPaymentLink: order.directPaymentLink,
    txSignature: verified?.txSignature,
    confirmedSlot: verified?.confirmedSlot,
  };
}

async function fetchMarketRates(): Promise<MarketRatesResponse> {
  if (cachedRates && Date.now() < cachedRates.expiresAt) {
    return cachedRates.data;
  }

  const baseUsd: Record<SolanaAsset, number> = {
    SOL: ASSET_META.SOL.referenceUsd,
    USDC: ASSET_META.USDC.referenceUsd,
    USDT: ASSET_META.USDT.referenceUsd,
    JUP: ASSET_META.JUP.referenceUsd,
    BONK: ASSET_META.BONK.referenceUsd,
  };

  const fiatPerUsd: Record<FiatCurrency, number> = {
    USD: FIAT_META.USD.perUsd,
    EUR: FIAT_META.EUR.perUsd,
    GBP: FIAT_META.GBP.perUsd,
    CAD: FIAT_META.CAD.perUsd,
    AUD: FIAT_META.AUD.perUsd,
    JPY: FIAT_META.JPY.perUsd,
    SGD: FIAT_META.SGD.perUsd,
    BRL: FIAT_META.BRL.perUsd,
  };

  let source: 'live' | 'reference' = 'reference';

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const resp = await fetch(
      'https://api.coingecko.com/api/v3/simple/price?ids=solana,usd-coin,tether,jupiter-exchange-solana,bonk&vs_currencies=usd',
      { signal: controller.signal },
    );
    clearTimeout(timer);
    if (resp.ok) {
      const json = (await resp.json()) as Record<string, { usd?: number }>;
      if (json.solana?.usd) baseUsd.SOL = json.solana.usd;
      if (json['usd-coin']?.usd) baseUsd.USDC = json['usd-coin'].usd;
      if (json.tether?.usd) baseUsd.USDT = json.tether.usd;
      if (json['jupiter-exchange-solana']?.usd) baseUsd.JUP = json['jupiter-exchange-solana'].usd;
      if (json.bonk?.usd) baseUsd.BONK = json.bonk.usd;
      source = 'live';
    }
  } catch {
    // Fallback to reference prices if upstream rate endpoint is unreachable
  }

  const payload: MarketRatesResponse = {
    baseUsd,
    fiatPerUsd,
    source,
    updatedAt: new Date().toISOString(),
  };

  cachedRates = { data: payload, expiresAt: Date.now() + 60_000 };
  return payload;
}

async function startServer() {
  const app = express();
  app.use(express.json());

  // Live PaymeGate gateway config & payment methods
  app.get('/api/onramp/config', async (_req, res) => {
    try {
      const providers = await fetchLivePaymeGateProviders();
      res.json({
        sdk: 'PaymeGate Merchant API v1',
        solanaSdk: '@solana/web3.js',
        apiKeyConfigured: Boolean(PAYMEGATE_API_KEY),
        apiKeyMask: API_KEY_MASK,
        environment: 'live',
        totalProviders: providers.length,
        activeProviders: providers.filter((p) => p.active).length,
        providers,
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to reach PaymeGate API',
      });
    }
  });

  // Toggle local routing inclusion for a PaymeGate provider
  app.patch('/api/onramp/providers/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const { active } = req.body as { active?: boolean };
      const providers = await fetchLivePaymeGateProviders();
      const target = providers.find((p) => p.id === id);
      if (!target) {
        res.status(404).json({ error: 'Provider not found' });
        return;
      }

      const nextActive = typeof active === 'boolean' ? active : !target.active;
      if (nextActive) {
        routingPausedSet.delete(id);
      } else {
        routingPausedSet.add(id);
      }
      target.active = nextActive;

      res.json({
        provider: target,
        activeProviders: providers.filter((p) => p.active && !routingPausedSet.has(p.id)).length,
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to update provider state',
      });
    }
  });

  // Activate all live PaymeGate providers in router
  app.post('/api/onramp/providers/activate-all', async (_req, res) => {
    try {
      routingPausedSet.clear();
      const providers = await fetchLivePaymeGateProviders(true);
      res.json({
        activeProviders: providers.length,
        providers,
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to refresh PaymeGate providers',
      });
    }
  });

  // Live quotes across all PaymeGate payment methods
  app.post('/api/onramp/quotes', async (req, res) => {
    const body = req.body as Partial<OnrampQuoteRequest>;
    const fiatCurrency: FiatCurrency =
      body.fiatCurrency && body.fiatCurrency in FIAT_META ? body.fiatCurrency : 'USD';
    const asset: SolanaAsset =
      body.asset && body.asset in ASSET_META ? body.asset : 'SOL';
    const fiatAmount = Number(body.fiatAmount);
    const network: SolanaNetwork = body.network === 'devnet' ? 'devnet' : 'mainnet-beta';
    const walletAddress =
      typeof body.walletAddress === 'string' ? body.walletAddress.trim() : '';

    if (!Number.isFinite(fiatAmount) || fiatAmount <= 0) {
      res.status(400).json({ error: 'fiatAmount must be a positive number' });
      return;
    }

    let walletValid = false;
    if (walletAddress) {
      try {
        const pk = new PublicKey(walletAddress);
        walletValid = PublicKey.isOnCurve(pk.toBytes());
      } catch {
        walletValid = false;
      }
    }

    try {
      const [providers, rates] = await Promise.all([
        fetchLivePaymeGateProviders(),
        fetchMarketRates(),
      ]);

      const quotes = computeProviderQuotes(
        providers,
        { fiatCurrency, fiatAmount, asset, walletAddress, network },
        rates.baseUsd,
        rates.fiatPerUsd,
      );

      res.json({
        apiKeyMask: API_KEY_MASK,
        walletValid,
        rateSource: rates.source,
        quotes,
        activeProviders: providers.filter((p) => p.active).length,
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Failed to load PaymeGate quotes',
      });
    }
  });

  // Fetch real PaymeGate merchant orders
  app.get('/api/onramp/sessions', async (_req, res) => {
    try {
      const [providers, ordersResp] = await Promise.all([
        fetchLivePaymeGateProviders(),
        paymegateRequest<{
          success?: boolean;
          data?: { items?: PaymeGateOrderRaw[]; orders?: PaymeGateOrderRaw[] };
          orders?: PaymeGateOrderRaw[];
        }>('/v1/orders?page=1&pageSize=25'),
      ]);

      const rawOrders = ordersResp.data?.items || ordersResp.data?.orders || ordersResp.orders || [];
      const sessions = rawOrders.map((o) => mapOrderToSession(o, providers));
      res.json({ sessions });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Failed to fetch PaymeGate orders',
      });
    }
  });

  // Create a real PaymeGate order via POST https://api.paymegate.com/v1/orders
  app.post('/api/onramp/sessions', async (req, res) => {
    const body = req.body as {
      providerId?: string;
      fiatCurrency?: FiatCurrency;
      fiatAmount?: number;
      asset?: SolanaAsset;
      walletAddress?: string;
      network?: SolanaNetwork;
      customerEmail?: string;
      customerName?: string;
    };

    const walletAddress = (body.walletAddress || '').trim();
    try {
      new PublicKey(walletAddress);
    } catch {
      res.status(400).json({ error: 'Valid Solana destination address is required' });
      return;
    }

    const fiatCurrency: FiatCurrency =
      body.fiatCurrency && body.fiatCurrency in FIAT_META ? body.fiatCurrency : 'USD';
    const asset: SolanaAsset = body.asset && body.asset in ASSET_META ? body.asset : 'SOL';
    const fiatAmount = Number(body.fiatAmount);
    const network: SolanaNetwork = body.network === 'devnet' ? 'devnet' : 'mainnet-beta';
    const providerId = body.providerId || '*';

    if (!Number.isFinite(fiatAmount) || fiatAmount <= 0) {
      res.status(400).json({ error: 'Invalid fiat amount' });
      return;
    }

    try {
      const providers = await fetchLivePaymeGateProviders();
      const externalId = `onramp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const backUrl = process.env.APP_URL || 'https://paymegate.com/';

      const created = await paymegateRequest<{
        success?: boolean;
        data?: PaymeGateOrderRaw;
      } & Partial<PaymeGateOrderRaw>>('/v1/orders', {
        method: 'POST',
        body: JSON.stringify({
          externalId,
          amount: fiatAmount.toFixed(2),
          currency: fiatCurrency,
          paymentMethodsKeys: [providerId],
          backUrl,
          customer: {
            email: body.customerEmail || 'customer@paymegate.com',
            fullName: body.customerName || 'Solana Customer',
          },
          metadata: {
            network,
            blockchain: 'solana',
            solanaWallet: walletAddress,
            destinationWallet: walletAddress,
            asset,
            custodyMode: 'external-wallet-no-create',
            source: 'paymegate-onramp-connect',
          },
        }),
      });

      const rawOrder = (created.data || created) as PaymeGateOrderRaw;
      const session = mapOrderToSession(rawOrder, providers);
      res.status(201).json({ session });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'PaymeGate order creation failed',
      });
    }
  });

  // Refresh a single PaymeGate order status from /v1/orders
  app.get('/api/onramp/sessions/:id', async (req, res) => {
    const { id } = req.params;
    try {
      const [providers, ordersResp] = await Promise.all([
        fetchLivePaymeGateProviders(),
        paymegateRequest<{
          success?: boolean;
          data?: { items?: PaymeGateOrderRaw[]; orders?: PaymeGateOrderRaw[] };
          orders?: PaymeGateOrderRaw[];
        }>('/v1/orders?page=1&pageSize=50'),
      ]);
      const rawOrders = ordersResp.data?.items || ordersResp.data?.orders || ordersResp.orders || [];
      const found = rawOrders.find((o) => o.orderUUID === id);
      if (!found) {
        res.status(404).json({ error: 'Order not found on PaymeGate' });
        return;
      }
      res.json({ session: mapOrderToSession(found, providers) });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Failed to refresh order from PaymeGate',
      });
    }
  });

  // Verify an on-chain Solana transaction signature against @solana/web3.js RPC
  app.post('/api/onramp/sessions/:id/verify', async (req, res) => {
    const { id } = req.params;
    const { txSignature, network } = req.body as {
      txSignature?: string;
      network?: SolanaNetwork;
    };
    const cleanedSig = (txSignature || '').trim();
    if (!cleanedSig || cleanedSig.length < 32) {
      res.status(400).json({ error: 'Enter a valid Solana transaction signature to verify' });
      return;
    }

    const solNetwork: SolanaNetwork = network === 'devnet' ? 'devnet' : 'mainnet-beta';
    const connection = new Connection(clusterApiUrl(solNetwork), 'confirmed');

    try {
      const statusResp = await connection.getSignatureStatuses([cleanedSig], {
        searchTransactionHistory: true,
      });
      const status = statusResp.value[0];
      if (!status) {
        res.status(404).json({
          error: `Transaction signature was not found on Solana ${solNetwork}.`,
        });
        return;
      }
      if (status.err) {
        res.status(400).json({
          error: `On-chain transaction failed: ${JSON.stringify(status.err)}`,
        });
        return;
      }

      verifiedSolanaTxMap.set(id, {
        txSignature: cleanedSig,
        confirmedSlot: status.slot,
      });

      // Return updated session view
      const [providers, ordersResp] = await Promise.all([
        fetchLivePaymeGateProviders(),
        paymegateRequest<{
          data?: { items?: PaymeGateOrderRaw[]; orders?: PaymeGateOrderRaw[] };
          orders?: PaymeGateOrderRaw[];
        }>('/v1/orders?page=1&pageSize=50'),
      ]);
      const rawOrders = ordersResp.data?.items || ordersResp.data?.orders || ordersResp.orders || [];
      const found = rawOrders.find((o) => o.orderUUID === id);
      if (!found) {
        res.status(404).json({ error: 'Order not found on PaymeGate' });
        return;
      }

      res.json({ session: mapOrderToSession(found, providers) });
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? `Solana RPC verification failed: ${err.message}`
            : 'Unable to reach Solana RPC to verify signature',
      });
    }
  });

  // Validate Solana address & fetch on-chain balance via @solana/web3.js
  app.get('/api/solana/account/:network/:address', async (req, res) => {
    const { address } = req.params;
    const network: SolanaNetwork = req.params.network === 'devnet' ? 'devnet' : 'mainnet-beta';

    let publicKey: PublicKey;
    try {
      publicKey = new PublicKey(address.trim());
    } catch {
      res.status(400).json({
        valid: false,
        address,
        network,
        lamports: null,
        solBalance: null,
        executable: false,
        slot: null,
        rpcReachable: false,
        error: 'Invalid Solana Base58 public key',
      });
      return;
    }

    const connection = new Connection(clusterApiUrl(network), 'confirmed');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const [lamports, slot, accountInfo] = await Promise.race([
        Promise.all([
          connection.getBalance(publicKey),
          connection.getSlot(),
          connection.getAccountInfo(publicKey),
        ]),
        new Promise<never>((_, reject) => {
          controller.signal.addEventListener('abort', () => reject(new Error('RPC timeout')));
        }),
      ]);
      clearTimeout(timeout);

      res.json({
        valid: true,
        address: publicKey.toBase58(),
        network,
        lamports,
        solBalance: lamports / LAMPORTS_PER_SOL,
        executable: Boolean(accountInfo?.executable),
        slot,
        rpcReachable: true,
      });
    } catch {
      res.json({
        valid: true,
        address: publicKey.toBase58(),
        network,
        lamports: null,
        solBalance: null,
        executable: false,
        slot: null,
        rpcReachable: false,
        error: 'Valid Base58 address · Live RPC node unreachable',
      });
    }
  });

  // Fetch real on-chain transaction signatures for a Solana wallet
  app.get('/api/solana/signatures/:network/:address', async (req, res) => {
    const { address } = req.params;
    const network: SolanaNetwork = req.params.network === 'devnet' ? 'devnet' : 'mainnet-beta';

    let publicKey: PublicKey;
    try {
      publicKey = new PublicKey(address.trim());
    } catch {
      res.status(400).json({ error: 'Invalid Solana Base58 public key', signatures: [] });
      return;
    }

    const connection = new Connection(clusterApiUrl(network), 'confirmed');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4500);
      const raw = await Promise.race([
        connection.getSignaturesForAddress(publicKey, { limit: 12 }),
        new Promise<never>((_, reject) => {
          controller.signal.addEventListener('abort', () => reject(new Error('RPC timeout')));
        }),
      ]);
      clearTimeout(timeout);

      const signatures: OnChainSignature[] = raw.map((item) => ({
        signature: item.signature,
        slot: item.slot,
        blockTime: item.blockTime ?? null,
        confirmationStatus: item.confirmationStatus ?? null,
        err: item.err ? JSON.stringify(item.err) : null,
      }));

      res.json({ rpcReachable: true, signatures });
    } catch {
      res.json({
        rpcReachable: false,
        signatures: [],
        error: 'Unable to reach Solana RPC node for transaction history',
      });
    }
  });

  // Request a real on-chain Devnet SOL airdrop via @solana/web3.js
  app.post('/api/solana/devnet-airdrop', async (req, res) => {
    const { address } = req.body as { address?: string };
    let publicKey: PublicKey;
    try {
      publicKey = new PublicKey((address || '').trim());
    } catch {
      res.status(400).json({ error: 'Valid Solana Base58 address is required' });
      return;
    }

    const connection = new Connection(clusterApiUrl('devnet'), 'confirmed');
    try {
      const signature = await connection.requestAirdrop(publicKey, LAMPORTS_PER_SOL);
      const latest = await connection.getLatestBlockhash('confirmed');
      await connection.confirmTransaction(
        {
          signature,
          blockhash: latest.blockhash,
          lastValidBlockHeight: latest.lastValidBlockHeight,
        },
        'confirmed',
      );
      res.json({ signature, sol: 1, network: 'devnet' });
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? `Solana Devnet faucet request failed: ${err.message}`
            : 'Solana Devnet faucet unreachable or rate-limited',
      });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `PaymeGate Onramp Connect running on http://0.0.0.0:${PORT} (API key ${API_KEY_MASK})`,
    );
  });
}

startServer();
