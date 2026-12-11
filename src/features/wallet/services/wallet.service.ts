import type { WalletId, WalletViewModel } from '../models/wallet.model';

export const MOCK_WALLET_ADDRESS = '0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb';
export const WALLET_CONNECT_URI = 'wc:a7f3-9b2c-4d1e-8f5a@2?relay-protocol=irn&symKey=abc123';
export const WALLET_CONNECT_DELAY_MS = 1800;
export const WALLET_SIGNING_DELAY_MS = 2000;
export const WALLET_REDIRECT_DELAY_MS = 1500;

const WALLET_NAMES: Record<WalletId, string> = {
  metamask: 'MetaMask',
  walletconnect: 'WalletConnect',
  coinbase: 'Coinbase Wallet',
};

function abortError(): DOMException {
  return new DOMException('Operación cancelada', 'AbortError');
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }

    let timer = 0;

    const handleAbort = () => {
      window.clearTimeout(timer);
      reject(abortError());
    };

    timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', handleAbort);
      resolve();
    }, ms);

    signal?.addEventListener('abort', handleAbort, { once: true });
  });
}

function buildQrModules(seed: string, size: number): boolean[][] {
  const modules: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false),
  );

  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash << 5) - hash + seed.charCodeAt(index);
    hash &= hash;
  }

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const isFinderTL = x < 7 && y < 7;
      const isFinderTR = x >= size - 7 && y < 7;
      const isFinderBL = x < 7 && y >= size - 7;

      if (isFinderTL || isFinderTR || isFinderBL) {
        const localX = isFinderTR ? x - (size - 7) : x;
        const localY = isFinderBL ? y - (size - 7) : y;
        if (localX === 0 || localX === 6 || localY === 0 || localY === 6) {
          modules[y][x] = true;
        } else if (localX === 1 || localX === 5 || localY === 1 || localY === 5) {
          modules[y][x] = false;
        } else {
          modules[y][x] = true;
        }
      } else if (y === 6) {
        modules[y][x] = x % 2 === 0;
      } else if (x === 6) {
        modules[y][x] = y % 2 === 0;
      } else {
        hash = (hash * 1103515245 + 12345) & 0x7fffffff;
        modules[y][x] = hash % 3 === 0;
      }
    }
  }

  return modules;
}

export const walletService = {
  getPage(): Pick<WalletViewModel, 'page'> {
    return { page: 'wallet' };
  },

  getWalletName(wallet: WalletId): string {
    return WALLET_NAMES[wallet];
  },

  async connect(wallet: WalletId, signal?: AbortSignal): Promise<{ wallet: WalletId; address: string }> {
    await delay(WALLET_CONNECT_DELAY_MS, signal);
    return { wallet, address: MOCK_WALLET_ADDRESS };
  },

  async sign(signal?: AbortSignal): Promise<{ signature: string }> {
    await delay(WALLET_SIGNING_DELAY_MS, signal);
    return { signature: '0x9f2c41e8b7d3a6f05c1e8b2d4a7f9c3e6b1d8a5f2c4e7b0d3a6f9c2e5b8d1a4f' };
  },

  async copyText(text: string): Promise<void> {
    if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
      throw new Error('Portapapeles no disponible');
    }
    await navigator.clipboard.writeText(text);
  },

  isAbortError(error: unknown): boolean {
    return error instanceof DOMException && error.name === 'AbortError';
  },

  createWalletConnectQr(): boolean[][] {
    return buildQrModules('walletconnect-uri-2025', 29);
  },
};
