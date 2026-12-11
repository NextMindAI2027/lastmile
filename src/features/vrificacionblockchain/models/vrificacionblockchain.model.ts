import type { EntityId, ShipmentTimelineEvent } from '../../../models/domain.model';

export type BlockchainToastType = 'success' | 'info' | 'error';

export type BlockchainNodeRole = 'remitente' | 'transportista' | 'receptor';

export type BlockchainTransactionType = 'entrega' | 'recogida' | 'asignacion' | 'puja';

export interface BlockchainNode {
  readonly id: string;
  readonly name: string;
  readonly icon: string;
  readonly role: BlockchainNodeRole;
  readonly blocks: number;
  readonly latencyMs: number;
}

export interface BlockchainTransaction {
  readonly hash: string;
  readonly type: BlockchainTransactionType;
  readonly typeLabel: string;
  readonly confirmations: number;
  readonly totalNodes: number;
  readonly ageLabel: string;
  readonly blockNumber: number;
}

export interface BlockchainNetworkSnapshot {
  readonly connected: boolean;
  readonly activeNodes: number;
  readonly totalNodes: number;
  readonly lastBlockNumber: number;
  readonly initialBlockAgeSeconds: number;
  readonly consensus: boolean;
  readonly nodes: readonly BlockchainNode[];
  readonly transactions: readonly BlockchainTransaction[];
}

export interface VrificacionBlockChainViewModel {
  readonly page: 'vrificacionblockchain';
  shipmentId?: EntityId;
  blockNumber?: number;
  transactionId?: string;
  verificationStatus: 'pending' | 'verified' | 'invalid';
  events: ShipmentTimelineEvent[];
}
