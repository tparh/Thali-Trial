import React from 'react';
import { CheckCircle2, AlertTriangle, XCircle, RefreshCw } from 'lucide-react';
import { Badge } from './Badge';
import './StatusIndicator.css';

export const StatusIndicator = ({ label, isHealthy, statusText, details, onRefresh, isLoading }) => {
  return (
    <div className="status-indicator-card">
      <div className="status-indicator-header">
        <div className="status-label-group">
          {isHealthy ? (
            <CheckCircle2 className="status-icon success" size={22} />
          ) : (
            <AlertTriangle className="status-icon warning" size={22} />
          )}
          <span className="status-label">{label}</span>
        </div>
        <Badge variant={isHealthy ? 'success' : 'warning'}>
          {statusText || (isHealthy ? 'HEALTHY' : 'UNAVAILABLE')}
        </Badge>
      </div>

      {details && (
        <div className="status-details">
          {Object.entries(details).map(([key, value]) => (
            <div key={key} className="status-detail-row">
              <span className="status-detail-key">{key}:</span>
              <span className="status-detail-val">{String(value)}</span>
            </div>
          ))}
        </div>
      )}

      {onRefresh && (
        <button
          type="button"
          className="status-refresh-btn"
          onClick={onRefresh}
          disabled={isLoading}
        >
          <RefreshCw className={isLoading ? 'spinning' : ''} size={14} />
          <span>Re-check Probe</span>
        </button>
      )}
    </div>
  );
};
