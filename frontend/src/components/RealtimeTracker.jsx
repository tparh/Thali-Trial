import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, MapPin, Bike, AlertCircle, Utensils, XCircle } from 'lucide-react';
import { socketService } from '../services/socketService.js';

const STATUS_STAGES = [
  { key: 'PENDING_RESTAURANT', label: 'Order Confirmed', desc: 'Sent to kitchen' },
  { key: 'PREPARING', label: 'Preparing', desc: 'Kitchen is cooking your food' },
  { key: 'READY_FOR_PICKUP', label: 'Ready for Pickup', desc: 'Food ready for delivery partner' },
  { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery', desc: 'Driver is on the way' },
  { key: 'DELIVERED', label: 'Delivered', desc: 'Enjoy your thali!' }
];

export const RealtimeTracker = ({ orderId, userToken, currentStatus = 'PENDING_RESTAURANT', onStatusChange }) => {
  const [orderStatus, setOrderStatus] = useState(currentStatus);
  const [driverLocation, setDriverLocation] = useState(null);
  const [connectionState, setConnectionState] = useState('DISCONNECTED');
  const [errorMessage, setErrorMessage] = useState(null);

  useEffect(() => {
    setOrderStatus(currentStatus);
  }, [currentStatus]);

  useEffect(() => {
    if (!orderId || !userToken) return;

    const socket = socketService.connect(userToken);
    setConnectionState('CONNECTING');

    socket.on('connect', () => {
      setConnectionState('CONNECTED');
      setErrorMessage(null);
    });

    socket.on('disconnect', () => {
      setConnectionState('DISCONNECTED');
    });

    socket.on('order:error', (err) => {
      setErrorMessage(err.message || 'Real-time update warning');
    });

    // Join target order room
    socketService.joinOrderRoom(
      orderId,
      (res) => console.log('Subscribed to order tracking room:', res.room),
      (err) => setErrorMessage(err.message)
    );

    // Listen to real-time status transitions
    socketService.onOrderStatusChanged((data) => {
      if (data.orderId === orderId || !data.orderId) {
        setOrderStatus(data.status);
        if (typeof onStatusChange === 'function') {
          onStatusChange(data.status);
        }
      }
    });

    // Listen to driver location stream
    socketService.onDriverLocationUpdated((data) => {
      if (data.orderId === orderId || !data.orderId) {
        setDriverLocation({
          latitude: data.latitude,
          longitude: data.longitude,
          heading: data.heading,
          timestamp: data.timestamp
        });
      }
    });

    return () => {
      socketService.disconnect();
    };
  }, [orderId, userToken]);

  const getStageIndex = (status) => {
    if (status === 'PENDING_PAYMENT') return 0;
    const idx = STATUS_STAGES.findIndex((s) => s.key === status);
    return idx >= 0 ? idx : 0;
  };

  const currentStageIdx = getStageIndex(orderStatus);
  const isCancelled = orderStatus === 'CANCELLED';

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl p-5 space-y-5">
      {/* Header & Connection Pill */}
      <div className="flex justify-between items-center border-b border-gray-800 pb-3">
        <div className="flex items-center gap-2">
          <Utensils size={18} className="text-amber-500" />
          <h4 className="font-bold text-white text-base">Live Order Tracker</h4>
        </div>
        <span
          className={`px-2.5 py-0.5 rounded-full text-xs font-semibold flex items-center gap-1.5 ${
            connectionState === 'CONNECTED' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
          }`}
        >
          <span className={`w-2 h-2 rounded-full ${connectionState === 'CONNECTED' ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
          {connectionState === 'CONNECTED' ? 'Live Connection' : connectionState}
        </span>
      </div>

      {errorMessage && (
        <div className="p-3 bg-red-900/30 border border-red-800 text-red-300 text-xs rounded-lg flex items-center gap-2">
          <AlertCircle size={16} /> {errorMessage}
        </div>
      )}

      {/* CANCELLED STATE */}
      {isCancelled ? (
        <div className="p-4 bg-red-950/40 border border-red-500/30 rounded-lg text-center space-y-1">
          <XCircle size={32} className="mx-auto text-red-400" />
          <h4 className="font-bold text-red-300 text-base">Order Cancelled</h4>
          <p className="text-xs text-gray-400">This order was cancelled and will not be prepared or delivered.</p>
        </div>
      ) : (
        /* STEP-BY-STEP PROGRESS TIMELINE */
        <div className="space-y-4">
          <div className="relative flex justify-between items-center">
            {/* Background connecting bar */}
            <div className="absolute left-0 top-1/2 -translate-y-1/2 w-full h-1 bg-gray-800 z-0" />
            <div
              className="absolute left-0 top-1/2 -translate-y-1/2 h-1 bg-amber-500 transition-all duration-500 z-0"
              style={{ width: `${(currentStageIdx / (STATUS_STAGES.length - 1)) * 100}%` }}
            />

            {STATUS_STAGES.map((stage, idx) => {
              const isPassed = idx <= currentStageIdx;
              const isCurrent = idx === currentStageIdx;
              return (
                <div key={stage.key} className="relative z-10 flex flex-col items-center">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs transition ${
                      isCurrent
                        ? 'bg-amber-500 text-black ring-4 ring-amber-500/20'
                        : isPassed
                        ? 'bg-emerald-500 text-white'
                        : 'bg-gray-800 text-gray-400 border border-gray-700'
                    }`}
                  >
                    {isPassed && !isCurrent ? <CheckCircle2 size={16} /> : idx + 1}
                  </div>
                  <span className={`text-[11px] font-semibold mt-1.5 hidden sm:block ${isCurrent ? 'text-amber-400 font-bold' : isPassed ? 'text-gray-200' : 'text-gray-500'}`}>
                    {stage.label}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Current Stage Guidance Banner */}
          <div className="p-3 bg-gray-800/60 rounded-lg border border-gray-800 flex items-center justify-between text-xs">
            <div>
              <span className="text-gray-400 block text-[11px]">Current Order Phase</span>
              <strong className="text-amber-400 font-bold text-sm">{STATUS_STAGES[currentStageIdx]?.label}</strong>
              <p className="text-gray-300 mt-0.5">{STATUS_STAGES[currentStageIdx]?.desc}</p>
            </div>
            {orderStatus === 'OUT_FOR_DELIVERY' && <Bike size={24} className="text-amber-400 animate-bounce" />}
            {orderStatus === 'PREPARING' && <Clock size={24} className="text-amber-400 animate-spin" />}
          </div>
        </div>
      )}

      {/* LIVE DRIVER TELEMETRY STREAM */}
      {!isCancelled && (
        <div className="pt-3 border-t border-gray-800">
          <h5 className="font-bold text-xs uppercase text-gray-400 mb-2 flex items-center gap-1.5">
            <MapPin size={14} className="text-emerald-400" /> Delivery Partner Telemetry
          </h5>

          {driverLocation ? (
            <div className="p-3 bg-emerald-950/20 border border-emerald-500/30 rounded-lg text-xs font-mono space-y-1">
              <div className="flex justify-between text-emerald-300 font-bold">
                <span>Driver GPS Location Active</span>
                <span>Heading: {driverLocation.heading ?? 0}°</span>
              </div>
              <div className="text-gray-300">
                Lat: {driverLocation.latitude.toFixed(5)} | Lng: {driverLocation.longitude.toFixed(5)}
              </div>
              <span className="text-[10px] text-gray-400 block mt-1">
                Last tick: {new Date(driverLocation.timestamp).toLocaleTimeString()}
              </span>
            </div>
          ) : orderStatus === 'OUT_FOR_DELIVERY' ? (
            <p className="text-xs text-amber-300 italic p-3 bg-gray-800/40 rounded-lg border border-gray-800">
              🛵 Delivery partner is assigned and on the way to your address. GPS telemetry active.
            </p>
          ) : orderStatus === 'READY_FOR_PICKUP' ? (
            <p className="text-xs text-gray-400 italic p-3 bg-gray-800/40 rounded-lg border border-gray-800">
              Food is packed and ready. Finding nearby delivery partner...
            </p>
          ) : (
            <p className="text-xs text-gray-500 italic p-3 bg-gray-800/20 rounded-lg border border-gray-800">
              Driver assignment & GPS map stream activates when order is ready for pickup.
            </p>
          )}
        </div>
      )}
    </div>
  );
};

export default RealtimeTracker;
