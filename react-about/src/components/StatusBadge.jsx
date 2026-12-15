import React from 'react';

const STATUS_CLASS_MAP = {
  available: 'status-chip--available',
  requested: 'status-chip--requested',
  completed: 'status-chip--urgent',
  cancelled: 'status-chip--error',
  read: 'status-chip--available',
  unread: 'status-chip--requested'
};

export default function StatusBadge({ id, status, label, className = '' }) {
  const key = String(status || '').toLowerCase().trim();
  const variantClass = STATUS_CLASS_MAP[key] || 'status-chip--requested';
  const defaultLabel = key ? key.charAt(0).toUpperCase() + key.slice(1) : 'Status';

  return (
    <span id={id} className={`status-chip ${variantClass} ${className}`.trim()}>
      {label || defaultLabel}
    </span>
  );
}
