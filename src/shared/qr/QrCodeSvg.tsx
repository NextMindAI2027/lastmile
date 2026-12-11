import { useMemo } from 'react';
import qrcode from '../../services/qrCode';

type Props = {
  value: string;
  className?: string;
  id?: string;
  title?: string;
  quietZone?: number;
  moduleColor?: string;
  backgroundColor?: string;
  errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H';
};

/**
 * Renderiza un QR estándar (legible por cualquier lector) como SVG en React.
 * Incluye la quiet zone de 4 módulos que exige la especificación.
 */
export default function QrCodeSvg({
  value,
  className,
  id,
  title = 'Código QR',
  quietZone = 4,
  moduleColor = '#0a0e27',
  backgroundColor = 'white',
  errorCorrectionLevel = 'M',
}: Props) {
  const matrix = useMemo(() => {
    const qr = qrcode(0, errorCorrectionLevel);
    qr.addData(value);
    qr.make();
    const count = qr.getModuleCount();
    const modules: Array<{ x: number; y: number }> = [];
    for (let row = 0; row < count; row += 1) {
      for (let column = 0; column < count; column += 1) {
        if (qr.isDark(row, column)) modules.push({ x: column, y: row });
      }
    }
    return { count, modules };
  }, [errorCorrectionLevel, value]);

  const fullSize = matrix.count + quietZone * 2;

  return (
    <svg
      id={id}
      className={className}
      viewBox={`${-quietZone} ${-quietZone} ${fullSize} ${fullSize}`}
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={title}
    >
      <title>{title}</title>
      <rect x={-quietZone} y={-quietZone} width={fullSize} height={fullSize} fill={backgroundColor} />
      {matrix.modules.map(module => (
        <rect
          key={`${module.x}-${module.y}`}
          x={module.x}
          y={module.y}
          width={1}
          height={1}
          fill={moduleColor}
        />
      ))}
    </svg>
  );
}
