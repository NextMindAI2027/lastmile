import { useMemo } from 'react';
import { walletService } from '../services/wallet.service';

export default function WalletQrCode() {
  const modules = useMemo(() => walletService.createWalletConnectQr(), []);

  return (
    <svg
      className="qr-code"
      id="wcQrCode"
      viewBox="0 0 29 29"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Código QR para conectar WalletConnect"
    >
      <rect width="29" height="29" fill="white" />
      {modules.flatMap((row, y) =>
        row.map((isDark, x) =>
          isDark ? (
            <rect
              key={`${x}-${y}`}
              x={x}
              y={y}
              width="1"
              height="1"
              fill="#0a0e27"
            />
          ) : null,
        ),
      )}
    </svg>
  );
}
