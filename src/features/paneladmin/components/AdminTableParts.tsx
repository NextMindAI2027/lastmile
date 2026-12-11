import type { ReactNode } from 'react';
import { formatNumber, statusClass, statusLabel } from '../utils/paneladmin.helpers';

export function AdminEmptyRow({ colSpan, children }: { colSpan: number; children: ReactNode }) {
  return (
    <tr className="empty-row">
      <td colSpan={colSpan}>{children}</td>
    </tr>
  );
}

export function AdminStatusPill({ status }: { status: string }) {
  return <span className={`admin-pill ${statusClass(status)}`}>{statusLabel(status)}</span>;
}

export function AdminActivePill({ active }: { active: boolean }) {
  return <span className={`admin-pill ${active ? 'transito' : 'neutral'}`}>{active ? 'Activo' : 'Inactivo'}</span>;
}

export function AdminRatingValue({ average, count }: { average: number | null | undefined; count: number | null | undefined }) {
  if (!count) return <span className="admin-muted">—</span>;
  return (
    <>
      <span className="admin-strong">{Number(average).toFixed(1)}</span>{' '}
      <span className="admin-muted">({formatNumber(count)})</span>
    </>
  );
}
