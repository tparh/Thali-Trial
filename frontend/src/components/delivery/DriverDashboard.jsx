import React, { useState, useEffect } from 'react';
import { apiClient, getAuthToken } from '../../services/apiClient';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { toast } from '../ui/Toast';
import { Navigation, MapPin, Truck, CheckCircle2, AlertTriangle } from 'lucide-react';
import { DriverSimulatorConsole } from '../DriverSimulatorConsole';

export function DriverDashboard({ user }) {
  const [profile, setProfile] = useState(null);
  const [offers, setOffers] = useState([]);
  const [activeDelivery, setActiveDelivery] = useState(null);
  const [loading, setLoading] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState(null);

  const fetchDriverState = async () => {
    if (!user || user.role !== 'DELIVERY_PARTNER') return;
    setLoading(true);
    setError(null);

    try {
      // 1. Fetch Profile
      try {
        const profRes = await apiClient('/api/v1/delivery/profile');
        setProfile(profRes.data);
      } catch (err) {
        if (err.status === 404) {
          // Auto-onboard default driver profile location to Nagpur (79.0882, 21.1458)
          const initRes = await apiClient('/api/v1/delivery/profile', {
            method: 'PATCH',
            body: { isOnline: true, longitude: 79.0882, latitude: 21.1458 }
          });
          setProfile(initRes.data);
        } else {
          throw err;
        }
      }

      // 2. Fetch Active Delivery
      const activeRes = await apiClient('/api/v1/delivery/active');
      setActiveDelivery(activeRes.data);

      // 3. Fetch Available Offers
      const offersRes = await apiClient('/api/v1/delivery/available-offers');
      setOffers(offersRes.data || []);
    } catch (err) {
      setError(err.message || 'Failed to load driver state');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDriverState();
    const interval = setInterval(() => {
      fetchDriverState();
    }, 8000);
    return () => clearInterval(interval);
  }, [user]);

  const toggleOnlineStatus = async () => {
    if (!profile) return;
    setUpdating(true);
    try {
      const newOnline = !profile.isOnline;
      const res = await apiClient('/api/v1/delivery/profile', {
        method: 'PATCH',
        body: {
          isOnline: newOnline,
          longitude: profile.currentLocation?.coordinates?.[0] || 79.0882,
          latitude: profile.currentLocation?.coordinates?.[1] || 21.1458
        }
      });
      setProfile(res.data);
      await fetchDriverState();
    } catch (err) {
      toast.error(`Failed to update status: ${err.message}`);
    } finally {
      setUpdating(false);
    }
  };

  const handleAcceptOffer = async (deliveryId) => {
    setUpdating(true);
    try {
      await apiClient(`/api/v1/delivery/offers/${deliveryId}/accept`, {
        method: 'POST'
      });
      await fetchDriverState();
    } catch (err) {
      if (err.status === 409) {
        toast.warning('Race Condition Conflict: Another driver accepted this delivery first!');
      } else {
        toast.error(err.message || 'Failed to accept offer');
      }
      await fetchDriverState();
    } finally {
      setUpdating(false);
    }
  };

  const handleUpdateProgress = async (deliveryId, status) => {
    setUpdating(true);
    try {
      await apiClient(`/api/v1/delivery/${deliveryId}/progress`, {
        method: 'PATCH',
        body: { status }
      });
      await fetchDriverState();
    } catch (err) {
      toast.error(`Update failed: ${err.message}`);
    } finally {
      setUpdating(false);
    }
  };

  if (!user || user.role !== 'DELIVERY_PARTNER') {
    return null;
  }

  const activeOrderId = activeDelivery ? (typeof activeDelivery.order === 'object' ? activeDelivery.order?._id : activeDelivery.order) : null;

  return (
    <Card title="Delivery Logistics Command Center" icon={Truck} subtitle="Manage driver online availability, nearby delivery offers, and real-time GPS streaming">
      {error && (
        <div className="error-banner flex items-center gap-2 p-3 mb-4 bg-red-900/40 text-red-300 rounded border border-red-700">
          <AlertTriangle size={18} /> {error}
        </div>
      )}

      {/* Driver Availability Header */}
      <div className="driver-profile-bar flex justify-between items-center bg-gray-800/60 p-4 rounded-lg border border-gray-800 mb-6">
        <div className="flex items-center gap-3">
          <div className={`p-2.5 rounded-full ${profile?.isOnline ? 'bg-emerald-500/20 text-emerald-400' : 'bg-gray-700 text-gray-400'}`}>
            <Navigation size={22} />
          </div>
          <div>
            <h4 className="font-bold">{user.name}</h4>
            <div className="flex items-center gap-2 text-xs text-gray-400 mt-0.5">
              <span>Status: <strong className={profile?.isOnline ? 'text-emerald-400' : 'text-gray-400'}>{profile?.status || 'OFFLINE'}</strong></span>
              <span>•</span>
              <span>Location: <code>{profile?.currentLocation?.coordinates ? `${profile.currentLocation.coordinates[1].toFixed(4)}°N, ${profile.currentLocation.coordinates[0].toFixed(4)}°E` : 'N/A'}</code></span>
            </div>
          </div>
        </div>

        <Button
          variant={profile?.isOnline ? 'danger' : 'primary'}
          size="sm"
          onClick={toggleOnlineStatus}
          disabled={updating}
        >
          {updating ? 'Updating...' : profile?.isOnline ? 'Go Offline' : 'Go Online'}
        </Button>
      </div>

      {/* Active Assignment Section */}
      {activeDelivery && (
        <div className="active-delivery-card bg-emerald-950/30 border border-emerald-500/40 p-4 rounded-lg mb-6 space-y-4">
          <div className="flex justify-between items-center border-b border-emerald-800/50 pb-2">
            <span className="text-xs uppercase font-bold text-emerald-400">Active Delivery Assignment</span>
            <Badge variant="info">{activeDelivery.status}</Badge>
          </div>

          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-xs text-gray-400">Pickup Location:</p>
              <p className="font-medium">{activeDelivery.pickupAddress?.street || 'Restaurant Location'}, {activeDelivery.pickupAddress?.city}</p>
            </div>
            <div>
              <p className="text-xs text-gray-400">Customer Delivery Address:</p>
              <p className="font-medium">{activeDelivery.deliveryAddress?.street}, {activeDelivery.deliveryAddress?.city}</p>
            </div>
          </div>

          <div className="progress-actions pt-2 flex gap-3">
            {activeDelivery.status === 'ASSIGNED' && (
              <Button
                variant="primary"
                className="w-full"
                onClick={() => handleUpdateProgress(activeDelivery._id, 'PICKED_UP')}
                disabled={updating}
              >
                Mark Picked Up from Restaurant
              </Button>
            )}
            {activeDelivery.status === 'PICKED_UP' && (
              <Button
                variant="success"
                className="w-full"
                onClick={() => handleUpdateProgress(activeDelivery._id, 'DELIVERED')}
                disabled={updating}
              >
                Mark Delivered to Customer
              </Button>
            )}
          </div>

          {/* Embedded Driver Telemetry GPS Simulator with visual journey route - only after picked up */}
          {activeOrderId && activeDelivery.status === 'PICKED_UP' && (() => {
            const isPickedUp = true;
            const driverLat = profile?.currentLocation?.coordinates?.[1] || 21.1408;
            const driverLng = profile?.currentLocation?.coordinates?.[0] || 79.0669;

            const restCoords = activeDelivery.restaurant?.location?.coordinates;
            const restLat = restCoords?.[1] ?? 21.1408;
            const restLng = restCoords?.[0] ?? 79.0669;

            // Default Nagpur customer destination offset
            const customerLat = 21.1458;
            const customerLng = 79.0882;

            const startLat = isPickedUp ? restLat : driverLat;
            const startLng = isPickedUp ? restLng : driverLng;
            const endLat = isPickedUp ? customerLat : restLat;
            const endLng = isPickedUp ? customerLng : restLng;

            return (
              <div className="mt-4 pt-3 border-t border-emerald-800/60 space-y-2">
                <div className="p-3 bg-gray-900/80 rounded-lg border border-emerald-500/30 text-xs flex justify-between items-center">
                  <span className="font-bold text-emerald-300">
                    {isPickedUp ? '🚗 Route Phase: Restaurant ➔ Customer Address' : '🚗 Route Phase: Driver ➔ Pickup Restaurant'}
                  </span>
                  <span className="text-gray-400 text-[11px]">Nagpur GPS Grid</span>
                </div>
                <DriverSimulatorConsole
                  orderId={activeOrderId}
                  driverToken={getAuthToken()}
                  startLat={startLat}
                  startLng={startLng}
                  endLat={endLat}
                  endLng={endLng}
                />
              </div>
            );
          })()}
        </div>
      )}

      {/* Available Delivery Offers Feed */}
      <div className="offers-section space-y-3">
        <div className="flex justify-between items-center">
          <h4 className="font-bold text-sm text-gray-300 uppercase">Available Nearby Offers ({offers.length})</h4>
          <Button size="xs" variant="secondary" onClick={fetchDriverState}>Refresh Feed</Button>
        </div>

        {!profile?.isOnline ? (
          <p className="p-4 bg-gray-900/50 rounded text-center text-sm text-gray-400 border border-gray-800">
            You are currently <strong>OFFLINE</strong>. Toggle your status online above to receive nearby delivery requests.
          </p>
        ) : offers.length === 0 ? (
          <p className="p-4 bg-gray-900/50 rounded text-center text-sm text-gray-400 border border-gray-800">
            No nearby delivery offers available right now.
          </p>
        ) : (
          <div className="offers-grid space-y-3">
            {offers.map((offer) => (
              <div key={offer._id} className="offer-item flex justify-between items-center p-3 bg-gray-900 border border-gray-800 rounded-lg">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-400">Offer #{offer._id.substring(0, 8)}</span>
                    <Badge variant="warning">OFFERED</Badge>
                  </div>
                  <p className="text-sm font-semibold mt-1">Delivery to: {offer.deliveryAddress?.street}, {offer.deliveryAddress?.city}</p>
                </div>

                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => handleAcceptOffer(offer._id)}
                  disabled={updating || !!activeDelivery}
                >
                  Accept Offer
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}
