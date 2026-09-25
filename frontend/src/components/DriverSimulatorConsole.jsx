// frontend/src/components/DriverSimulatorConsole.jsx
import React, { useState, useEffect, useRef } from 'react';
import { socketService } from '../services/socketService.js';

export const DriverSimulatorConsole = ({ orderId, driverToken, startLat = 12.9716, startLng = 77.5946, endLat = 12.9800, endLng = 77.6000 }) => {
  const [isSimulating, setIsSimulating] = useState(false);
  const [currentCoords, setCurrentCoords] = useState({ lat: startLat, lng: startLng });
  const [ackStatus, setAckStatus] = useState('IDLE');
  const [mode, setMode] = useState('SIMULATION'); // 'SIMULATION' or 'GEOLOCATION'
  const intervalRef = useRef(null);
  const stepRef = useRef(0);

  useEffect(() => {
    if (driverToken) {
      socketService.connect(driverToken);
    }

    return () => {
      stopSimulation();
      socketService.disconnect();
    };
  }, [driverToken]);

  const emitLocation = (lat, lng, heading = 90) => {
    socketService.sendDriverLocation(orderId, lat, lng, heading, (err, res) => {
      if (err) {
        setAckStatus(`ERROR: ${err.message}`);
      } else if (res && res.status === 'THROTTLED') {
        setAckStatus('THROTTLED (Rate limit 1/2s)');
      } else {
        setAckStatus(`OK (${new Date().toLocaleTimeString()})`);
      }
    });
  };

  const startSimulation = () => {
    setIsSimulating(true);
    stepRef.current = 0;

    // Emit 1 update every 2000ms (matching backend rate limit)
    intervalRef.current = setInterval(() => {
      stepRef.current += 1;
      const progress = (stepRef.current % 10) / 10;
      
      const newLat = startLat + (endLat - startLat) * progress;
      const newLng = startLng + (endLng - startLng) * progress;

      setCurrentCoords({ lat: newLat, lng: newLng });
      emitLocation(newLat, newLng, 45);
    }, 2000);
  };

  const stopSimulation = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setIsSimulating(false);
  };

  const handleManualEmit = () => {
    emitLocation(currentCoords.lat, currentCoords.lng, 0);
  };

  return (
    <div style={{ padding: '16px', border: '1px solid #cbd5e1', borderRadius: '8px', background: '#f8fafc', fontFamily: 'sans-serif' }}>
      <h3 style={{ margin: '0 0 12px 0', fontSize: '18px', color: '#0f172a' }}>Driver Telemetry Simulator Console</h3>

      <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
        <button
          onClick={() => setMode('SIMULATION')}
          style={{ padding: '6px 12px', borderRadius: '4px', border: 'none', background: mode === 'SIMULATION' ? '#2563eb' : '#e2e8f0', color: mode === 'SIMULATION' ? '#fff' : '#334155', fontWeight: 'bold', cursor: 'pointer' }}
        >
          Deterministic Path Mode
        </button>
      </div>

      <div style={{ background: '#ffffff', padding: '12px', borderRadius: '6px', border: '1px solid #e2e8f0', marginBottom: '12px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '13px', marginBottom: '8px' }}>
          <div>
            <label style={{ display: 'block', color: '#64748b' }}>Current Latitude:</label>
            <input
              type="number"
              step="0.0001"
              value={currentCoords.lat}
              onChange={(e) => setCurrentCoords({ ...currentCoords, lat: parseFloat(e.target.value) })}
              disabled={isSimulating}
              style={{ width: '100%', padding: '4px', borderRadius: '4px', border: '1px solid #cbd5e1' }}
            />
          </div>
          <div>
            <label style={{ display: 'block', color: '#64748b' }}>Current Longitude:</label>
            <input
              type="number"
              step="0.0001"
              value={currentCoords.lng}
              onChange={(e) => setCurrentCoords({ ...currentCoords, lng: parseFloat(e.target.value) })}
              disabled={isSimulating}
              style={{ width: '100%', padding: '4px', borderRadius: '4px', border: '1px solid #cbd5e1' }}
            />
          </div>
        </div>

        <div style={{ fontSize: '12px', color: '#475569', marginTop: '6px' }}>
          Server ACK: <span style={{ fontWeight: 'bold', color: ackStatus.includes('ERROR') ? '#dc2626' : ackStatus.includes('THROTTLED') ? '#d97706' : '#16a34a' }}>{ackStatus}</span>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '8px' }}>
        {!isSimulating ? (
          <button
            onClick={startSimulation}
            style={{ padding: '8px 16px', background: '#16a34a', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer' }}
          >
            ▶ Start Auto Stream (2s)
          </button>
        ) : (
          <button
            onClick={stopSimulation}
            style={{ padding: '8px 16px', background: '#dc2626', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer' }}
          >
            ⏹ Stop Stream
          </button>
        )}

        <button
          onClick={handleManualEmit}
          disabled={isSimulating}
          style={{ padding: '8px 16px', background: isSimulating ? '#cbd5e1' : '#475569', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: isSimulating ? 'not-allowed' : 'pointer' }}
        >
          ⚡ Emit Single GPS Update
        </button>
      </div>
    </div>
  );
};

export default DriverSimulatorConsole;
