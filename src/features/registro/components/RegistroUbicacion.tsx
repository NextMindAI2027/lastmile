import { useCallback, useEffect, useRef, useState } from 'react';
import type { RegistrationLocationInput } from '../../../services/auth';
import { REGISTRATION_LOCATION_REQUIRED_MESSAGE } from '../models/registro.model';
import './registro-ubicacion.css';

interface RegistroUbicacionProps {
  value: RegistrationLocationInput | null;
  onChange: (location: RegistrationLocationInput | null) => void;
}

type LocationStatus = 'requesting' | 'ready' | 'error';

function PinIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

export default function RegistroUbicacion({ value, onChange }: RegistroUbicacionProps) {
  const [status, setStatus] = useState<LocationStatus>(value ? 'ready' : 'requesting');
  const [error, setError] = useState('');
  const startedRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const requestLocation = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setStatus('error');
      setError(REGISTRATION_LOCATION_REQUIRED_MESSAGE);
      onChange(null);
      return;
    }

    setStatus('requesting');
    setError('');
    navigator.geolocation.getCurrentPosition(
      position => {
        if (!mountedRef.current) return;
        const location: RegistrationLocationInput = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy_m: Number.isFinite(position.coords.accuracy)
            ? position.coords.accuracy
            : null,
          captured_at: new Date().toISOString(),
        };
        onChange(location);
        setStatus('ready');
      },
      () => {
        if (!mountedRef.current) return;
        onChange(null);
        setStatus('error');
        setError(REGISTRATION_LOCATION_REQUIRED_MESSAGE);
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      },
    );
  }, [onChange]);

  useEffect(() => {
    if (value) {
      setStatus('ready');
      return;
    }
    if (startedRef.current) return;
    startedRef.current = true;
    requestLocation();
  }, [requestLocation, value]);

  return (
    <section className={`ru-location is-${status}`} aria-labelledby="registerLocationTitle">
      <div className="ru-location-heading">
        <span className="ru-location-icon">
          <PinIcon />
        </span>
        <div className="ru-location-copy">
          <div className="ru-location-title-row">
            <h2 id="registerLocationTitle">Ubicación de registro</h2>
            <span className="ru-location-required">Obligatoria</span>
          </div>
          <p>
            Capturamos la ubicación GPS desde la que se crea la cuenta para asociarla al registro
            del usuario.
          </p>
        </div>
      </div>

      <div className="ru-location-body" aria-live="polite">
        {status === 'requesting' && (
          <>
            <span className="ru-location-spinner" aria-hidden="true" />
            <span className="ru-location-status">Solicitando acceso a tu ubicación...</span>
          </>
        )}

        {status === 'ready' && value && (
          <>
            <span className="ru-location-check" aria-hidden="true">
              <CheckIcon />
            </span>
            <div className="ru-location-result">
              <strong>Ubicación capturada</strong>
              <span>
                {value.latitude.toFixed(5)}, {value.longitude.toFixed(5)}
                {value.accuracy_m != null ? ` · precisión ${Math.round(value.accuracy_m)} m` : ''}
              </span>
            </div>
            <button type="button" className="ru-location-button secondary" onClick={requestLocation}>
              Actualizar
            </button>
          </>
        )}

        {status === 'error' && (
          <>
            <span className="ru-location-warning" aria-hidden="true">!</span>
            <div className="ru-location-result" role="alert">
              <strong>{error || REGISTRATION_LOCATION_REQUIRED_MESSAGE}</strong>
              <span>Activa el GPS y permite el acceso a la ubicación en tu navegador.</span>
            </div>
            <button type="button" className="ru-location-button primary" onClick={requestLocation}>
              Activar ubicación
            </button>
          </>
        )}
      </div>
    </section>
  );
}
