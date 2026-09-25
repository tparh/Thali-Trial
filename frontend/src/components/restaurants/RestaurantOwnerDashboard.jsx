import React, { useState, useEffect } from 'react';
import { Store, Plus, MapPin, Navigation, Sliders, Utensils, ClipboardList, CheckCircle2, Clock, XCircle, AlertTriangle } from 'lucide-react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { apiClient } from '../../services/apiClient';
import { formatRupees, rupeesToPaise } from '../../utils/money';
import './RestaurantOwnerDashboard.css';

const CITY_COORDINATES = {
  Mumbai: [72.8361, 19.0596],
  Pune: [73.8478, 18.5308],
  Delhi: [77.2167, 28.6315],
  Hyderabad: [78.4483, 17.4126],
  Bengaluru: [77.6408, 12.9784]
};

export const RestaurantOwnerDashboard = ({ user }) => {
  const [activeTab, setActiveTab] = useState('orders'); // 'orders' | 'menu' | 'restaurants'
  const [restaurants, setRestaurants] = useState([]);
  const [selectedRestaurantId, setSelectedRestaurantId] = useState('');
  const [incomingOrders, setIncomingOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [menuItems, setMenuItems] = useState([]);
  const [activeMenuId, setActiveMenuId] = useState(null);
  const [loadingMenu, setLoadingMenu] = useState(false);

  const [loading, setLoading] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showAddItemForm, setShowAddItemForm] = useState(false);
  const [submittingItem, setSubmittingItem] = useState(false);

  const [newItemData, setNewItemData] = useState({
    name: '',
    description: '',
    priceRupees: '249.00',
    category: 'Main Course'
  });

  const [formData, setFormData] = useState({
    name: '',
    description: '',
    cuisines: 'North Indian, Punjabi',
    street: '24 Linking Road, Bandra West',
    city: 'Mumbai',
    state: 'MH',
    zipCode: '400050',
    deliveryRadiusKm: '5.0'
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const fetchMyRestaurants = async () => {
    setLoading(true);
    try {
      const res = await apiClient('/api/v1/restaurants/owner/my');
      const list = res.data?.restaurants || [];
      setRestaurants(list);
      if (list.length > 0 && !selectedRestaurantId) {
        setSelectedRestaurantId(list[0]._id);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchIncomingOrders = async () => {
    setLoadingOrders(true);
    try {
      const res = await apiClient('/api/v1/orders/restaurant-orders');
      setIncomingOrders(res.data?.orders || []);
    } catch (err) {
      console.error('Failed to fetch kitchen orders:', err);
    } finally {
      setLoadingOrders(false);
    }
  };

  const fetchRestaurantMenu = async (restaurantId) => {
    if (!restaurantId) return;
    setLoadingMenu(true);
    try {
      const menuRes = await apiClient(`/api/v1/restaurants/${restaurantId}/menus`);
      const menus = menuRes.data?.menus || [];
      if (menus.length > 0) {
        setActiveMenuId(menus[0]._id);
        const itemsRes = await apiClient(`/api/v1/public/menus/${menus[0]._id}/items`);
        setMenuItems(itemsRes.data?.items || []);
      } else {
        // Auto-create menu for owner if missing
        const newMenuRes = await apiClient('/api/v1/menus', {
          method: 'POST',
          body: { restaurantId, name: 'Main Menu', description: 'Restaurant Specialties' }
        });
        setActiveMenuId(newMenuRes.data?._id);
        setMenuItems([]);
      }
    } catch (err) {
      console.error('Failed to load menu:', err);
    } finally {
      setLoadingMenu(false);
    }
  };

  useEffect(() => {
    fetchMyRestaurants();
    fetchIncomingOrders();
    const interval = setInterval(() => {
      fetchIncomingOrders();
    }, 8000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (selectedRestaurantId && activeTab === 'menu') {
      fetchRestaurantMenu(selectedRestaurantId);
    }
  }, [selectedRestaurantId, activeTab]);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const payload = {
        name: formData.name,
        description: formData.description,
        cuisines: formData.cuisines.split(',').map((c) => c.trim()),
        address: {
          street: formData.street,
          city: formData.city,
          state: formData.state,
          zipCode: formData.zipCode
        },
        location: { type: 'Point', coordinates: CITY_COORDINATES[formData.city] || CITY_COORDINATES.Mumbai },
        deliveryRadiusKm: parseFloat(formData.deliveryRadiusKm)
      };

      await apiClient('/api/v1/restaurants', {
        method: 'POST',
        body: payload
      });

      setShowCreateForm(false);
      fetchMyRestaurants();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddItemSubmit = async (e) => {
    e.preventDefault();
    if (!activeMenuId) return;
    setSubmittingItem(true);
    try {
      await apiClient(`/api/v1/menus/${activeMenuId}/items`, {
        method: 'POST',
        body: {
          name: newItemData.name,
          description: newItemData.description,
          priceInPaise: rupeesToPaise(newItemData.priceRupees),
          category: newItemData.category
        }
      });
      setShowAddItemForm(false);
      setNewItemData({ name: '', description: '', priceRupees: '249.00', category: 'Main Course' });
      await fetchRestaurantMenu(selectedRestaurantId);
    } catch (err) {
      alert(`Failed to add item: ${err.message}`);
    } finally {
      setSubmittingItem(false);
    }
  };

  const toggleItemAvailability = async (item) => {
    const nextState = !item.isAvailable;
    setMenuItems((prev) =>
      prev.map((i) => (i._id === item._id ? { ...i, isAvailable: nextState } : i))
    );
    try {
      const menuId = item.menu?._id || item.menu || activeMenuId;
      await apiClient(`/api/v1/menus/${menuId}/items/${item._id}`, {
        method: 'PATCH',
        body: { isAvailable: nextState }
      });
    } catch (err) {
      setMenuItems((prev) =>
        prev.map((i) => (i._id === item._id ? { ...i, isAvailable: item.isAvailable } : i))
      );
      alert(`Failed to update item availability: ${err.message}`);
    }
  };

  const updateOrderStatus = async (orderId, newStatus) => {
    try {
      await apiClient(`/api/v1/orders/${orderId}/status`, {
        method: 'PATCH',
        body: { status: newStatus }
      });
      await fetchIncomingOrders();
    } catch (err) {
      alert(`Status update failed: ${err.message}`);
    }
  };

  const toggleOrderStatus = async (restaurant) => {
    try {
      await apiClient(`/api/v1/restaurants/${restaurant._id}`, {
        method: 'PATCH',
        body: { isAcceptingOrders: !restaurant.isAcceptingOrders }
      });
      fetchMyRestaurants();
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <Card
      title="Kitchen & Restaurant Operations Command Center"
      subtitle="Manage incoming orders, menu items, and restaurant availability"
      icon={Store}
    >
      {/* Operations Navigation Tabs */}
      <div className="flex gap-2 border-b border-gray-800 pb-3 mb-6">
        <button
          className={`px-4 py-2 text-sm font-semibold rounded-lg flex items-center gap-2 transition ${activeTab === 'orders' ? 'bg-amber-600 text-white' : 'bg-gray-800/60 text-gray-300 hover:bg-gray-800'}`}
          onClick={() => { setActiveTab('orders'); fetchIncomingOrders(); }}
        >
          <ClipboardList size={16} /> Kitchen Tickets ({incomingOrders.length})
        </button>
        <button
          className={`px-4 py-2 text-sm font-semibold rounded-lg flex items-center gap-2 transition ${activeTab === 'menu' ? 'bg-amber-600 text-white' : 'bg-gray-800/60 text-gray-300 hover:bg-gray-800'}`}
          onClick={() => setActiveTab('menu')}
        >
          <Utensils size={16} /> Menu & Items
        </button>
        <button
          className={`px-4 py-2 text-sm font-semibold rounded-lg flex items-center gap-2 transition ${activeTab === 'restaurants' ? 'bg-amber-600 text-white' : 'bg-gray-800/60 text-gray-300 hover:bg-gray-800'}`}
          onClick={() => setActiveTab('restaurants')}
        >
          <Store size={16} /> Restaurant Profiles
        </button>
      </div>

      {error && <div className="owner-error-banner mb-4">{error}</div>}

      {/* TAB 1: KITCHEN INCOMING ORDERS TICKETS */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h4 className="font-bold text-gray-200">Active Kitchen Orders</h4>
            <Button size="xs" variant="secondary" onClick={fetchIncomingOrders}>Refresh Tickets</Button>
          </div>

          {loadingOrders ? (
            <p className="p-4 text-gray-400">Loading incoming kitchen tickets...</p>
          ) : incomingOrders.length === 0 ? (
            <div className="p-8 text-center bg-gray-900/40 rounded-lg border border-gray-800 text-gray-400">
              <Clock size={32} className="mx-auto mb-2 text-amber-500/70" />
              <p>No active kitchen orders right now.</p>
              <span className="text-xs text-gray-500">Incoming tickets will appear here automatically.</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {incomingOrders.map((ord) => (
                <div key={ord._id} className="p-4 bg-gray-900 border border-gray-800 rounded-lg space-y-3">
                  <div className="flex justify-between items-start border-b border-gray-800 pb-2">
                    <div>
                      <span className="text-xs text-gray-400">Ticket #{ord._id.slice(-6)}</span>
                      <h4 className="font-bold text-emerald-400">{ord.restaurantSnapshot?.name || 'Kitchen'}</h4>
                    </div>
                    <Badge variant={ord.status === 'PREPARING' ? 'info' : ord.status === 'READY_FOR_PICKUP' ? 'success' : 'warning'}>
                      {ord.status}
                    </Badge>
                  </div>

                  <div className="space-y-1 text-sm">
                    <p className="font-semibold text-xs text-gray-400 uppercase">Items ordered:</p>
                    {ord.items.map((it, idx) => (
                      <div key={idx} className="flex justify-between text-xs p-1.5 bg-gray-800/40 rounded">
                        <span>{it.name} × {it.quantity}</span>
                        <span>{formatRupees(it.totalPriceInPaise)}</span>
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-between items-center text-xs text-gray-400 border-t border-gray-800 pt-2">
                    <span>Delivery destination: {ord.deliveryAddress?.city}</span>
                    <span className="font-bold text-white text-sm">{formatRupees(ord.totalInPaise)}</span>
                  </div>

                  {/* Valid State Machine Actions for Owner */}
                  <div className="pt-2 flex gap-2">
                    {ord.status === 'PENDING_RESTAURANT' && (
                      <Button size="xs" variant="primary" className="w-full" onClick={() => updateOrderStatus(ord._id, 'PREPARING')}>
                        Accept & Start Preparing
                      </Button>
                    )}
                    {ord.status === 'PREPARING' && (
                      <Button size="xs" variant="success" className="w-full" onClick={() => updateOrderStatus(ord._id, 'READY_FOR_PICKUP')}>
                        Mark Ready for Driver Pickup
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MENU & ITEM MANAGEMENT */}
      {activeTab === 'menu' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center bg-gray-900 p-3 rounded border border-gray-800">
            <div className="flex items-center gap-3">
              <label className="text-xs font-semibold text-gray-400">Select Restaurant:</label>
              <select
                value={selectedRestaurantId}
                onChange={(e) => setSelectedRestaurantId(e.target.value)}
                className="bg-gray-800 text-white p-1.5 text-sm rounded border border-gray-700"
              >
                {restaurants.map((r) => (
                  <option key={r._id} value={r._id}>{r.name}</option>
                ))}
              </select>
            </div>
            <Button size="xs" variant="primary" icon={Plus} onClick={() => setShowAddItemForm(!showAddItemForm)}>
              {showAddItemForm ? 'Cancel' : 'Add New Item'}
            </Button>
          </div>

          {showAddItemForm && (
            <form onSubmit={handleAddItemSubmit} className="p-4 bg-gray-900 border border-amber-500/40 rounded-lg space-y-3">
              <h5 className="font-bold text-sm text-amber-400">Add New Item to Menu</h5>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Item Name (e.g. Paneer Butter Masala)"
                  value={newItemData.name}
                  onChange={(e) => setNewItemData({ ...newItemData, name: e.target.value })}
                  className="p-2 bg-gray-800 text-sm rounded border border-gray-700"
                  required
                />
                <input
                  type="number"
                  step="0.5"
                  placeholder="Price in ₹ (e.g. 249.00)"
                  value={newItemData.priceRupees}
                  onChange={(e) => setNewItemData({ ...newItemData, priceRupees: e.target.value })}
                  className="p-2 bg-gray-800 text-sm rounded border border-gray-700"
                  required
                />
                <input
                  type="text"
                  placeholder="Category (e.g. Main Course, Starters)"
                  value={newItemData.category}
                  onChange={(e) => setNewItemData({ ...newItemData, category: e.target.value })}
                  className="p-2 bg-gray-800 text-sm rounded border border-gray-700"
                />
                <input
                  type="text"
                  placeholder="Item Description"
                  value={newItemData.description}
                  onChange={(e) => setNewItemData({ ...newItemData, description: e.target.value })}
                  className="p-2 bg-gray-800 text-sm rounded border border-gray-700"
                />
              </div>
              <Button type="submit" size="sm" variant="primary" isLoading={submittingItem}>
                Save Item to Menu
              </Button>
            </form>
          )}

          {loadingMenu ? (
            <p className="p-4 text-gray-400">Loading menu items...</p>
          ) : menuItems.length === 0 ? (
            <p className="p-4 text-gray-400">No items added to this restaurant menu yet.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {menuItems.map((item) => (
                <div key={item._id} className="p-3 bg-gray-900 border border-gray-800 rounded-lg flex justify-between items-center">
                  <div>
                    <h5 className="font-bold text-sm">{item.name}</h5>
                    <p className="text-xs text-gray-400">{item.description}</p>
                    <span className="text-emerald-400 font-bold text-sm mt-1 inline-block">{formatRupees(item.priceInPaise)}</span>
                  </div>
                  <Button
                    size="xs"
                    variant={item.isAvailable ? 'outline' : 'danger'}
                    onClick={() => toggleItemAvailability(item)}
                  >
                    {item.isAvailable ? 'Available' : 'Unavailable'}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: RESTAURANT PROFILES */}
      {activeTab === 'restaurants' && (
        <div>
          <div className="owner-actions-bar mb-4">
            <Button
              variant="primary"
              size="sm"
              icon={Plus}
              onClick={() => setShowCreateForm(!showCreateForm)}
            >
              {showCreateForm ? 'Cancel Form' : 'Register New Restaurant'}
            </Button>
          </div>

          {showCreateForm && (
            <form className="restaurant-create-form mb-6" onSubmit={handleCreateSubmit}>
              <h4 className="form-subtitle">Restaurant Profile Details</h4>
              <div className="form-grid">
                <div className="form-group">
                  <label>Restaurant Name</label>
                  <input
                    type="text"
                    name="name"
                    placeholder="e.g. Bandra Tiffin Kitchen"
                    value={formData.name}
                    onChange={handleChange}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Cuisines (comma separated)</label>
                  <input
                    type="text"
                    name="cuisines"
                    placeholder="North Indian, Punjabi, Street Food"
                    value={formData.cuisines}
                    onChange={handleChange}
                    required
                  />
                </div>
                <div className="form-group full-width">
                  <label>Description</label>
                  <input
                    type="text"
                    name="description"
                    placeholder="Comforting Indian favourites, cooked fresh"
                    value={formData.description}
                    onChange={handleChange}
                  />
                </div>
                <div className="form-group">
                  <label>Street Address</label>
                  <input type="text" name="street" value={formData.street} onChange={handleChange} required />
                </div>
                <div className="form-group">
                  <label>City</label>
                  <input type="text" name="city" value={formData.city} onChange={handleChange} required />
                </div>
                <div className="form-group">
                  <label>Delivery Radius (KM)</label>
                  <input type="number" step="0.5" name="deliveryRadiusKm" value={formData.deliveryRadiusKm} onChange={handleChange} required />
                </div>
              </div>

              <Button type="submit" variant="primary" isLoading={submitting}>
                Save & Publish Restaurant
              </Button>
            </form>
          )}

          {loading ? (
            <p className="loading-text">Loading your restaurant profiles...</p>
          ) : restaurants.length === 0 ? (
            <div className="empty-owner-state">
              <p>You have not registered any restaurants yet. Click "Register New Restaurant" to get started.</p>
            </div>
          ) : (
            <div className="restaurants-owner-list space-y-4">
              {restaurants.map((rest) => (
                <div key={rest._id} className="owner-restaurant-item p-4 bg-gray-900 border border-gray-800 rounded-lg">
                  <div className="item-header flex justify-between items-start mb-2">
                    <div>
                      <h4 className="item-title text-lg font-bold">{rest.name}</h4>
                      <div className="item-cuisines flex gap-1 mt-1">
                        {rest.cuisines.map((c) => (
                          <Badge key={c} variant="info">{c}</Badge>
                        ))}
                      </div>
                    </div>
                    <Badge variant={rest.isAcceptingOrders ? 'success' : 'warning'}>
                      {rest.isAcceptingOrders ? 'OPEN FOR ORDERS' : 'CLOSED'}
                    </Badge>
                  </div>

                  <div className="item-meta text-xs text-gray-400 space-y-1 my-3">
                    <p><MapPin size={14} className="inline mr-1" /> {rest.address.street}, {rest.address.city}</p>
                    <p><Navigation size={14} className="inline mr-1" /> Service area: {rest.address.city} ({rest.deliveryRadiusKm} km delivery zone)</p>
                  </div>

                  <Button
                    variant={rest.isAcceptingOrders ? 'outline' : 'primary'}
                    size="sm"
                    onClick={() => toggleOrderStatus(rest)}
                  >
                    {rest.isAcceptingOrders ? 'Pause Accept Orders' : 'Re-open Restaurant'}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Card>
  );
};
