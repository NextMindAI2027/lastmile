import type { ReactNode } from 'react';

type FloatingFieldProps = {
  htmlFor: string;
  label: ReactNode;
  children: ReactNode;
  alwaysFloat?: boolean;
  multiline?: boolean;
  labelClassName?: string;
  className?: string;
};

export default function FloatingField({
  htmlFor,
  label,
  children,
  alwaysFloat = false,
  multiline = false,
  labelClassName = '',
  className = '',
}: FloatingFieldProps) {
  const classes = [
    'floating-field',
    alwaysFloat ? 'is-always-floating' : '',
    multiline ? 'is-multiline' : '',
    className,
  ].filter(Boolean).join(' ');
  const labelClasses = ['floating-label', labelClassName].filter(Boolean).join(' ');

  return (
    <div className={classes}>
      <label className={`form-label ${labelClasses}`} htmlFor={htmlFor}>{label}</label>
      {children}
    </div>
  );
}
