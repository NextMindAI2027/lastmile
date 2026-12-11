import type { AdminNode } from '../../../services/auth';
import { formatDate, formatNumber, roleClass, roleIcon, roleLabel } from '../utils/paneladmin.helpers';
import { AdminActivePill, AdminEmptyRow } from './AdminTableParts';

type Props = {
  nodes: AdminNode[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
};

export default function AdminNodesView({ nodes, loading, error, onRefresh }: Props) {
  const subtitle = loading
    ? 'Cargando nodos...'
    : error
      ? 'Error al cargar nodos'
      : `${formatNumber(nodes.length)} nodos con bc_node_id`;

  return (
    <div className="glass-card">
      <div className="card-header">
        <div>
          <div className="card-title">
            <span className="icon">⛓️</span>
            <span>Nodos de la red</span>
          </div>
          <div className="card-subtitle" id="adminNodesSubtitle">{subtitle}</div>
        </div>
        <div className="admin-toolbar">
          <button className="btn btn-ghost" id="adminNodesRefresh" type="button" onClick={onRefresh}>Actualizar</button>
        </div>
      </div>
      <div className="admin-table-wrapper">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Nodo</th>
              <th>Email</th>
              <th>Rol</th>
              <th>Estado</th>
              <th>ID de nodo</th>
              <th>Registro</th>
            </tr>
          </thead>
          <tbody id="adminNodesBody">
            {error ? (
              <AdminEmptyRow colSpan={6}>{error}</AdminEmptyRow>
            ) : loading && !nodes.length ? (
              <AdminEmptyRow colSpan={6}>Cargando nodos...</AdminEmptyRow>
            ) : !nodes.length ? (
              <AdminEmptyRow colSpan={6}>Sin nodos registrados</AdminEmptyRow>
            ) : nodes.map(node => (
              <tr key={node.id}>
                <td>
                  <div className="node-name-cell">
                    <div className={`node-icon ${roleClass(node.role)}`}>{roleIcon(node.role)}</div>
                    <span className="node-name-text">{node.name}</span>
                  </div>
                </td>
                <td className="admin-muted">{node.email}</td>
                <td><span className="admin-role">{roleLabel(node.role)}</span></td>
                <td><AdminActivePill active={node.is_active} /></td>
                <td><span className="admin-mono admin-node-id" title={node.bc_node_id}>{node.bc_node_id}</span></td>
                <td className="admin-muted">{formatDate(node.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
