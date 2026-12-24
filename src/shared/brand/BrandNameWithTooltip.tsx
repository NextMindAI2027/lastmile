import { useId, type ReactNode } from 'react';
import { APP_VERSION } from '../../utils/version';
import './brand-name-tooltip.css';

const BRAND_SLOGAN = 'Círculo de Confianza';

type Props = {
  children: ReactNode;
  className?: string;
  as?: 'span' | 'strong' | 'div' | 'h1' | 'p';
};

export default function BrandNameWithTooltip({
  children,
  className,
  as: Tag = 'span',
}: Props) {
  const tooltipId = useId();
  return (
    <Tag
      className={`${className ? `${className} ` : ''}brand-name-tooltip`}
      aria-label={`Envío Fácil. ${BRAND_SLOGAN}. Versión ${APP_VERSION}`}
      aria-describedby={tooltipId}
      tabIndex={0}
    >
      {children}
      <span className="brand-name-tooltip-bubble" id={tooltipId} role="tooltip">
        <span className="brand-name-tooltip-slogan">{BRAND_SLOGAN}</span>
        <span className="brand-name-tooltip-version">Versión {APP_VERSION}</span>
      </span>
    </Tag>
  );
}
