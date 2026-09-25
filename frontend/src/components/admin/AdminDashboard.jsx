import React, { useState, useEffect } from 'react';
import { ShieldAlert, Activity, Server, Database, CheckCircle, AlertTriangle, RefreshCw } from 'lucide-react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { apiClient } from '../../services/apiClient';

export function AdminDashboard({ user }) {
  const [healthData, setHealthData] = useState(null);
  const [metricsData, setMetricsData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchAdminStats = async () => {
    setLoading(true);
    setError(null);
    try {
      const [healthRes, metricsRes] = await Promise.all([
        apiClient('/api/v1/ready').catch(() => ({ data: { status: 'DEGRADED', database: { isHealthy: false } } })),
        apiClient('/api/v1/metrics').catch(() => ({ data: {} }))
      ]);
      setHealthData(healthRes.data || healthRes);
      setMetricsData(metricsRes.data || metricsRes);
    } catch (err) {
      setError(err.message || 'Failed to fetch admin telemetry');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdminStats();
  }, []);

  if (!user || user.role !== 'ADMIN') {
    return (
      <Card title="Access Restricted" icon={ShieldAlert}>
        <div className="p-6 text-center text-red-400">
          <AlertTriangle size={36} className="mx-auto mb-2 text-red-500" />
          <h3 className="font-bold text-lg">Admin Access Required</h3>
          <p className="text-sm text-gray-400">You must be logged in as an Administrator to access this command center.</p>
        </div>
      </Card>
    );
  }

  return (
    <Card title="Platform Administration Command Center" subtitle="System operational health, readiness, and metrics monitoring" icon={Activity}>
      <div className="flex justify-between items-center mb-4 pb-2 border-b border-gray-800">
        <span className="text-xs text-amber-400 font-bold uppercase tracking-wider">System Governance</span>
        <Button size="xs" variant="secondary" icon={RefreshCw} onClick={fetchAdminStats}>
          Refresh Diagnostics
        </Button>
      </div>

      {error && (
        <div className="p-3 bg-red-900/40 text-red-300 rounded border border-red-700 text-sm mb-4">
          {error}
        </div>
      )}

      {loading ? (
        <p className="p-6 text-center text-gray-400">Loading system metrics...</p>
      ) : (
        <div className="space-y-6">
          {/* Health & Status Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 bg-gray-900 border border-gray-800 rounded-xl space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-xs text-gray-400 font-semibold uppercase flex items-center gap-1.5">
                  <Server size={14} className="text-amber-500" /> API Health
                </span>
                <Badge variant="success">ONLINE</Badge>
              </div>
              <p className="text-2xl font-bold text-white">200 OK</p>
              <span className="text-xs text-gray-500 block">Express Service Running</span>
            </div>

            <div className="p-4 bg-gray-900 border border-gray-800 rounded-xl space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-xs text-gray-400 font-semibold uppercase flex items-center gap-1.5">
                  <Database size={14} className="text-emerald-400" /> Database Engine
                </span>
                <Badge variant={healthData?.database?.isHealthy ? 'success' : 'danger'}>
                  {healthData?.database?.status || (healthData?.database?.isHealthy ? 'CONNECTED' : 'DISCONNECTED')}
                </Badge>
              </div>
              <p className="text-lg font-bold text-emerald-400">{healthData?.database?.target || 'MongoDB Atlas'}</p>
              <span className="text-xs text-gray-500 block">Host: {healthData?.database?.host || 'Cloud Cluster'} • DB: {healthData?.database?.name || 'test'}</span>
            </div>

            <div className="p-4 bg-gray-900 border border-gray-800 rounded-xl space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-xs text-gray-400 font-semibold uppercase flex items-center gap-1.5">
                  <CheckCircle size={14} className="text-amber-400" /> Active Role
                </span>
                <Badge variant="warning">ADMIN</Badge>
              </div>
              <p className="text-lg font-bold text-amber-400">{user.name}</p>
              <span className="text-xs text-gray-500 block">{user.email}</span>
            </div>
          </div>

          {/* Metrics Telemetry Panel */}
          {metricsData && (
            <div className="p-4 bg-gray-900/60 border border-gray-800 rounded-xl space-y-3">
              <h4 className="font-bold text-sm text-gray-200">Realtime Metrics Telemetry</h4>
              <div className="bg-gray-950 p-3 rounded-lg font-mono text-xs text-emerald-400 overflow-x-auto border border-gray-800 max-h-64">
                <pre>{JSON.stringify(metricsData, null, 2)}</pre>
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
