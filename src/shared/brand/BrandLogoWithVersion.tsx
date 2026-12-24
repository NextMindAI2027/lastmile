import { useId } from 'react';
import { APP_VERSION } from '../../utils/version';
import './brand-logo-version.css';

type Props = {
  wrapperClassName: string;
  imageClassName?: string;
  width?: number;
  height?: number;
  alt?: string;
  ariaLabel?: string;
};

export default function BrandLogoWithVersion({
  wrapperClassName,
  imageClassName = 'corporate-logo',
  width,
  height,
  alt = 'Logística Última Milla',
  ariaLabel = 'Envío Fácil',
}: Props) {
  const tooltipId = useId();
  return (
    <div
      className={`${wrapperClassName} brand-version-logo`}
      aria-label={`${ariaLabel}. Versión ${APP_VERSION}`}
      aria-describedby={tooltipId}
      tabIndex={0}
    >
      <img
        className={imageClassName}
        src="/logo-logistica-pin-rojo.svg"
        width={width}
        height={height}
        alt={alt}
      />
      <span className="brand-version-tooltip" id={tooltipId} role="tooltip">
        Versión {APP_VERSION}
      </span>
    </div>
  );
}
