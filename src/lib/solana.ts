import { PublicKey } from '@solana/web3.js';
import type {
  OnChainSignature,
  SolanaAccountSummary,
  SolanaNetwork,
} from '../shared/onrampTypes';

export interface InjectedSolanaProvider {
  isPhantom?: boolean;
  isSolflare?: boolean;
  publicKey?: { toString: () => string; toBase58?: () => string };
  connect: (opts?: { onlyIfTrusted?: boolean }) => Promise<{ publicKey: { toString: () => string } }>;
  disconnect: () => Promise<void>;
}

declare global {
  interface Window {
    solana?: InjectedSolanaProvider;
    solflare?: InjectedSolanaProvider;
  }
}

export function validateSolanaAddress(input: string): { valid: boolean; normalized?: string; error?: string } {
  const trimmed = input.trim();
  if (!trimmed) {
    return { valid: false, error: 'Enter or connect a Solana Base58 wallet address' };
  }
  try {
    const pk = new PublicKey(trimmed);
    const onCurve = PublicKey.isOnCurve(pk.toBytes());
    if (!onCurve) {
      return {
        valid: true,
        normalized: pk.toBase58(),
        error: 'Program-derived address (off-curve) detected',
      };
    }
    return { valid: true, normalized: pk.toBase58() };
  } catch {
    return { valid: false, error: 'Invalid Solana Base58 public key' };
  }
}

export function getInjectedWallet(): { name: string; provider: InjectedSolanaProvider } | null {
  if (typeof window === 'undefined') return null;
  if (window.solana?.isPhantom) {
    return { name: 'Phantom', provider: window.solana };
  }
  if (window.solflare?.isSolflare) {
    return { name: 'Solflare', provider: window.solflare };
  }
  if (window.solana) {
    return { name: 'Solana Wallet', provider: window.solana };
  }
  return null;
}

export function shortenAddress(addr: string, chars = 4): string {
  if (!addr || addr.length <= chars * 2 + 3) return addr;
  return `${addr.slice(0, chars)}...${addr.slice(-chars)}`;
}

export async function fetchSolanaAccount(
  address: string,
  network: SolanaNetwork,
): Promise<SolanaAccountSummary> {
  const res = await fetch(
    `/api/solana/account/${encodeURIComponent(network)}/${encodeURIComponent(address.trim())}`,
  );
  return res.json() as Promise<SolanaAccountSummary>;
}

export async function fetchSolanaSignatures(
  address: string,
  network: SolanaNetwork,
): Promise<{ rpcReachable: boolean; signatures: OnChainSignature[]; error?: string }> {
  const res = await fetch(
    `/api/solana/signatures/${encodeURIComponent(network)}/${encodeURIComponent(address.trim())}`,
  );
  return res.json() as Promise<{ rpcReachable: boolean; signatures: OnChainSignature[]; error?: string }>;
}

export async function requestDevnetAirdrop(
  address: string,
): Promise<{ signature: string; sol: number; network: 'devnet' }> {
  const res = await fetch('/api/solana/devnet-airdrop', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ address }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Devnet airdrop request failed');
  }
  return res.json() as Promise<{ signature: string; sol: number; network: 'devnet' }>;
}
