export function Card({ title, value, subtitle, tone = 'blue', children, action }) {
  return <section className="card"><div className="card-head"><div><span className={`card-icon ${tone}`}>•</span>{title && <span className="card-label">{title}</span>}</div>{action}</div>{value !== undefined && <strong className="card-value">{value}</strong>}{subtitle && <p className="muted">{subtitle}</p>}{children}</section>
}

export function StatusBadge({ status }) {
  const normalized = status?.toUpperCase() || 'UNKNOWN'
  return <span className={`status status-${normalized.toLowerCase()}`}>{normalized}</span>
}

export function Loading({ label = 'Loading...' }) { return <div className="loading"><span className="spinner" />{label}</div> }
export function ErrorState({ message }) { return <div className="error-state">{message}</div> }
export function EmptyState({ title = 'No records found', text }) { return <div className="empty-state"><div className="empty-icon">—</div><h3>{title}</h3>{text && <p>{text}</p>}</div> }

export function Modal({ open, title, children, onClose, footer }) {
  if (!open) return null
  return <div className="modal-backdrop" role="presentation" onMouseDown={onClose}><div className="modal" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}><div className="modal-head"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Close">×</button></div><div className="modal-body">{children}</div>{footer && <div className="modal-footer">{footer}</div>}</div></div>
}

export function Toast({ toast }) {
  if (!toast) return null
  return <div className={`toast toast-${toast.type || 'success'}`}>{toast.message}</div>
}

export function Table({ columns, rows, rowKey = '_id', actions }) {
  return <div className="table-wrap"><table><thead><tr>{columns.map((column) => <th key={column.key}>{column.label}</th>)}{actions && <th>Actions</th>}</tr></thead><tbody>{rows.map((row, index) => <tr key={row[rowKey] || index}>{columns.map((column) => <td key={column.key}>{column.render ? column.render(row) : (row[column.key] ?? '—')}</td>)}{actions && <td>{actions(row)}</td>}</tr>)}</tbody></table></div>
}
