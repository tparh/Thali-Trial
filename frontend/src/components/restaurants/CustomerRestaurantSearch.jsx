import React, { useState, useEffect } from 'react';
import { Search, MapPin, Compass, UtensilsCrossed, CheckCircle2, ChevronRight } from 'lucide-react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { apiClient } from '../../services/apiClient';
import { useCart } from '../../context/CartContext';
import { formatRupees } from '../../utils/money';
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
  'Gujarati'
];

export const CustomerRestaurantSearch = ({ onCheckout, onRequireAuth, user }) => {
  const { addItem } = useCart();
  const [selectedLocality, setSelectedLocality] = useState(DELIVERY_LOCALITIES[0]);
  const [activeCuisine, setActiveCuisine] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [restaurants, setRestaurants] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [selectedRestaurant, setSelectedRestaurant] = useState(null);
  const [menuItems, setMenuItems] = useState([]);
  const [activeCategory, setActiveCategory] = useState('All');
  const [loadingMenu, setLoadingMenu] = useState(false);
  const [menuError, setMenuError] = useState(null);

  const fetchRestaurants = async (locality, cuisine, searchKeyword) => {
    setLoading(true);
    setError(null);

    try {
      let endpoint = `/api/v1/restaurants/nearby?longitude=${locality.lng}&latitude=${locality.lat}`;
      if (searchKeyword && searchKeyword.trim()) {
        endpoint = `/api/v1/search/restaurants?q=${encodeURIComponent(searchKeyword.trim())}&longitude=${locality.lng}&latitude=${locality.lat}`;
      }
      if (cuisine && cuisine !== 'All') {
        endpoint += `&cuisine=${encodeURIComponent(cuisine)}`;
      }

      const res = await apiClient(endpoint);
      setRestaurants(res.data?.restaurants || []);
    } catch (err) {
      setError(err.message || 'Unable to load restaurants');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRestaurants(selectedLocality, activeCuisine, searchQuery);
  }, [selectedLocality, activeCuisine]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchRestaurants(selectedLocality, activeCuisine, searchQuery);
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    fetchRestaurants(selectedLocality, activeCuisine, '');
  };

  const handleOpenMenu = async (restaurant) => {
    setSelectedRestaurant(restaurant);
    setLoadingMenu(true);
    setMenuError(null);
    try {
      const menuRes = await apiClient(`/api/v1/restaurants/${restaurant._id}/menus`);
      const activeMenus = menuRes.data?.menus || [];

      if (activeMenus.length === 0) {
        setMenuItems([]);
        return;
      }

      const firstMenu = activeMenus[0];
      const itemsRes = await apiClient(`/api/v1/public/menus/${firstMenu._id}/items`);
      setMenuItems(itemsRes.data?.items || []);
    } catch (err) {
      setMenuError(err.message || 'Failed to fetch restaurant menu');
    } finally {
      setLoadingMenu(false);
    }
  };

  const displayedRestaurants = restaurants.filter((r) => {
    if (activeCuisine === 'All') return true;
    if (!r.cuisines || !Array.isArray(r.cuisines)) return true;
    return r.cuisines.some((c) => c.toLowerCase().includes(activeCuisine.toLowerCase()));
  });

  const categoriesInMenu = Array.from(new Set(menuItems.map((i) => i.category || 'Main Course')));
  const filteredMenuItems = activeCategory === 'All'
    ? menuItems
    : menuItems.filter((i) => (i.category || 'Main Course') === activeCategory);

  return (
    <Card
      title="Discover authentic Indian food near you"
      subtitle="Select your delivery locality or search for your favourite dishes and dining spots."
      icon={Compass}
    >
      {/* Location Bar */}
      <div className="location-picker-section">
        <div className="flex justify-between items-center mb-3">
          <label className="picker-label flex items-center gap-1.5 font-bold text-sm text-gray-200">
            <MapPin size={18} className="text-amber-500" /> Delivery Location:
          </label>
          <select
            value={selectedLocality.label}
            onChange={(e) => {
              const loc = DELIVERY_LOCALITIES.find((l) => l.label === e.target.value);
              if (loc) setSelectedLocality(loc);
            }}
            className="bg-gray-800 text-white font-semibold text-sm px-3 py-1.5 rounded-lg border border-gray-700 focus:outline-none focus:border-amber-500"
          >
            {DELIVERY_LOCALITIES.map((loc) => (
              <option key={loc.label} value={loc.label}>{loc.label}</option>
            ))}
          </select>
        </div>

        {/* Dish/Restaurant Search Bar */}
        <form className="search-bar-form flex gap-2" onSubmit={handleSearchSubmit}>
          <div className="relative flex-1">
            <Search size={18} className="absolute left-3 top-3 text-gray-400" />
            <input
              type="text"
              placeholder="Search for restaurants, biryani, dosas, thalis..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-10 py-2 bg-gray-900 text-sm rounded-lg border border-gray-700 text-white focus:outline-none focus:border-amber-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={handleClearSearch}
                className="absolute right-3 top-2.5 text-xs text-gray-400 hover:text-white bg-gray-800 hover:bg-gray-700 rounded-full w-5 h-5 flex items-center justify-center"
                title="Clear search"
              >
                ✕
              </button>
            )}
          </div>
          <Button type="submit" variant="primary" size="sm" icon={Search}>
            Search
          </Button>
        </form>

        {/* Cuisine Filter Pills */}
        <div className="cuisine-pills-container flex gap-2 overflow-x-auto pt-3 pb-1">
          {CUISINE_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              className={`cuisine-pill-btn ${activeCuisine === c ? 'active' : ''}`}
              onClick={() => setActiveCuisine(c)}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="search-error-banner p-3 bg-red-900/30 text-red-300 text-sm rounded border border-red-800 my-4">{error}</div>}

      {/* Results Header */}
      <div className="results-header flex justify-between items-center my-4 border-b border-gray-800 pb-2">
        <h4 className="font-bold text-gray-200 text-sm">
          Kitchens delivering to {selectedLocality.label} {activeCuisine !== 'All' ? `• ${activeCuisine}` : ''}
        </h4>
        <span className="results-count text-xs text-amber-400 font-semibold">{displayedRestaurants.length} Restaurants Found</span>
      </div>

      {/* Restaurants List Grid */}
      {loading ? (
        <p className="loading-text text-gray-400 p-6 text-center">Finding top kitchens in your area...</p>
      ) : displayedRestaurants.length === 0 ? (
        <div className="empty-search-state p-8 text-center bg-gray-900/40 rounded-lg border border-gray-800">
          <UtensilsCrossed size={40} className="mx-auto text-amber-500/60 mb-2" />
          <p className="font-semibold text-gray-300">No restaurants currently found for this filter.</p>
          <span className="empty-subtext text-xs text-gray-500 mt-1 block">
            {activeCuisine !== 'All' ? `No kitchens serving ${activeCuisine} in ${selectedLocality.label}. Try selecting "All" or a different locality.` : 'Try selecting a different locality above.'}
          </span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {displayedRestaurants.map((rest) => (
            <div key={rest._id} className="restaurant-card bg-gray-900 border border-gray-800 hover:border-amber-500/50 rounded-xl p-4 transition flex flex-col justify-between space-y-3">
              <div>
                <div className="flex justify-between items-start">
                  <h4 className="restaurant-title font-bold text-base text-white">{rest.name}</h4>
                  <span className="bg-amber-500/10 text-amber-400 font-bold text-xs px-2 py-0.5 rounded border border-amber-500/20">
                    ★ {rest.rating || '4.5'}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1 my-2">
                  {rest.cuisines?.map((c) => (
                    <Badge key={c} variant="info">{c}</Badge>
                  ))}
                </div>

                <p className="text-xs text-gray-400 line-clamp-2">{rest.description || 'Authentic Indian dining delivered fresh.'}</p>
              </div>

              <div className="pt-2 border-t border-gray-800 flex justify-between items-center">
                <span className="text-xs text-gray-400">
                  {rest.address?.street}, {rest.address?.city}
                </span>
                <Button size="xs" variant="primary" icon={ChevronRight} onClick={() => handleOpenMenu(rest)}>
                  View Menu
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Restaurant Menu Modal */}
      {selectedRestaurant && (
        <div className="modal-backdrop fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50">
          <div className="modal-content bg-gray-900 border border-gray-700 rounded-xl p-6 max-w-xl w-full max-h-[85vh] overflow-y-auto space-y-4">
            <div className="flex justify-between items-start border-b border-gray-800 pb-3">
              <div>
                <h3 className="text-xl font-bold text-amber-400">{selectedRestaurant.name}</h3>
                <p className="text-xs text-gray-400">{selectedRestaurant.address?.street}, {selectedRestaurant.address?.city}</p>
              </div>
              <Button size="xs" variant="secondary" onClick={() => setSelectedRestaurant(null)}>Close</Button>
            </div>

            {/* Menu Item Category Pills */}
            {categoriesInMenu.length > 0 && (
              <div className="flex gap-2 overflow-x-auto pb-2 border-b border-gray-800">
                <button
                  type="button"
                  className={`px-3 py-1 text-xs font-semibold rounded-lg transition ${activeCategory === 'All' ? 'bg-amber-500 text-black font-bold' : 'bg-gray-800 text-gray-300'}`}
                  onClick={() => setActiveCategory('All')}
                >
                  All ({menuItems.length})
                </button>
                {categoriesInMenu.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`px-3 py-1 text-xs font-semibold rounded-lg transition ${activeCategory === cat ? 'bg-amber-500 text-black font-bold' : 'bg-gray-800 text-gray-300'}`}
                    onClick={() => setActiveCategory(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}

            {loadingMenu ? (
              <p className="p-4 text-gray-400 text-center">Loading restaurant menu...</p>
            ) : menuError ? (
              <p className="p-4 text-red-400 text-center">{menuError}</p>
            ) : filteredMenuItems.length === 0 ? (
              <p className="p-4 text-gray-400 text-center">No menu items available in this category.</p>
            ) : (
              <div className="menu-items-list space-y-3">
                {filteredMenuItems.map((item) => (
                  <div key={item._id} className="item-row flex justify-between items-center p-3 bg-gray-800/60 rounded-lg border border-gray-800">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-semibold text-sm text-white">{item.name}</h4>
                        <span className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded bg-gray-700 text-gray-300">{item.category || 'Main Course'}</span>
                      </div>
                      {item.description && <p className="text-xs text-gray-400 mt-0.5">{item.description}</p>}
                      <span className="text-emerald-400 text-sm font-bold mt-1 inline-block">{formatRupees(item.priceInPaise)}</span>
                    </div>

                    <Button
                      size="xs"
                      variant="primary"
                      onClick={() => (user ? addItem(selectedRestaurant, item) : onRequireAuth?.())}
                    >
                      + Add to Cart
                    </Button>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-5 pt-3 border-t border-gray-800 flex justify-end gap-3">
              <Button size="sm" variant="secondary" onClick={() => setSelectedRestaurant(null)}>Close</Button>
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  setSelectedRestaurant(null);
                  onCheckout?.();
                }}
              >
                Proceed to Cart & Checkout
              </Button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
};
