import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Search, MapPin, Compass, UtensilsCrossed, ArrowLeft, Star, Clock, ShoppingBag, Plus, Minus, CheckCircle2, ChevronRight, XCircle, Loader2 } from 'lucide-react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { apiClient } from '../../services/apiClient';
import { useCart } from '../../context/CartContext';
import { toast } from '../ui/Toast';
import { formatRupees, formatRating } from '../../utils/money';
import { getFallbackMenuItemsForRestaurant } from '../../utils/fallbackMenuData';
import './CustomerRestaurantSearch.css';

const DELIVERY_LOCALITIES = [
  { label: 'Dharampeth, Nagpur', city: 'Nagpur', lng: 79.0669, lat: 21.1408 },
  { label: 'Sadar, Nagpur', city: 'Nagpur', lng: 79.0818, lat: 21.1611 },
  { label: 'Itwari, Nagpur', city: 'Nagpur', lng: 79.1120, lat: 21.1565 },
  { label: 'IT Park, Nagpur', city: 'Nagpur', lng: 79.0526, lat: 21.1215 },
  { label: 'Bajaj Nagar, Nagpur', city: 'Nagpur', lng: 79.0628, lat: 21.1275 },
  { label: 'Nandanvan, Nagpur', city: 'Nagpur', lng: 79.1245, lat: 21.1340 }
];

const CUISINE_CATEGORIES = [
  'All',
  'North Indian',
  'South Indian',
  'Maharashtrian',
  'Punjabi',
  'Biryani',
  'Street Food',
  'Coastal',
  'Mughlai',
  'Gujarati',
  'Saoji',
  'Fast Food'
];

const STATUS_BADGE = {
  OPEN: { variant: 'success', label: 'Open Now' },
  CLOSED: { variant: 'danger', label: 'Closed' },
  PAUSED: { variant: 'warning', label: 'Paused' }
};

const getDishImageUrl = (item) => {
  if (item.imageUrl) return item.imageUrl;
  const name = (item.name || '').toLowerCase();
  const cat = (item.category || '').toLowerCase();
  if (name.includes('thali') || cat.includes('thali')) {
    return 'https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?auto=format&fit=crop&w=600&q=80';
  }
  if (name.includes('biryani') || cat.includes('biryani')) {
    return 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=600&q=80';
  }
  if (name.includes('dosa') || cat.includes('dosa')) {
    return 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=600&q=80';
  }
  if (name.includes('poha') || name.includes('idli') || cat.includes('breakfast')) {
    return 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=600&q=80';
  }
  if (name.includes('paneer') || name.includes('veg')) {
    return 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=600&q=80';
  }
  if (name.includes('chicken') || name.includes('mutton') || name.includes('saoji')) {
    return 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=600&q=80';
  }
  if (name.includes('lassi') || name.includes('taak') || name.includes('coffee') || cat.includes('beverage')) {
    return 'https://images.unsplash.com/photo-1517256064527-09c73fc73e38?auto=format&fit=crop&w=600&q=80';
  }
  return 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&q=80';
};

const getRestaurantCoverUrl = (rest) => {
  if (rest.imageUrl) return rest.imageUrl;
  const cuisines = (rest.cuisines || []).join(' ').toLowerCase();
  if (cuisines.includes('saoji') || cuisines.includes('maharashtrian')) {
    return 'https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?auto=format&fit=crop&w=800&q=80';
  }
  if (cuisines.includes('south indian')) {
    return 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=800&q=80';
  }
  if (cuisines.includes('biryani')) {
    return 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=800&q=80';
  }
  return 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=800&q=80';
};

export const CustomerRestaurantSearch = ({ onCheckout, onRequireAuth, user }) => {
  const { cart, addItem, updateQuantity, subtotalInPaise } = useCart();
  const [selectedLocality, setSelectedLocality] = useState(DELIVERY_LOCALITIES[0]);
  const [activeCuisine, setActiveCuisine] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [restaurants, setRestaurants] = useState([]);
  const [totalResults, setTotalResults] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [selectedRestaurant, setSelectedRestaurant] = useState(null);
  const [menuItems, setMenuItems] = useState([]);
  const [activeCategory, setActiveCategory] = useState('All');
  const [loadingMenu, setLoadingMenu] = useState(false);
  const [menuError, setMenuError] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchRestaurants(selectedLocality, activeCuisine, searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [selectedLocality, activeCuisine, searchQuery]);

  const fetchRestaurants = useCallback(async (locality, cuisine, keyword) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        longitude: String(locality.lng),
        latitude: String(locality.lat),
        limit: '12'
      });
      if (keyword && keyword.trim()) {
        params.set('q', keyword.trim());
      }
      if (cuisine && cuisine !== 'All') {
        params.set('cuisine', cuisine);
      }
      const res = await apiClient(`/api/v1/search/restaurants?${params.toString()}`);
      const data = res.data;
      setRestaurants(data?.restaurants || []);
      setTotalResults(data?.total || 0);
    } catch (err) {
      setError(err.message || 'Unable to load restaurants');
    } finally {
      setLoading(false);
    }
  }, []);

  const handleOpenMenu = async (restaurant) => {
    setSelectedRestaurant(restaurant);
    setLoadingMenu(true);
    setMenuError(null);
    setActiveCategory('All');
    try {
      const res = await apiClient(`/api/v1/restaurants/${restaurant._id}/menus`);
      const menus = res.data?.menus || [];

      if (menus.length === 0) {
        setMenuItems(getFallbackMenuItemsForRestaurant(restaurant));
        return;
      }

      // Try ALL active menus and collect items from every one that has items.
      // This handles duplicate/empty menus created by the auto-create bug.
      let allItems = [];
      // Sort oldest first so original seed menu (with items) is tried first
      const sorted = [...menus].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
      for (const menu of sorted) {
        try {
          const menuRes = await apiClient(`/api/v1/public/menus/${menu._id}/items`);
          const items = menuRes.data?.items || [];
          // Deduplicate by item name in case same item appears in multiple menus
          for (const item of items) {
            if (!allItems.find(i => i.name === item.name)) {
              allItems.push(item);
            }
          }
        } catch {
          // Skip menus that error (e.g. INACTIVE menus return 404 from public route)
        }
      }

      if (allItems.length > 0) {
        setMenuItems(allItems);
      } else {
        setMenuItems(getFallbackMenuItemsForRestaurant(restaurant));
      }
    } catch (err) {
      console.warn('API menu fetch failed, using curated fallback menu:', err.message);
      setMenuItems(getFallbackMenuItemsForRestaurant(restaurant));
    } finally {
      setLoadingMenu(false);
    }
  };


  const categoriesInMenu = useMemo(() => {
    return Array.from(new Set((menuItems || []).map((i) => i.category || 'Main Course')));
  }, [menuItems]);

  const filteredMenuItems = useMemo(() => {
    if (activeCategory === 'All') return menuItems;
    return (menuItems || []).filter((i) => (i.category || 'Main Course') === activeCategory);
  }, [menuItems, activeCategory]);

  const handleAddToCart = async (restaurant, item) => {
    if (!user) {
      onRequireAuth?.();
      return;
    }
    // Block fallback/preview items — they have fake IDs and cannot be ordered
    if (!item._id || String(item._id).startsWith('fb_') || !/^[a-f\d]{24}$/i.test(String(item._id))) {
      toast.warning('This item is a preview only and cannot be ordered yet. The restaurant owner needs to publish their menu first.');
      return;
    }
    await addItem(restaurant, item);
  };


  const getItemCartQuantity = (itemId) => {
    const itemInCart = (cart?.items || []).find((i) => i._id === itemId);
    return itemInCart ? itemInCart.quantity : 0;
  };

  // FULL RESTAURANT VIEW MODE (Requirement #3)
  if (selectedRestaurant) {
    const coverImage = getRestaurantCoverUrl(selectedRestaurant);
    const cartCount = (cart?.items || []).reduce((acc, i) => acc + (i.quantity || 1), 0);
    const isThisRestInCart = cart?.restaurantId === selectedRestaurant._id;

    return (
      <div className="restaurant-detail-page bg-gray-950 text-white min-h-screen pb-24 animate-in fade-in duration-300">
        {/* Navigation Bar */}
        <div className="sticky top-0 z-40 bg-gray-900/90 backdrop-blur border-b border-gray-800 px-4 py-3 flex justify-between items-center">
          <button
            onClick={() => setSelectedRestaurant(null)}
            className="flex items-center gap-2 text-sm font-semibold text-gray-300 hover:text-amber-400 transition"
          >
            <ArrowLeft size={18} /> Back to Restaurants
          </button>
          <div className="text-center hidden sm:block">
            <h3 className="font-bold text-sm text-white">{selectedRestaurant.name}</h3>
            <span className="text-[11px] text-gray-400">{selectedRestaurant.address?.city || 'Nagpur'}</span>
          </div>
          {cartCount > 0 && (
            <button
              onClick={() => onCheckout?.()}
              className="bg-amber-500 hover:bg-amber-400 text-black px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition"
            >
              <ShoppingBag size={14} /> Cart ({cartCount})
            </button>
          )}
        </div>

        {/* Hero Header Banner */}
        <div className="relative h-56 sm:h-72 w-full overflow-hidden">
          <img src={coverImage} alt={selectedRestaurant.name} className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-gray-950 via-gray-950/60 to-transparent flex items-end p-4 sm:p-6">
            <div className="w-full max-w-5xl mx-auto space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="bg-amber-500 text-black font-extrabold text-xs px-2.5 py-1 rounded flex items-center gap-1 shadow">
                  <Star size={13} fill="currentColor" /> {formatRating(selectedRestaurant.rating)}
                </span>
                <span className="bg-gray-900/80 backdrop-blur text-gray-200 text-xs px-2.5 py-1 rounded border border-gray-700 flex items-center gap-1">
                  <Clock size={13} className="text-amber-400" /> 25-30 mins
                </span>
                <span className={`text-xs px-2.5 py-1 rounded font-semibold border ${selectedRestaurant.isAcceptingOrders ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-red-500/20 text-red-300 border-red-500/40'}`}>
                  {selectedRestaurant.isAcceptingOrders ? 'Accepting Orders' : 'Kitchen Closed'}
                </span>
              </div>

              <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">{selectedRestaurant.name}</h1>
              <p className="text-sm text-gray-300">{selectedRestaurant.cuisines?.join(', ')}</p>
              <p className="text-xs text-gray-400">{selectedRestaurant.address?.street}, {selectedRestaurant.address?.city}</p>
            </div>
          </div>
        </div>

        {/* Menu Category Sticky Tabs */}
        <div className="max-w-5xl mx-auto px-4 py-4 sticky top-[53px] z-30 bg-gray-950/95 backdrop-blur border-b border-gray-800">
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
            <button
              type="button"
              className={`px-4 py-2 rounded-full text-xs font-bold transition whitespace-nowrap ${activeCategory === 'All' ? 'bg-amber-500 text-black shadow-lg' : 'bg-gray-900 text-gray-300 hover:bg-gray-800 border border-gray-800'}`}
              onClick={() => setActiveCategory('All')}
            >
              All Items ({menuItems.length})
            </button>
            {categoriesInMenu.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`px-4 py-2 rounded-full text-xs font-bold transition whitespace-nowrap ${activeCategory === cat ? 'bg-amber-500 text-black shadow-lg' : 'bg-gray-900 text-gray-300 hover:bg-gray-800 border border-gray-800'}`}
                onClick={() => setActiveCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Dish Items Section */}
        <div className="max-w-5xl mx-auto px-4 py-6">
          {loadingMenu ? (
            <div className="p-12 text-center text-gray-400">
              <Loader2 className="mx-auto mb-3 animate-spin text-amber-500" size={32} />
              <p className="text-sm">Loading delicious dishes from {selectedRestaurant.name}...</p>
            </div>
          ) : menuError ? (
            <div className="p-6 bg-red-950/40 border border-red-800 rounded-xl text-center text-red-300 text-sm">
              {menuError}
            </div>
          ) : filteredMenuItems.length === 0 ? (
            <div className="p-12 text-center text-gray-400 bg-gray-900/40 rounded-xl border border-gray-800">
              <UtensilsCrossed size={36} className="mx-auto text-amber-500/50 mb-2" />
              <p className="font-semibold text-gray-300">No dishes in this category.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredMenuItems.map((item) => {
                const qtyInCart = isThisRestInCart ? getItemCartQuantity(item._id) : 0;
                const dishImg = getDishImageUrl(item);

                return (
                  <div key={item._id} className="dish-card bg-gray-900 border border-gray-800 hover:border-gray-700 rounded-2xl p-4 flex justify-between gap-4 transition shadow-sm hover:shadow-md">
                    <div className="flex-1 space-y-1.5">
                      <div className="flex items-center gap-2">
                        <span className="w-3 h-3 border border-emerald-500 flex items-center justify-center p-0.5 rounded-sm">
                          <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full" />
                        </span>
                        <h4 className="font-bold text-base text-white">{item.name}</h4>
                      </div>

                      <div className="text-amber-400 font-extrabold text-base">
                        {formatRupees(item.priceInPaise)}
                      </div>

                      {item.description && (
                        <p className="text-xs text-gray-400 line-clamp-2 leading-relaxed">
                          {item.description}
                        </p>
                      )}

                      {!item.isAvailable && (
                        <span className="inline-block text-[10px] uppercase font-bold text-red-400 bg-red-950/60 px-2 py-0.5 rounded border border-red-900">
                          Currently Unavailable
                        </span>
                      )}
                    </div>

                    {/* Dish Image & Add Controls */}
                    <div className="flex flex-col items-center gap-2">
                      <div className="w-24 h-24 rounded-xl overflow-hidden bg-gray-800 relative border border-gray-800">
                        <img src={dishImg} alt={item.name} className="w-full h-full object-cover" />
                      </div>

                      {item.isAvailable && (
                        qtyInCart > 0 ? (
                          <div className="flex items-center bg-amber-500 text-black rounded-lg text-xs font-bold overflow-hidden shadow">
                            <button
                              onClick={() => updateQuantity(item._id, qtyInCart - 1)}
                              className="px-2 py-1.5 hover:bg-amber-600 transition"
                              title="Decrease quantity"
                            >
                              <Minus size={14} />
                            </button>
                            <span className="px-3 text-sm font-extrabold">{qtyInCart}</span>
                            <button
                              onClick={() => updateQuantity(item._id, qtyInCart + 1)}
                              className="px-2 py-1.5 hover:bg-amber-600 transition"
                              title="Increase quantity"
                            >
                              <Plus size={14} />
                            </button>
                          </div>
                        ) : (
                          <Button
                            size="xs"
                            variant="primary"
                            className="w-24 justify-center font-bold"
                            onClick={() => handleAddToCart(selectedRestaurant, item)}
                            disabled={!selectedRestaurant.isAcceptingOrders}
                          >
                            + ADD
                          </Button>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Floating Cart Summary Bar */}
        {cartCount > 0 && (
          <div className="fixed bottom-4 left-4 right-4 max-w-xl mx-auto z-50">
            <div className="bg-amber-500 text-black p-4 rounded-2xl shadow-2xl flex justify-between items-center border border-amber-400/50 animate-in slide-in-from-bottom duration-300">
              <div>
                <span className="text-xs uppercase font-extrabold text-black/70 tracking-wider">
                  {cartCount} {cartCount === 1 ? 'item' : 'items'} in Cart
                </span>
                <div className="text-xl font-black">
                  {formatRupees(subtotalInPaise)} <span className="text-xs font-semibold text-black/80">+ delivery</span>
                </div>
              </div>

              <Button
                variant="dark"
                size="md"
                onClick={() => onCheckout?.()}
                className="font-bold gap-2 px-5 py-2.5 rounded-xl shadow-md"
              >
                View Cart & Checkout <ChevronRight size={18} />
              </Button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // RESTAURANT DISCOVERY VIEW MODE
  return (
    <div className="customer-discovery space-y-6">
      {/* Location & Search Hero Section */}
      <Card title="Discover authentic Indian food near you" subtitle="Select your delivery locality or search for favourite dishes and dining spots." icon={Compass}>
        <div className="location-picker-section space-y-4">
          <div className="flex justify-between items-center gap-3 flex-wrap">
            <label className="picker-label flex items-center gap-1.5 font-bold text-sm text-gray-200">
              <MapPin size={18} className="text-amber-500" /> Delivery Location:
            </label>
            <select
              value={selectedLocality.label}
              onChange={(e) => {
                const loc = DELIVERY_LOCALITIES.find((l) => l.label === e.target.value);
                if (loc) setSelectedLocality(loc);
              }}
              className="bg-gray-800 text-white font-semibold text-sm px-3 py-2 rounded-lg border border-gray-700 focus:outline-none focus:border-amber-500"
            >
              {DELIVERY_LOCALITIES.map((loc) => (
                <option key={loc.label} value={loc.label}>{loc.label}</option>
              ))}
            </select>
          </div>

          <form className="search-bar-form flex gap-2" onSubmit={(e) => { e.preventDefault(); fetchRestaurants(selectedLocality, activeCuisine, searchQuery); }}>
            <div className="relative flex-1">
              <Search size={18} className="absolute left-3.5 top-3.5 text-gray-400" />
              <input
                type="text"
                placeholder="Search for restaurants, biryani, dosas, thalis..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-10 py-2.5 bg-gray-900 text-sm rounded-xl border border-gray-700 text-white focus:outline-none focus:border-amber-500 transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-3 text-xs text-gray-400 hover:text-white bg-gray-800 hover:bg-gray-700 rounded-full w-5 h-5 flex items-center justify-center"
                  title="Clear search"
                >
                  <XCircle size={12} />
                </button>
              )}
            </div>
            <Button type="submit" variant="primary" size="md" icon={Search}>Search</Button>
          </form>

          {/* Cuisine Filter Pills */}
          <div className="cuisine-pills-container flex gap-2 overflow-x-auto pt-2 pb-1 scrollbar-none">
            {CUISINE_CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                className={`cuisine-pill-btn px-3.5 py-1.5 text-xs font-semibold rounded-full transition whitespace-nowrap ${activeCuisine === c ? 'bg-amber-500 text-black font-bold shadow' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'}`}
                onClick={() => setActiveCuisine(c)}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {error && (
        <div className="search-error-banner p-3 bg-red-900/30 text-red-300 text-sm rounded-xl border border-red-800 flex justify-between items-center">
          <span>{error}</span>
          <button className="underline font-bold" onClick={() => fetchRestaurants(selectedLocality, activeCuisine, searchQuery)}>Retry</button>
        </div>
      )}

      {/* Results Header */}
      <div className="results-header flex justify-between items-center border-b border-gray-800 pb-3">
        <h4 className="font-bold text-gray-200 text-base">
          Kitchens delivering to <span className="text-amber-400">{selectedLocality.label}</span> {activeCuisine !== 'All' ? `• ${activeCuisine}` : ''}
        </h4>
        <span className="results-count text-xs text-amber-400 font-semibold bg-amber-500/10 px-2.5 py-1 rounded-full border border-amber-500/20">
          {loading ? 'Searching...' : `${totalResults || restaurants.length} Kitchens`}
        </span>
      </div>

      {/* Restaurant Cards Grid */}
      {loading ? (
        <div className="loading-state p-12 text-center bg-gray-900/40 rounded-2xl border border-gray-800">
          <Loader2 className="mx-auto mb-3 animate-spin text-amber-500" size={36} />
          <p className="text-gray-400 text-sm">Finding top kitchens in your area...</p>
        </div>
      ) : restaurants.length === 0 ? (
        <div className="empty-search-state p-12 text-center bg-gray-900/40 rounded-2xl border border-gray-800 space-y-2">
          <UtensilsCrossed size={48} className="mx-auto text-amber-500/60 mb-2" />
          <p className="font-bold text-gray-200 text-base">No kitchens currently found for this filter.</p>
          <span className="empty-subtext text-xs text-gray-400 max-w-sm mx-auto block">
            {searchQuery ? `Try a different search term or clear the search.` : 'Try selecting a different locality or cuisine category above.'}
          </span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {restaurants.map((rest) => {
            const status = STATUS_BADGE[rest.status] || STATUS_BADGE.OPEN;
            const coverImg = getRestaurantCoverUrl(rest);

            return (
              <div
                key={rest._id}
                onClick={() => rest.isAcceptingOrders && handleOpenMenu(rest)}
                className={`restaurant-card group bg-gray-900 border border-gray-800 hover:border-amber-500/60 rounded-2xl overflow-hidden transition-all duration-300 flex flex-col justify-between cursor-pointer shadow-md hover:shadow-xl ${!rest.isAcceptingOrders ? 'opacity-75' : ''}`}
              >
                <div>
                  {/* Card Cover Header */}
                  <div className="relative h-44 w-full overflow-hidden bg-gray-800">
                    <img src={coverImg} alt={rest.name} className="w-full h-full object-cover group-hover:scale-105 transition duration-500" />
                    <div className="absolute inset-0 bg-gradient-to-t from-gray-900 via-transparent to-black/30" />
                    <span className="absolute top-3 right-3 bg-gray-900/80 backdrop-blur text-amber-400 font-extrabold text-xs px-2.5 py-1 rounded-lg border border-amber-500/30 flex items-center gap-1">
                      <Star size={12} fill="currentColor" /> {formatRating(rest.rating)}
                    </span>
                    <span className={`absolute bottom-3 left-3 text-[11px] font-bold px-2.5 py-0.5 rounded-md ${rest.isAcceptingOrders ? 'bg-emerald-500/90 text-white' : 'bg-red-900/90 text-red-200'}`}>
                      {rest.isAcceptingOrders ? 'Accepting Orders' : 'Not Accepting'}
                    </span>
                  </div>

                  {/* Card Info Content */}
                  <div className="p-4 space-y-2">
                    <h4 className="restaurant-title font-extrabold text-lg text-white group-hover:text-amber-400 transition">{rest.name}</h4>
                    <p className="text-xs text-gray-300 font-medium">{rest.cuisines?.join(', ')}</p>
                    {rest.description && <p className="text-xs text-gray-400 line-clamp-2">{rest.description}</p>}
                    <p className="text-xs text-gray-400 flex items-center gap-1 pt-1">
                      <MapPin size={13} className="text-amber-500" /> {rest.address?.street}, {rest.address?.city}
                    </p>
                  </div>
                </div>

                {/* Card Footer Action */}
                <div className="p-4 pt-0">
                  <Button
                    size="sm"
                    variant="primary"
                    className="w-full justify-between font-bold"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (rest.isAcceptingOrders) handleOpenMenu(rest);
                    }}
                    disabled={!rest.isAcceptingOrders}
                  >
                    <span>View Menu & Dishes</span>
                    <ChevronRight size={16} />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default CustomerRestaurantSearch;
