import React from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Clock } from 'lucide-react';

export function ValidityBadge({ validityStatus, label }) {
  if (validityStatus === 'expired' || validityStatus === 'overstay_breach') {
    return (
      <span className="badge badge-danger">
        <XCircle size={13} />
        {label || 'Expired'}
      </span>
    );
  }
  if (validityStatus === 'critical') {
    return (
      <span className="badge badge-danger">
        <AlertTriangle size={13} />
        {label || 'Critical (<30d)'}
      </span>
    );
  }
  if (
    validityStatus === 'expiring_soon' ||
    validityStatus === 'six_month_warning' ||
    validityStatus === 'overstay_warning' ||
    validityStatus === 'warning'
  ) {
    return (
      <span className="badge badge-warning">
        <Clock size={13} />
        {label || 'Expiring Soon'}
      </span>
    );
  }
  return (
    <span className="badge badge-valid">
      <CheckCircle2 size={13} />
      {label || 'Valid'}
    </span>
  );
}
