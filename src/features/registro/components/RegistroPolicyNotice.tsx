import { Link } from 'react-router-dom';
import './registro-policy-notice.css';

type Props = {
  variant: 'loading' | 'error' | 'invitation-required';
  message?: string;
  onRetry?: () => void;
};

export default function RegistroPolicyNotice({ variant, message, onRetry }: Props) {
  const isLoading = variant === 'loading';
  const isError = variant === 'error';
  const title = isLoading
    ? 'Cargando registro'
    : isError
      ? 'No fue posible cargar el registro'
      : 'Registro solo por invitación';

  return (
    <div className="registro-policy-screen">
      <div className="registro-policy-card" role={isError ? 'alert' : 'status'}>
        <span className="registro-policy-brand">Envío Fácil · Círculo de Confianza</span>
        <h1>{title}</h1>
        {isLoading ? (
          <p>Consultando la configuración vigente del registro...</p>
        ) : isError ? (
          <p>{message || 'No fue posible consultar la política de registro. Intenta nuevamente.'}</p>
        ) : (
          <>
            <p>
              El registro de nuevos usuarios está disponible únicamente mediante un enlace de
              invitación válido.
            </p>
            <p>
              Si recibiste una invitación, ábrela desde el enlace o código QR que te compartieron.
            </p>
          </>
        )}
        {!isLoading && (
          <div className="registro-policy-actions">
            {isError && onRetry && (
              <button type="button" className="registro-policy-button primary" onClick={onRetry}>
                Reintentar
              </button>
            )}
            <Link
              to="/login"
              className={`registro-policy-button${isError && onRetry ? ' secondary' : ' primary'}`}
            >
              Ir a iniciar sesión
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
