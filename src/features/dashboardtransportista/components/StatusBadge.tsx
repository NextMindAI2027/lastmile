type Props = {
  variant: string;
  label: string;
};

export default function StatusBadge({ variant, label }: Props) {
  return (
    <span className={`status-badge ${variant}`}>
      <span className="status-dot" />
      {label}
    </span>
  );
}
