export type WalletId = 'metamask' | 'walletconnect' | 'coinbase';

export type WalletConnectionStatus = 'idle' | 'connecting' | 'connected';

export type WalletSignStatus = 'idle' | 'signing' | 'signed';

export type WalletToastType = 'success' | 'info' | 'warning' | 'error';

export interface WalletOptionDefinition {
  readonly id: WalletId;
  readonly name: string;
  readonly description: string;
  readonly popular?: boolean;
}

export interface WalletToastState {
  message: string;
  type: WalletToastType;
}

export interface WalletConnection {
  wallet: WalletId;
  status: Exclude<WalletConnectionStatus, 'idle'>;
}

export interface WalletViewModel {
  readonly page: 'wallet';
  address: string | null;
  connectedWallet: WalletId | null;
  connectionStatus: WalletConnectionStatus;
  signStatus: WalletSignStatus;
}

export const WALLET_OPTIONS: readonly WalletOptionDefinition[] = [
  {
    id: 'metamask',
    name: 'MetaMask',
    description: 'Conectar wallet de navegador',
    popular: true,
  },
  {
    id: 'walletconnect',
    name: 'WalletConnect',
    description: 'Escanear QR con tu wallet móvil',
  },
  {
    id: 'coinbase',
    name: 'Coinbase Wallet',
    description: 'Conectar wallet',
  },
];
