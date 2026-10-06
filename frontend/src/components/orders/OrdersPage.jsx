import { useState, useEffect, useCallback } from 'react';
import { apiClient, getAuthToken } from '../../services/apiClient';
import { useCart } from '../../context/CartContext';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { ShoppingBag, Clock, CheckCircle2, AlertTriangle, CreditCard, ShieldCheck, Trash2, RefreshCw, Loader2 } from 'lucide-react';
import { RealtimeTracker } from '../RealtimeTracker';
import { rupeesToPaise } from '../../utils/money';

export function OrdersPage({ user, onRequireAuth }) {
  const { cart, updateQuantity, clearCart, subtotalInPaise, deliveryFeeInPaise, totalInPaise } = useCart();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [activePaymentSession, setActivePaymentSession] = useState(null);
  const [processingPayment, setProcessingPayment] = useState(false);
  const [error, setError] = useState(null);
  const [orderFilter, setOrderFilter] = useState('ALL'); // 'ALL' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED'
  const [orderBeingCancelled, setOrderBeingCancelled] = useState(null); // For debouncing cancel clicks

  const [address, setAddress] = useState({
    street: '123 Hanuman Nagar',
    city: 'Nagpur',
    state: 'MH',
    zipCode: '440024'
  });

  const fetchOrders = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await apiClient('/api/v1/orders/my-orders');
      const fetchedOrders = res.data?.orders || [];
      setOrders(fetchedOrders);
      if (!selectedOrder && fetchedOrders.length > 0) {
        setSelectedOrder(fetchedOrders[0]);
      }
    } catch (err) {
      setError(err.message || 'Failed to load order history');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      fetchOrders();
      const interval = setInterval(() => {
        fetchOrders();
      }, 10000); // Refresh every 10 seconds instead of 8 to reduce API calls
      return () => clearInterval(interval);
    }
  }, [user, fetchOrders]);

  const handleCheckoutAndPay = useCallback(async (e) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (cart.items.length === 0) {
      setError('Your cart is empty');
      return;
    }

    // Guard: ensure all cart item IDs are valid MongoDB ObjectIds (24-char hex)
    const isValidObjectId = (id) => /^[a-f\d]{24}$/i.test(String(id || ''));
    const invalidItems = cart.items.filter((i) => !isValidObjectId(i._id));
    if (invalidItems.length > 0) {
      clearCart();
      setError(
        'Your cart contained outdated preview items that cannot be ordered. Your cart has been cleared — please open the restaurant again and re-add items.'
      );
      return;
    }

    setPlacingOrder(true);
    setError(null);
    try {
      const orderPayload = {
        restaurantId: cart.restaurantId,
        items: cart.items.map((i) => ({ menuItemId: i._id, quantity: i.quantity })),
        deliveryAddress: address
      };

      const orderRes = await apiClient('/api/v1/orders', {
        method: 'POST',
        body: orderPayload
      });

      const newOrder = orderRes.data;

      const idempotencyKey = `pay_ik_${newOrder._id}_${Date.now()}`;
      const payRes = await apiClient('/api/v1/payments/initialize', {
        method: 'POST',
        body: {
          orderId: newOrder._id,
          idempotencyKey
        }
      });

      clearCart();
      setSelectedOrder(newOrder);
      setActivePaymentSession({
        order: newOrder,
        payment: payRes.data.payment,
        providerSession: payRes.data.providerSession
      });
    } catch (err) {
      const message = err.response?.data?.error?.message || err.message || 'Checkout failed';
      setError(message);
    } finally {
      setPlacingOrder(false);
    }
  }, [user, cart, address, clearCart]);


  const handleSimulateMockWebhook = useCallback(async (status) => {
    if (!activePaymentSession) return;
    setProcessingPayment(true);
    try {
      const { providerSession, order, payment } = activePaymentSession;

      const webhookPayload = {
        eventId: `evt_ui_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`,
        eventType: status === 'SUCCESS' ? 'payment.success' : 'payment.failed',
        providerPaymentId: providerSession.providerPaymentId,
        status,
        amountInPaise: payment.amountInPaise,
        reason: status === 'FAILED' ? 'Simulated card rejection' : undefined
      };

      await apiClient('/api/v1/payments/webhook', {
        method: 'POST',
        headers: {
          'x-webhook-signature': await generateClientHmacSignature(webhookPayload)
        },
        body: webhookPayload
      });

      setActivePaymentSession(null);
      await fetchOrders();

      // Get updated order details
      const updatedOrderRes = await apiClient(`/api/v1/orders/${order._id}`);
      setSelectedOrder(updatedOrderRes.data);
      void 0; // updated order applied to selection below
    } catch (err) {
      const message = err.message || 'Payment simulation failed';
      alert(`Payment Simulation Error: ${message}`);
    } finally {
      setProcessingPayment(false);
    }
  }, [activePaymentSession, fetchOrders]);

  const generateClientHmacSignature = useCallback(async (payload) => {
    const secret = 'mock_whsec_food_delivery_2026_super_secret';
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const signatureBuffer = await crypto.subtle.sign(
      'HMAC',
      key,
      encoder.encode(JSON.stringify(payload))
    );
    return Array.from(new Uint8Array(signatureBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }, []);

  const handleCancelOrder = useCallback(async (orderId) => {
    if (orderBeingCancelled) return; // Prevent rapid clicks
    if (!window.confirm('Are you sure you want to cancel this order?')) return;
    setOrderBeingCancelled(orderId);
    try {
      const res = await apiClient(`/api/v1/orders/${orderId}/cancel`, {
        method: 'POST',
        body: { reason: 'Cancelled by customer' }
      });
      const updatedOrder = res.data || { _id: orderId, status: 'CANCELLED' };

      // Update local state
      setOrders(prev => prev.map((o) => (o._id === orderId ? { ...o, status: 'CANCELLED' } : o)));
      if (selectedOrder?._id === orderId) {
        setSelectedOrder(prev => ({ ...prev, status: 'CANCELLED' }));
      }
      
      // Fix: clear payment UI if it belongs to the cancelled order
      if (activePaymentSession && activePaymentSession.order._id === orderId) {
        setActivePaymentSession(null);
      }
    } catch (err) {
      alert(err.message || 'Failed to cancel order');
    } finally {
      setOrderBeingCancelled(null);
    }
  }, []);

  const formatRupees = (paise) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(
      (paise || 0) / 100
    );

  const getStatusBadge = (status) => {
    switch (status) {
      case 'PENDING_PAYMENT':
        return <Badge variant="warning">Awaiting Payment</Badge>;
      case 'PENDING_RESTAURANT':
        return <Badge variant="info">Pending Confirmation</Badge>;
      case 'PREPARING':
        return <Badge variant="info">Preparing</Badge>;
      case 'READY_FOR_PICKUP':
        return <Badge variant="info">Ready for Pickup</Badge>;
      case 'OUT_FOR_DELIVERY':
        return <Badge variant="info">Out for Delivery</Badge>;
      case 'DELIVERED':
        return <Badge variant="success">Delivered</Badge>;
      case 'CANCELLED':
        return <Badge variant="danger">Cancelled</Badge>;
      default:
        return <Badge>{status}</Badge>;
    }
  };

  const filteredOrders = orders.filter((o) => {
    if (orderFilter === 'ACTIVE') return ['PENDING_PAYMENT', 'PENDING_RESTAURANT', 'PREPARING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'].includes(o.status);
    if (orderFilter === 'COMPLETED') return o.status === 'DELIVERED';
    if (orderFilter === 'CANCELLED') return o.status === 'CANCELLED';
    return true;
  });

  return (
    <div className="orders-container space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold text-white">Your Cart & Orders</h2>
        {user && (
          <Button size="sm" variant="secondary" onClick={fetchOrders}>
            <RefreshCw size={16} /> Refresh History
          </Button>
        )}
      </div>

      {error && (
        <div className="error-banner flex items-center gap-2 p-3 bg-red-900/40 text-red-300 rounded border border-red-700">
          <AlertTriangle size={18} /> {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Active Cart & Checkout */}
        <Card title="Active Cart & Checkout" icon={ShoppingBag}>
          {cart.items.length === 0 ? (
            <div className="empty-cart p-6 text-center text-gray-400 space-y-3">
              <ShoppingBag size={36} className="mx-auto text-amber-500/60" />
              <p className="font-semibold text-gray-300">Your cart is currently empty.</p>
              <p className="text-xs text-gray-500">Discover delicious thalis and dishes above to build your order.</p>
            </div>
          ) : (
            <form onSubmit={handleCheckoutAndPay} className="space-y-4">
              <div className="cart-header border-b border-gray-700 pb-2 flex justify-between items-center">
                <div>
                  <span className="text-[10px] font-semibold uppercase text-amber-400 block">Selected Kitchen</span>
                  <h4 className="text-base font-bold text-white">{cart.restaurantName}</h4>
                </div>
                <button type="button" onClick={clearCart} className="text-xs text-red-400 hover:underline">Clear Cart</button>
              </div>

              <div className="cart-items space-y-2 max-h-48 overflow-y-auto pr-1">
                {cart.items.map((item) => (
                  <div key={item._id} className="cart-item flex justify-between items-center p-2.5 bg-gray-800/60 rounded-lg border border-gray-800">
                    <div>
                      <p className="font-semibold text-sm text-white">{item.name}</p>
                      <p className="text-xs text-gray-400">{formatRupees(item.priceInPaise)} × {item.quantity}</p>
                    </div>
                    <div className="quantity-controls flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateQuantity(item._id, item.quantity - 1)}
                        className="w-6 h-6 flex items-center justify-center bg-gray-700 hover:bg-gray-600 rounded text-xs text-white font-bold"
                      >
                        {item.quantity === 1 ? <Trash2 size={12} className="text-red-400" /> : '-'}
                      </button>
                      <span className="text-sm font-bold w-4 text-center">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(item._id, item.quantity + 1)}
                        className="w-6 h-6 flex items-center justify-center bg-gray-700 hover:bg-gray-600 rounded text-xs text-white font-bold"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="address-section space-y-2 border-t border-gray-700 pt-3">
                <h5 className="font-semibold text-xs text-gray-300 uppercase">Delivery Address</h5>
                <input
                  type="text"
                  placeholder="Street Address"
                  value={address.street}
                  onChange={(e) => setAddress({ ...address, street: e.target.value })}
                  className="w-full p-2 bg-gray-900 border border-gray-700 rounded text-sm text-white"
                  required
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    placeholder="City"
                    value={address.city}
                    onChange={(e) => setAddress({ ...address, city: e.target.value })}
                    className="p-2 bg-gray-900 border border-gray-700 rounded text-sm text-white"
                    required
                  />
                  <input
                    type="text"
                    placeholder="State"
                    value={address.state}
                    onChange={(e) => setAddress({ ...address, state: e.target.value })}
                    className="p-2 bg-gray-900 border border-gray-700 rounded text-sm text-white"
                  />
                  <input
                    type="text"
                    placeholder="Zip"
                    value={address.zipCode}
                    onChange={(e) => setAddress({ ...address, zipCode: e.target.value })}
                    className="p-2 bg-gray-900 border border-gray-700 rounded text-sm text-white"
                  />
                </div>
              </div>

              <div className="totals-section border-t border-gray-700 pt-3 space-y-1 text-sm">
                <div className="flex justify-between text-gray-400 text-xs">
                  <span>Items Subtotal:</span>
                  <span>{formatRupees(subtotalInPaise)}</span>
                </div>
                <div className="flex justify-between text-gray-400 text-xs">
                  <span>Delivery Fee:</span>
                  <span>{formatRupees(deliveryFeeInPaise)}</span>
                </div>
                <div className="flex justify-between font-bold text-base border-t border-gray-800 pt-2 text-amber-400">
                  <span>Total Amount:</span>
                  <span>{formatRupees(totalInPaise)}</span>
                </div>
              </div>

              <Button
                type="submit"
                variant="primary"
                className="w-full mt-4"
                disabled={placingOrder}
              >
                {placingOrder ? (<> <Loader2 className="mr-2" size={16} /> Initializing Order...</>) : `Proceed to Pay • ${formatRupees(totalInPaise)}`}
              </Button>
            </form>
          )}
        </Card>

        {/* Order History */}
        <Card title="Order History & Tracking" icon={Clock}>
          {!user ? (
            <div className="p-6 text-center text-gray-400">
              <p>Sign in to view your order history and live status tracking.</p>
              <Button variant="primary" size="sm" className="mt-3" onClick={onRequireAuth}>
                Sign In / Register
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Filter Tabs */}
              <div className="flex gap-1.5 border-b border-gray-800 pb-2">
                {['ALL', 'ACTIVE', 'COMPLETED', 'CANCELLED'].map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={`px-3 py-1 text-xs font-semibold rounded-md transition ${orderFilter === f ? 'bg-amber-500 text-black font-bold' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'}`}
                    onClick={() => setOrderFilter(f)}
                  >
                    {f}
                  </button>
                ))}
              </div>

              {loading ? (
                <p className="p-4 text-gray-400 text-center text-sm">Loading orders...</p>
              ) : filteredOrders.length === 0 ? (
                <p className="p-4 text-gray-400 text-center text-xs italic">No orders found in this status filter.</p>
              ) : (
                <div className="orders-list space-y-2 max-h-[420px] overflow-y-auto pr-1">
                  {filteredOrders.map((order) => (
                    <div
                      key={order._id}
                      onClick={() => setSelectedOrder(order)}
                      className={`order-card p-3 rounded-lg border cursor-pointer transition ${selectedOrder?._id === order._id ? 'border-amber-500 bg-gray-800' : 'border-gray-800 bg-gray-900/50 hover:bg-gray-800/60'}`}
                    >
                      <div className="flex justify-between items-start">
                        <div>
                          <span className="text-[10px] text-gray-400 font-mono">#{order._id.substring(0, 8)}</span>
                          <h4 className="font-bold text-sm text-white">{order.restaurantSnapshot?.name || 'Kitchen'}</h4>
                        </div>
                        {getStatusBadge(order.status)}
                      </div>

                      <div className="flex justify-between items-center mt-2 text-xs">
                        <span className="text-gray-400">{new Date(order.createdAt).toLocaleDateString()}</span>
                        <span className="font-bold text-amber-400">{formatRupees(order.totalInPaise)}</span>
                      </div>

                      {(order.status === 'PENDING_PAYMENT' || order.status === 'PENDING_RESTAURANT') && (
                        <div className="mt-2 pt-2 border-t border-gray-800 flex justify-end">
                          <Button
                            size="xs"
                            variant="danger"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCancelOrder(order._id);
                            }}
                          >
                            Cancel Order
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </Card>
      </div>

      {/* Mock Payment Gateway Modal */}
      {activePaymentSession && (
        <div className="modal-backdrop fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50">
          <div className="modal-content bg-gray-900 border border-amber-500/50 rounded-xl p-6 max-w-md w-full space-y-4">
            <div className="flex items-center gap-2 text-amber-400 border-b border-gray-800 pb-3">
              <CreditCard size={24} />
              <div>
                <h3 className="text-lg font-bold text-white">Mock Payment Gateway</h3>
                <span className="text-xs text-gray-400">HMAC Signed Webhook Verification</span>
              </div>
            </div>

            <div className="payment-details space-y-2 text-xs bg-gray-800/60 p-3 rounded-lg border border-gray-800 font-mono">
              <div className="flex justify-between">
                <span className="text-gray-400">Order ID:</span>
                <span className="text-white">{activePaymentSession.order._id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Payment ID:</span>
                <span className="text-amber-300">{activePaymentSession.providerSession.providerPaymentId}</span>
              </div>
              <div className="flex justify-between font-bold text-sm border-t border-gray-700 pt-2 text-amber-400 font-sans">
                <span>Total Amount:</span>
                <span>{formatRupees(activePaymentSession.payment.amountInPaise)}</span>
              </div>
            </div>

            <div className="mock-actions space-y-2 pt-2">
              <Button
                variant="primary"
                className="w-full flex items-center justify-center gap-2"
                onClick={() => handleSimulateMockWebhook('SUCCESS')}
                disabled={processingPayment}
              >
                <ShieldCheck size={16} /> {processingPayment ? (<> <Loader2 size={16} className="mr-2" /> Confirming Payment...</>) : 'Complete Payment Success'}
              </Button>

              <Button
                variant="danger"
                className="w-full"
                onClick={() => handleSimulateMockWebhook('FAILED')}
                disabled={processingPayment}
              >
                Simulate Payment Failure
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Selected Order Details & Live Tracker View */}
      {selectedOrder && !activePaymentSession && (
        <Card title={`Order Details #${selectedOrder._id.substring(0, 8)}`} icon={CheckCircle2}>
          <div className="order-details-view space-y-4">
            <div className="flex justify-between items-center border-b border-gray-700 pb-3">
              <div>
                <h3 className="text-lg font-bold text-amber-400">{selectedOrder.restaurantSnapshot?.name}</h3>
                <p className="text-xs text-gray-400">Placed on: {new Date(selectedOrder.createdAt).toLocaleString()}</p>
              </div>
              {getStatusBadge(selectedOrder.status)}
            </div>

            <div className="snapshotted-items space-y-2">
              <h5 className="font-semibold text-xs uppercase text-gray-400">Items Ordered</h5>
              {selectedOrder.items.map((item, idx) => (
                <div key={idx} className="flex justify-between text-sm p-2 bg-gray-800/40 rounded-lg border border-gray-800">
                  <span className="text-white">{item.name} × {item.quantity}</span>
                  <span className="font-semibold text-emerald-400">{formatRupees(item.totalPriceInPaise)}</span>
                </div>
              ))}
            </div>

            <div className="order-breakdown text-xs border-t border-gray-800 pt-3 space-y-1">
              <div className="flex justify-between text-gray-400">
                <span>Subtotal:</span>
                <span>{formatRupees(selectedOrder.subtotalInPaise)}</span>
              </div>
              <div className="flex justify-between text-gray-400">
                <span>Delivery Fee:</span>
                <span>{formatRupees(selectedOrder.deliveryFeeInPaise)}</span>
              </div>
              <div className="flex justify-between font-bold text-amber-400 text-base border-t border-gray-800 pt-2">
                <span>Total Amount:</span>
                <span>{formatRupees(selectedOrder.totalInPaise)}</span>
              </div>
            </div>

            <div className="pt-2 border-t border-gray-800">
              <RealtimeTracker
                orderId={selectedOrder._id}
                userToken={getAuthToken()}
                currentStatus={selectedOrder.status}
                onStatusChange={(nextStatus) => {
                  setSelectedOrder((prev) => (prev ? { ...prev, status: nextStatus } : prev));
                  setOrders((prevList) =>
                    prevList.map((o) => (o._id === selectedOrder._id ? { ...o, status: nextStatus } : o))
                  );
                }}
              />
            </div>

            {(selectedOrder.status === 'PENDING_PAYMENT' || selectedOrder.status === 'PENDING_RESTAURANT') && (
              <Button variant="danger" className="w-full mt-2" onClick={() => handleCancelOrder(selectedOrder._id)}>
                Cancel Order
              </Button>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}