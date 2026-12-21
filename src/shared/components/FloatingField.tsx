import type { ReactNode } from 'react';

type FloatingFieldProps = {
  htmlFor: string;
  label: ReactNode;
  children: ReactNode;
  alwaysFloat?: boolean;
  multiline?: boolean;
  hasValue?: boolean;
  hasIcon?: boolean;
  className?: string;
  labelClassName?: string;
};

export default function FloatingField({
  htmlFor,
  label,
  children,
  alwaysFloat = false,
  multiline = false,
  hasValue = false,
  hasIcon = false,
  className = '',
  labelClassName = '',
}: FloatingFieldProps) {
  const classes = [
    'floating-field',
    alwaysFloat ? 'is-always-floating' : '',
    multiline ? 'is-multiline' : '',
    hasValue ? 'has-value' : '',
    hasIcon ? 'has-icon' : '',
    className,
  ].filter(Boolean).join(' ');
  const labelClasses = ['floating-label', labelClassName].filter(Boolean).join(' ');

  return (
    <div className={classes}>
      <label className={labelClasses} htmlFor={htmlFor}>{label}</label>
      {children}
    </div>
  );
}
