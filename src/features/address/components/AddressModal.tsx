import Location from '../../location/components/Location';
import type { AddressValue } from '../models/address.model';

type AddressModalProps = {
  open: boolean;
  targetLabel: string;
  initialValue?: Partial<AddressValue>;
  onClose: () => void;
  onValidated: (value: AddressValue) => void;
};

/**
 * Wrapper de compatibilidad: los formularios que ya usaban AddressModal
 * ahora cargan el componente Location, basado en Direccion.html.
 */
export default function AddressModal({ open, targetLabel, initialValue, onClose, onValidated }: AddressModalProps) {
  return (
    <Location
      open={open}
      targetLabel={targetLabel}
      initialValue={initialValue}
      onClose={onClose}
      onAccept={value => onValidated({
        departamento: value.departamento,
        ciudad: value.ciudad,
        direccion: value.direccion,
        indicacion: value.indicacion,
      })}
    />
  );
}
