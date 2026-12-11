import type {
  BlockchainNetworkSnapshot,
  BlockchainTransaction,
  VrificacionBlockChainViewModel,
} from '../models/vrificacionblockchain.model';

const networkSnapshot: BlockchainNetworkSnapshot = {
  connected: true,
  activeNodes: 3,
  totalNodes: 3,
  lastBlockNumber: 14589,
  initialBlockAgeSeconds: 12,
  consensus: true,
  nodes: [
    {
      id: 'remitente-juan',
      name: 'Remitente-Juan',
      icon: '👤',
      role: 'remitente',
      blocks: 14589,
      latencyMs: 12,
    },
    {
      id: 'transp-rapidos',
      name: 'Transp-Rápidos',
      icon: '🚚',
      role: 'transportista',
      blocks: 14589,
      latencyMs: 18,
    },
    {
      id: 'receptor-maria',
      name: 'Receptor-María',
      icon: '🏠',
      role: 'receptor',
      blocks: 14589,
      latencyMs: 15,
    },
  ],
  transactions: [
    {
      hash: '0x4f3a...9c2b',
      type: 'entrega',
      typeLabel: 'ENTREGA',
      confirmations: 24,
      totalNodes: 24,
      ageLabel: '12 seg',
      blockNumber: 14589,
    },
    {
      hash: '0x8b2d...4e1f',
      type: 'recogida',
      typeLabel: 'RECOGIDA',
      confirmations: 24,
      totalNodes: 24,
      ageLabel: '5 min',
      blockNumber: 14587,
    },
    {
      hash: '0xa1c9...7f3d',
      type: 'asignacion',
      typeLabel: 'ASIGNACIÓN',
      confirmations: 24,
      totalNodes: 24,
      ageLabel: '1 hora',
      blockNumber: 14572,
    },
    {
      hash: '0xc4e1...2b8a',
      type: 'puja',
      typeLabel: 'PUJA',
      confirmations: 24,
      totalNodes: 24,
      ageLabel: '2 horas',
      blockNumber: 14541,
    },
  ],
};

export const vrificacionblockchainService = {
  getPage(): Pick<VrificacionBlockChainViewModel, 'page'> {
    return { page: 'vrificacionblockchain' };
  },

  getNetworkSnapshot(): BlockchainNetworkSnapshot {
    return networkSnapshot;
  },

  findTransaction(hash: string): BlockchainTransaction | undefined {
    return networkSnapshot.transactions.find(transaction => transaction.hash === hash);
  },
};
