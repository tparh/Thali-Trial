import React, { useState, useEffect } from 'react';
import { Store, Plus, MapPin, Navigation, Utensils, ClipboardList, Clock, Trash2, AlertTriangle, RefreshCw, X } from 'lucide-react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { toast } from '../ui/Toast';
import { apiClient } from '../../services/apiClient';
import { formatRupees, rupeesToPaise } from '../../utils/money';
import './RestaurantOwnerDashboard.css';

// Nagpur locality coordinates — consistent with customer discovery
const NAGPUR_LOCALITIES = [
  { label: 'Dharampeth, Nagpur', coordinates: [79.0669, 21.1408] },
  { label: 'Sadar, Nagpur', coordinates: [79.0818, 21.1611] },
  { label: 'Itwari, Nagpur', coordinates: [79.1120, 21.1565] },
  { label: 'IT Park, Nagpur', coordinates: [79.0526, 21.1215] },
  { label: 'Bajaj Nagar, Nagpur', coordinates: [79.0628, 21.1275] },
  { label: 'Nandanvan, Nagpur', coordinates: [79.1245, 21.1340] },
];

const DEFAULT_LOCALITY = NAGPUR_LOCALITIES[0];

export const RestaurantOwnerDashboard = ({ user }) => {
  const [activeTab, setActiveTab] = useState('orders');
  const [restaurants, setRestaurants] = useState([]);
  const [selectedRestaurantId, setSelectedRestaurantId] = useState('');
  const [incomingOrders, setIncomingOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [menuItems, setMenuItems] = useState([]);
  const [activeMenuId, setActiveMenuId] = useState(null);
  const [activeMenu, setActiveMenu] = useState(null);
  const [loadingMenu, setLoadingMenu] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showAddItemForm, setShowAddItemForm] = useState(false);
  const [submittingItem, setSubmittingItem] = useState(false);
  const [deletingItemId, setDeletingItemId] = useState(null);
  const [selectedLocality, setSelectedLocality] = useState(DEFAULT_LOCALITY);

  // Edit item modal state
  const [editingItem, setEditingItem] = useState(null);
  const [editItemData, setEditItemData] = useState({ name: '', description: '', priceRupees: '', category: '', isAvailable: true });

  // Menu status toggle state
  const [togglingMenuId, setTogglingMenuId] = useState(null);

  // Restaurant status toggle state
  const [togglingRestaurantId, setTogglingRestaurantId] = useState(null);

  const [newItemData, setNewItemData] = useState({
    name: '',
    description: '',
    priceRupees: '249.00',
    category: 'Main Course'
  });

  const [formData, setFormData] = useState({
    name: '',
    description: '',
    cuisines: 'North Indian, Maharashtrian',
    street: '',
    locality: DEFAULT_LOCALITY.label,
    deliveryRadiusKm: '15.0'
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

  // Fetches menus using the OWNER-authenticated route (all statuses), then loads items
  const fetchRestaurantMenu = async (restaurantId) => {
    if (!restaurantId) return;
    setLoadingMenu(true);
    setMenuItems([]);
    setActiveMenuId(null);
    setActiveMenu(null);
    try {
      // Owner-protected route: returns ALL menus (ACTIVE + INACTIVE) for this restaurant
      const menuRes = await apiClient(`/api/v1/restaurants/${restaurantId}/menus/all`);
      const menus = menuRes.data?.menus || [];

      if (menus.length > 0) {
        // Prefer first ACTIVE menu, fallback to first menu of any status
        const preferredMenu = menus.find(m => m.status === 'ACTIVE') || menus[0];
        setActiveMenuId(preferredMenu._id);
        setActiveMenu(preferredMenu);
        // Owner-authenticated items route returns ALL items regardless of availability
        const itemsRes = await apiClient(`/api/v1/menus/${preferredMenu._id}/items`);
        setMenuItems(itemsRes.data?.items || []);
      } else {
        // No menus exist at all — auto-create a default one
        try {
          const newMenuRes = await apiClient('/api/v1/menus', {
            method: 'POST',
            body: { restaurantId, name: 'Main Menu', description: 'Restaurant Specialties', status: 'ACTIVE' }
          });
          const newMenu = newMenuRes.data?.menu || newMenuRes.data;
          if (newMenu?._id) {
            setActiveMenuId(newMenu._id);
            setActiveMenu(newMenu);
          }
          setMenuItems([]);
        } catch (createErr) {
          console.error('Failed to auto-create menu:', createErr.message);
        }
      }
    } catch (err) {
      console.error('Failed to load menu:', err.message);
    } finally {
      setLoadingMenu(false);
    }
  };


  useEffect(() => {
    fetchMyRestaurants();
    fetchIncomingOrders();
    const interval = setInterval(fetchIncomingOrders, 8000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (selectedRestaurantId && activeTab === 'menu') {
      fetchRestaurantMenu(selectedRestaurantId);
    }
  }, [selectedRestaurantId, activeTab]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === 'locality') {
      const loc = NAGPUR_LOCALITIES.find(l => l.label === value);
      setSelectedLocality(loc || DEFAULT_LOCALITY);
    }
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const locality = NAGPUR_LOCALITIES.find(l => l.label === formData.locality) || DEFAULT_LOCALITY;

    try {
      const payload = {
        name: formData.name,
        description: formData.description,
        cuisines: formData.cuisines.split(',').map(c => c.trim()).filter(Boolean),
        address: {
          street: formData.street,
          city: 'Nagpur',
          state: 'MH',
          zipCode: '440010'
        },
        location: { type: 'Point', coordinates: locality.coordinates },
        deliveryRadiusKm: parseFloat(formData.deliveryRadiusKm) || 15.0
      };

      await apiClient('/api/v1/restaurants', { method: 'POST', body: payload });
      setShowCreateForm(false);
      setFormData({
        name: '', description: '', cuisines: 'North Indian, Maharashtrian',
        street: '', locality: DEFAULT_LOCALITY.label, deliveryRadiusKm: '15.0'
      });
      await fetchMyRestaurants();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddItemSubmit = async (e) => {
    e.preventDefault();
    if (!activeMenuId) {
      alert('No active menu found. Please create a menu first.');
      return;
    }
    setSubmittingItem(true);
    try {
      await apiClient(`/api/v1/menus/${activeMenuId}/items`, {
        method: 'POST',
        body: {
          name: newItemData.name,
          description: newItemData.description,
          priceInPaise: rupeesToPaise(newItemData.priceRupees),
          category: newItemData.category || 'Main Course'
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

  const handleDeleteMenuItem = async (item) => {
    if (!window.confirm(`Remove "${item.name}" from menu? This cannot be undone.`)) return;
    setDeletingItemId(item._id);
    try {
      const menuId = item.menu?._id || item.menu || activeMenuId;
      await apiClient(`/api/v1/menus/${menuId}/items/${item._id}`, { method: 'DELETE' });
      setMenuItems(prev => prev.filter(i => i._id !== item._id));
    } catch (err) {
      alert(`Failed to delete item: ${err.message}`);
    } finally {
      setDeletingItemId(null);
    }
  };

  const toggleItemAvailability = async (item) => {
    const nextState = !item.isAvailable;
    setMenuItems(prev => prev.map(i => i._id === item._id ? { ...i, isAvailable: nextState } : i));
    try {
      const menuId = item.menu?._id || item.menu || activeMenuId;
      await apiClient(`/api/v1/menus/${menuId}/items/${item._id}`, {
        method: 'PATCH',
        body: { isAvailable: nextState }
      });
    } catch (err) {
      // Roll back optimistic update on failure
      setMenuItems(prev => prev.map(i => i._id === item._id ? { ...i, isAvailable: item.isAvailable } : i));
      alert(`Failed to update item availability: ${err.message}`);
    }
  };

  const openEditItemModal = (item) => {
    setEditingItem(item);
    setEditItemData({
      name: item.name,
      description: item.description || '',
      priceRupees: String((item.priceInPaise / 100).toFixed(2)),
      category: item.category || 'Main Course',
      isAvailable: item.isAvailable
    });
  };

  const handleEditItemSubmit = async (e) => {
    e.preventDefault();
    if (!editingItem) return;
    setSubmittingItem(true);
    try {
      const menuId = editingItem.menu?._id || editingItem.menu || activeMenuId;
      await apiClient(`/api/v1/menus/${menuId}/items/${editingItem._id}`, {
        method: 'PATCH',
        body: {
          name: editItemData.name,
          description: editItemData.description,
          priceInPaise: rupeesToPaise(editItemData.priceRupees),
          category: editItemData.category,
          isAvailable: editItemData.isAvailable
        }
      });
      setMenuItems(prev => prev.map(i => i._id === editingItem._id ? { ...i, ...editItemData, priceInPaise: rupeesToPaise(editItemData.priceRupees) } : i));
      setEditingItem(null);
    } catch (err) {
      alert(`Failed to update item: ${err.message}`);
    } finally {
      setSubmittingItem(false);
    }
  };

  const toggleMenuStatus = async (menu) => {
    if (togglingMenuId) return;
    const nextStatus = menu.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setTogglingMenuId(menu._id);
    try {
      await apiClient(`/api/v1/menus/${menu._id}`, {
        method: 'PATCH',
        body: { status: nextStatus }
      });
      // Refresh menus via owner route (all statuses)
      const menuRes = await apiClient(`/api/v1/restaurants/${selectedRestaurantId}/menus/all`);
      const menus = menuRes.data?.menus || [];
      if (menus.length > 0) {
        const updatedMenu = menus.find(m => m._id === menu._id);
        if (updatedMenu) {
          setActiveMenu(updatedMenu);
        }
        if (activeMenuId === menu._id) {
          // If the active menu became INACTIVE, switch to first ACTIVE menu
          const firstActiveMenu = menus.find(m => m.status === 'ACTIVE');
          if (firstActiveMenu) {
            setActiveMenuId(firstActiveMenu._id);
            setActiveMenu(firstActiveMenu);
            const itemsRes = await apiClient(`/api/v1/menus/${firstActiveMenu._id}/items`);
            setMenuItems(itemsRes.data?.items || []);
          } else {
            setMenuItems([]);
          }
        }
      }
    } catch (err) {
      alert(`Failed to update menu status: ${err.message}`);
    } finally {
      setTogglingMenuId(null);
    }
  };

  const toggleRestaurantStatus = async (restaurant) => {
    if (togglingRestaurantId) return;
    const statusOrder = ['OPEN', 'CLOSED', 'PAUSED'];
    const currentIndex = statusOrder.indexOf(restaurant.status || 'OPEN');
    const nextStatus = statusOrder[(currentIndex + 1) % statusOrder.length];
    setTogglingRestaurantId(restaurant._id);
    try {
      await apiClient(`/api/v1/restaurants/${restaurant._id}`, {
        method: 'PATCH',
        body: { status: nextStatus }
      });
      await fetchMyRestaurants();
    } catch (err) {
      alert(`Failed to update restaurant status: ${err.message}`);
    } finally {
      setTogglingRestaurantId(null);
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
      const isAccepting = !restaurant.isAcceptingOrders;
      await apiClient(`/api/v1/restaurants/${restaurant._id}`, {
        method: 'PATCH',
        body: { isAcceptingOrders: isAccepting, status: isAccepting ? 'OPEN' : 'CLOSED' }
      });
      await fetchMyRestaurants();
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
      {/* Tab Navigation */}
      <div className="flex gap-2 border-b border-gray-800 pb-3 mb-6 flex-wrap">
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

      {error && (
        <div className="flex items-center gap-2 p-3 mb-4 bg-red-900/30 text-red-300 text-sm rounded-lg border border-red-800">
          <AlertTriangle size={16} /> {error}
          <button onClick={() => setError(null)} className="ml-auto text-red-400 hover:text-white"><X size={14} /></button>
        </div>
      )}

      {/* TAB 1: KITCHEN INCOMING ORDERS */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h4 className="font-bold text-gray-200">Active Kitchen Orders</h4>
            <Button size="xs" variant="secondary" icon={RefreshCw} onClick={fetchIncomingOrders} disabled={loadingOrders}>
              Refresh
            </Button>
          </div>

          {loadingOrders ? (
            <p className="p-4 text-gray-400 text-sm text-center">Loading incoming kitchen tickets...</p>
          ) : incomingOrders.length === 0 ? (
            <div className="p-8 text-center bg-gray-900/40 rounded-lg border border-gray-800 text-gray-400">
              <Clock size={32} className="mx-auto mb-2 text-amber-500/70" />
              <p className="font-medium">No active kitchen orders right now.</p>
              <span className="text-xs text-gray-500">Incoming tickets will appear here automatically.</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {incomingOrders.map((ord) => (
                <div key={ord._id} className="p-4 bg-gray-900 border border-gray-800 rounded-lg space-y-3">
                  <div className="flex justify-between items-start border-b border-gray-800 pb-2">
                    <div>
                      <span className="text-xs text-gray-400 font-mono">Ticket #{ord._id.slice(-6)}</span>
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
                    <span>Deliver to: {ord.deliveryAddress?.street}, {ord.deliveryAddress?.city}</span>
                    <span className="font-bold text-white text-sm">{formatRupees(ord.totalInPaise)}</span>
                  </div>

                  <div className="pt-2 flex gap-2">
                    {ord.status === 'PENDING_RESTAURANT' && (
                      <>
                        <Button size="xs" variant="primary" className="flex-1 font-bold" onClick={() => updateOrderStatus(ord._id, 'PREPARING')}>
                          ✓ ACCEPT ORDER
                        </Button>
                        <Button size="xs" variant="danger" className="flex-1 font-bold" onClick={() => updateOrderStatus(ord._id, 'CANCELLED')}>
                          ✕ REJECT
                        </Button>
                      </>
                    )}
                    {ord.status === 'PREPARING' && (
                      <Button size="xs" variant="success" className="w-full font-bold" onClick={() => updateOrderStatus(ord._id, 'READY_FOR_PICKUP')}>
                        ✓ MARK READY FOR PICKUP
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
          <div className="flex justify-between items-center bg-gray-900 p-3 rounded-lg border border-gray-800">
            <div className="flex items-center gap-3">
              <label className="text-xs font-semibold text-gray-400">Restaurant:</label>
              <select
                value={selectedRestaurantId}
                onChange={(e) => setSelectedRestaurantId(e.target.value)}
                className="bg-gray-800 text-white p-1.5 text-sm rounded border border-gray-700 focus:border-amber-500 focus:outline-none"
              >
                {restaurants.length === 0 && <option value="">No restaurants yet</option>}
                {restaurants.map((r) => (
                  <option key={r._id} value={r._id}>{r.name}</option>
                ))}
              </select>
              {activeMenuId && (
                <div className="flex flex-col items-end gap-1">
                  <Badge variant={activeMenuId && activeMenu?.status === 'ACTIVE' ? 'success' : 'warning'}>
                    {activeMenu?.status || 'ACTIVE'}
                  </Badge>
                  <Button
                    size="xs"
                    variant="secondary"
                    onClick={() => toggleMenuStatus(activeMenu)}
                    disabled={togglingMenuId === activeMenuId}
                  >
                    {togglingMenuId === activeMenuId ? 'Updating...' : activeMenu?.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                  </Button>
                </div>
              )}
            </div>
            <div className="flex gap-2">
              <Button size="xs" variant="secondary" icon={RefreshCw} onClick={() => fetchRestaurantMenu(selectedRestaurantId)} disabled={loadingMenu} />
              <Button size="xs" variant="primary" icon={showAddItemForm ? X : Plus} onClick={() => setShowAddItemForm(!showAddItemForm)}>
                {showAddItemForm ? 'Cancel' : 'Add Item'}
              </Button>
            </div>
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
                  className="p-2 bg-gray-800 text-sm rounded border border-gray-700 focus:border-amber-500 focus:outline-none text-white col-span-2"
                  required
                />
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  placeholder="Price in ₹ (e.g. 249.00)"
                  value={newItemData.priceRupees}
                  onChange={(e) => setNewItemData({ ...newItemData, priceRupees: e.target.value })}
                  className="p-2 bg-gray-800 text-sm rounded border border-gray-700 focus:border-amber-500 focus:outline-none text-white"
                  required
                />
                <input
                  type="text"
                  placeholder="Category (e.g. Main Course)"
                  value={newItemData.category}
                  onChange={(e) => setNewItemData({ ...newItemData, category: e.target.value })}
                  className="p-2 bg-gray-800 text-sm rounded border border-gray-700 focus:border-amber-500 focus:outline-none text-white"
                />
                <input
                  type="text"
                  placeholder="Item Description (optional)"
                  value={newItemData.description}
                  onChange={(e) => setNewItemData({ ...newItemData, description: e.target.value })}
                  className="p-2 bg-gray-800 text-sm rounded border border-gray-700 focus:border-amber-500 focus:outline-none text-white col-span-2"
                />
              </div>
              <Button type="submit" size="sm" variant="primary" isLoading={submittingItem}>
                Save Item to Menu
              </Button>
            </form>
          )}

          {/* Edit Item Modal */}
          {editingItem && (
            <div className="modal-backdrop fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50" onClick={() => setEditingItem(null)}>
              <div className="modal-content bg-gray-900 border border-gray-700 rounded-xl p-6 max-w-md w-full space-y-4" onClick={(e) => e.stopPropagation()}>
                <div className="flex justify-between items-center border-b border-gray-800 pb-3">
                  <h3 className="text-lg font-bold text-amber-400">Edit Menu Item</h3>
                  <button onClick={() => setEditingItem(null)} className="text-gray-400 hover:text-white text-lg">&times;</button>
                </div>
                <form onSubmit={handleEditItemSubmit} className="space-y-3">
                  <input
                    type="text"
                    value={editItemData.name}
                    onChange={(e) => setEditItemData({ ...editItemData, name: e.target.value })}
                    className="w-full p-2 bg-gray-800 text-sm rounded border border-gray-700 text-white focus:border-amber-500"
                    placeholder="Item name"
                    required
                  />
                  <input
                    type="text"
                    value={editItemData.category}
                    onChange={(e) => setEditItemData({ ...editItemData, category: e.target.value })}
                    className="w-full p-2 bg-gray-800 text-sm rounded border border-gray-700 text-white focus:border-amber-500"
                    placeholder="Category"
                    required
                  />
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={editItemData.priceRupees}
                    onChange={(e) => setEditItemData({ ...editItemData, priceRupees: e.target.value })}
                    className="w-full p-2 bg-gray-800 text-sm rounded border border-gray-700 text-white focus:border-amber-500"
                    placeholder="Price (₹)"
                    required
                  />
                  <textarea
                    value={editItemData.description}
                    onChange={(e) => setEditItemData({ ...editItemData, description: e.target.value })}
                    className="w-full p-2 bg-gray-800 text-sm rounded border border-gray-700 text-white focus:border-amber-500"
                    placeholder="Description (optional)"
                    rows={2}
                  />
                  <label className="flex items-center gap-2 text-sm text-gray-300">
                    <input
                      type="checkbox"
                      checked={editItemData.isAvailable}
                      onChange={(e) => setEditItemData({ ...editItemData, isAvailable: e.target.checked })}
                      className="rounded"
                    />
                    Available
                  </label>
                </form>
                <div className="flex justify-end gap-2 pt-2">
                  <Button variant="secondary" size="sm" onClick={() => setEditingItem(null)}>Cancel</Button>
                  <Button type="submit" variant="primary" size="sm" isLoading={submittingItem}>
                    Save Changes
                  </Button>
                </div>
              </div>
            </div>
          )}
          {loadingMenu ? (
            <p className="p-4 text-gray-400 text-sm text-center">Loading menu items...</p>
          ) : restaurants.length === 0 ? (
            <p className="p-6 text-gray-400 text-sm text-center">Register a restaurant first to manage its menu.</p>
          ) : menuItems.length === 0 ? (
            <div className="p-8 text-center bg-gray-900/40 rounded-lg border border-gray-800 text-gray-400">
              <Utensils size={32} className="mx-auto mb-2 text-amber-500/50" />
              <p className="font-medium">No items in this restaurant's menu yet.</p>
              <p className="text-xs text-gray-500 mt-1">Click "Add Item" to add your first dish.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {menuItems.map((item) => (
                <div key={item._id} className="p-3 bg-gray-900 border border-gray-800 rounded-lg flex justify-between items-start gap-2">
                  <div className="flex-1 min-w-0">
                    <h5 className="font-bold text-sm text-white truncate">{item.name}</h5>
                    {item.description && <p className="text-xs text-gray-400 mt-0.5 truncate">{item.description}</p>}
                    <div className="flex items-center gap-2 mt-1.5">
                      <span className="text-emerald-400 font-bold text-sm">{formatRupees(item.priceInPaise)}</span>
                      {item.category && <span className="text-xs text-gray-500">· {item.category}</span>}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1 items-end flex-shrink-0">
                    <Button
                      size="xs"
                      variant="secondary"
                      onClick={() => openEditItemModal(item)}
                    >
                      Edit
                    </Button>
                    <Button
                      size="xs"
                      variant={item.isAvailable ? 'outline' : 'danger'}
                      onClick={() => toggleItemAvailability(item)}
                    >
                      {item.isAvailable ? 'Available' : 'Unavailable'}
                    </Button>
                    <button
                      onClick={() => handleDeleteMenuItem(item)}
                      disabled={deletingItemId === item._id}
                      className="p-1 text-gray-500 hover:text-red-400 transition disabled:opacity-50"
                      title="Remove this item"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: RESTAURANT PROFILES */}
      {activeTab === 'restaurants' && (
        <div>
          <div className="flex justify-end mb-4">
            <Button
              variant="primary"
              size="sm"
              icon={showCreateForm ? X : Plus}
              onClick={() => { setShowCreateForm(!showCreateForm); setError(null); }}
            >
              {showCreateForm ? 'Cancel' : 'Register New Restaurant'}
            </Button>
          </div>

          {showCreateForm && (
            <form className="restaurant-create-form mb-6 p-4 bg-gray-900 border border-amber-500/30 rounded-lg space-y-4" onSubmit={handleCreateSubmit}>
              <h4 className="font-bold text-amber-400">New Restaurant Profile — Nagpur</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-gray-400">Restaurant Name *</label>
                  <input
                    type="text"
                    name="name"
                    placeholder="e.g. Dharampeth Thali House"
                    value={formData.name}
                    onChange={handleChange}
                    className="w-full p-2 bg-gray-800 text-sm rounded border border-gray-700 text-white focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-gray-400">Cuisines (comma separated) *</label>
                  <input
                    type="text"
                    name="cuisines"
                    placeholder="North Indian, Maharashtrian, Street Food"
                    value={formData.cuisines}
                    onChange={handleChange}
                    className="w-full p-2 bg-gray-800 text-sm rounded border border-gray-700 text-white focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>
                <div className="space-y-1 md:col-span-2">
                  <label className="text-xs font-semibold text-gray-400">Description</label>
                  <input
                    type="text"
                    name="description"
                    placeholder="Authentic home-style Indian cooking with fresh ingredients"
                    value={formData.description}
                    onChange={handleChange}
                    className="w-full p-2 bg-gray-800 text-sm rounded border border-gray-700 text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-gray-400">Locality (Nagpur) *</label>
                  <select
                    name="locality"
                    value={formData.locality}
                    onChange={handleChange}
                    className="w-full p-2 bg-gray-800 text-sm rounded border border-gray-700 text-white focus:border-amber-500 focus:outline-none"
                  >
                    {NAGPUR_LOCALITIES.map(l => (
                      <option key={l.label} value={l.label}>{l.label}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-gray-400">Street Address *</label>
                  <input
                    type="text"
                    name="street"
                    placeholder="e.g. Shop 5, Central Avenue"
                    value={formData.street}
                    onChange={handleChange}
                    className="w-full p-2 bg-gray-800 text-sm rounded border border-gray-700 text-white focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-gray-400">Delivery Radius (KM)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="1"
                    max="30"
                    name="deliveryRadiusKm"
                    value={formData.deliveryRadiusKm}
                    onChange={handleChange}
                    className="w-full p-2 bg-gray-800 text-sm rounded border border-gray-700 text-white focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <Button type="submit" variant="primary" isLoading={submitting}>
                Save & Publish Restaurant
              </Button>
            </form>
          )}

          {loading ? (
            <p className="p-4 text-gray-400 text-sm text-center">Loading your restaurant profiles...</p>
          ) : restaurants.length === 0 ? (
            <div className="p-8 text-center bg-gray-900/40 rounded-lg border border-gray-800 text-gray-400">
              <Store size={32} className="mx-auto mb-2 text-amber-500/50" />
              <p className="font-medium">No restaurants registered yet.</p>
              <p className="text-xs text-gray-500 mt-1">Click "Register New Restaurant" to get started.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {restaurants.map((rest) => (
                <div key={rest._id} className="p-4 bg-gray-900 border border-gray-800 rounded-lg">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <h4 className="text-lg font-bold text-white">{rest.name}</h4>
                      <div className="flex gap-1 mt-1 flex-wrap">
                        {rest.cuisines.map((c) => (
                          <Badge key={c} variant="info">{c}</Badge>
                        ))}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      <Badge variant={rest.isAcceptingOrders ? 'success' : 'warning'}>
                        {rest.isAcceptingOrders ? 'Accepting Orders' : 'Closed for Orders'}
                      </Badge>
                      <Badge variant={rest.status === 'OPEN' ? 'success' : rest.status === 'PAUSED' ? 'warning' : 'danger'}>
                        {rest.status || 'OPEN'}
                      </Badge>
                    </div>
                  </div>

                  <div className="text-xs text-gray-400 space-y-1 my-3">
                    <p><MapPin size={12} className="inline mr-1" />{rest.address.street}, {rest.address.city}</p>
                    <p><Navigation size={12} className="inline mr-1" />Delivery radius: {rest.deliveryRadiusKm} km</p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant={rest.isAcceptingOrders ? 'outline' : 'primary'}
                      size="sm"
                      onClick={() => toggleOrderStatus(rest)}
                    >
                      {rest.isAcceptingOrders ? 'Pause Accepting Orders' : 'Re-open Restaurant'}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => toggleRestaurantStatus(rest)}
                      disabled={togglingRestaurantId === rest._id}
                    >
                      {togglingRestaurantId === rest._id ? 'Updating...' : `Set Status: ${['OPEN', 'CLOSED', 'PAUSED'][(['OPEN', 'CLOSED', 'PAUSED'].indexOf(rest.status || 'OPEN') + 1) % 3]}`}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Card>
  );
};
