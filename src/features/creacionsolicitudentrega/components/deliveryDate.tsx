import { useMemo } from 'react';
import FloatingField from './FloatingField';

export type DeliveryMeridiem = '' | 'am' | 'pm';
export type DeliveryDateError = '' | 'incomplete' | 'past';

export type DeliveryDateValue = {
  date: string;
  hour: string;
  minute: string;
  meridiem: DeliveryMeridiem;
};

export const EMPTY_DELIVERY_DATE: DeliveryDateValue = {
  date: '',
  hour: '',
  minute: '',
  meridiem: '',
};

const INCOMPLETE_ERROR_MESSAGE = 'Completa la fecha, la hora y a.m./p.m. para programar la entrega.';
const PAST_ERROR_MESSAGE = 'La fecha y hora de entrega debe ser igual o posterior a la fecha y hora actual.';

export function parseDeliveryDateValue(value: DeliveryDateValue): Date | null {
  if (!value.date || !value.hour || !value.minute || !value.meridiem) return null;
  const [year, month, day] = value.date.split('-').map(Number);
  const hour12 = Number(value.hour);
  const minutes = Number(value.minute);
  if (![year, month, day, hour12, minutes].every(Number.isFinite)) return null;
  if (hour12 < 1 || hour12 > 12 || minutes < 0 || minutes > 59) return null;
  const hours24 = (hour12 % 12) + (value.meridiem === 'pm' ? 12 : 0);
  const selected = new Date(year, month - 1, day, hours24, minutes, 0, 0);
  if (selected.getFullYear() !== year || selected.getMonth() !== month - 1 || selected.getDate() !== day) return null;
  return Number.isNaN(selected.getTime()) ? null : selected;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function todayInputValue(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

type DeliveryDateProps = {
  value: DeliveryDateValue;
  error: DeliveryDateError;
  onChange: (value: DeliveryDateValue) => void;
};

export default function DeliveryDate({ value, error, onChange }: DeliveryDateProps) {
  const selected = useMemo(() => parseDeliveryDateValue(value), [value]);

  const update = (patch: Partial<DeliveryDateValue>) => {
    onChange({ ...value, ...patch });
  };

  const hint = selected
    ? `Entrega programada: ${pad(selected.getDate())}/${pad(selected.getMonth() + 1)}/${selected.getFullYear()}, ${pad(selected.getHours() % 12 || 12)}:${pad(selected.getMinutes())} ${value.meridiem === 'pm' ? 'p.m.' : 'a.m.'}`
    : 'Selecciona la fecha, la hora y a.m./p.m.';

  const hasError = error !== '';
  const inputError = hasError ? ' error' : '';
  const errorMessage = error === 'past' ? PAST_ERROR_MESSAGE : INCOMPLETE_ERROR_MESSAGE;

  return (
    <div className="form-group">
      <label className="form-label" htmlFor="deliveryDate">
        Fecha y Hora de Entrega Deseada <span className="required">*</span>
      </label>
      <div className={`delivery-datetime-grid${hasError ? ' has-error' : ''}`}>
        <div className="delivery-datetime-field">
          <FloatingField htmlFor="deliveryDate" label="Fecha" alwaysFloat>
            <input
              type="date"
              className={`form-input${inputError}`}
              id="deliveryDate"
              name="deliveryDate"
              data-chatbot-control="deliveryDate"
              min={todayInputValue()}
              value={value.date}
              onChange={event => update({ date: event.target.value })}
              aria-invalid={hasError}
              required
            />
          </FloatingField>
        </div>
        <div className="delivery-datetime-field">
          <FloatingField htmlFor="deliveryHour" label="Hora">
            <input
              type="text"
              className={`form-input delivery-time-entry${inputError}`}
              id="deliveryHour"
              name="deliveryHour"
              data-chatbot-control="deliveryHour"
              inputMode="numeric"
              autoComplete="off"
              maxLength={2}
              pattern="0?[1-9]|1[0-2]"
              placeholder="HH"
              aria-label="Hora, de 1 a 12"
              aria-invalid={hasError}
              value={value.hour}
              onChange={event => update({ hour: event.target.value.replace(/\D/g, '').slice(0, 2) })}
              required
            />
          </FloatingField>
        </div>
        <div className="delivery-datetime-field">
          <FloatingField htmlFor="deliveryMinute" label="Minutos">
            <input
              type="text"
              className={`form-input delivery-time-entry${inputError}`}
              id="deliveryMinute"
              name="deliveryMinute"
              data-chatbot-control="deliveryMinute"
              inputMode="numeric"
              autoComplete="off"
              maxLength={2}
              pattern="[0-5]?[0-9]"
              placeholder="MM"
              aria-label="Minutos, de 00 a 59"
              aria-invalid={hasError}
              value={value.minute}
              onChange={event => update({ minute: event.target.value.replace(/\D/g, '').slice(0, 2) })}
              required
            />
          </FloatingField>
        </div>
        <div className="delivery-datetime-field">
          <FloatingField htmlFor="deliveryMeridiem" label="Meridiano" alwaysFloat>
            <select
              className={`form-input${inputError}`}
              id="deliveryMeridiem"
              name="deliveryMeridiem"
              data-chatbot-control="deliveryMeridiem"
              value={value.meridiem}
              onChange={event => update({ meridiem: event.target.value as DeliveryMeridiem })}
              aria-invalid={hasError}
              required
            >
              <option value="" disabled>Selecciona</option>
              <option value="am">a.m.</option>
              <option value="pm">p.m.</option>
            </select>
          </FloatingField>
        </div>
      </div>
      <div
        className={`form-hint${hasError ? ' delivery-date-error' : ''}`}
        id="deliveryDateTimeHint"
        role="status"
        style={hasError ? { color: 'var(--danger)' } : undefined}
      >
        {hasError ? errorMessage : hint}
      </div>
    </div>
  );
}
