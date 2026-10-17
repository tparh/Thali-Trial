import { useEffect, useState } from 'react';
import { Bell, MapPin, ShoppingBag, UtensilsCrossed, Bike, Store, Shield } from 'lucide-react';
import { Button } from './components/ui/Button';
import { Navbar } from './components/layout/Navbar';
import { Footer } from './components/layout/Footer';
import { AuthModal } from './components/auth/AuthModal';
import { CustomerRestaurantSearch } from './components/restaurants/CustomerRestaurantSearch';
import { OrdersPage } from './components/orders/OrdersPage';
import { DriverDashboard } from './components/delivery/DriverDashboard';
import { RestaurantOwnerDashboard } from './components/restaurants/RestaurantOwnerDashboard';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { apiClient, getAuthToken, setAuthToken, removeAuthToken } from './services/apiClient';
import { socketService } from './services/socketService';
import { allowedViewsFor, homeViewFor, isOpsRole, ROLE } from './utils/roles';
import { useToast } from './components/ui/Toast';
import './App.css';

const VIEW_STORAGE_KEY = 'thalitrail_view';

const resolveView = (user, requested) => {
  const allowed = allowedViewsFor(user);
  if (requested && allowed.includes(requested)) return requested;
  return homeViewFor(user);
};

export function App() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(!getAuthToken());
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [view, setView] = useState(() => sessionStorage.getItem(VIEW_STORAGE_KEY) || 'discover');
  const [notifications, setNotifications] = useState([]);

  const changeView = (nextView) => {
    const resolved = resolveView(user, nextView);
    setView(resolved);
    sessionStorage.setItem(VIEW_STORAGE_KEY, resolved);
  };

  const handleSwitchDemo = async (email) => {
    try {
      const res = await apiClient('/api/v1/auth/demo-login', {
        method: 'POST',
        body: { email }
      });
      const token = res.data?.token;
      const nextUser = res.data?.user;
      if (token && nextUser) {
        setAuthToken(token);
        setUser(nextUser);
        const nextView = homeViewFor(nextUser);
        setView(nextView);
        sessionStorage.setItem(VIEW_STORAGE_KEY, nextView);
      }
    } catch (err) {
      toast.error(`Demo login error: ${err.message}`);
    }
  };

  useEffect(() => {
    if (!getAuthToken()) {
      setAuthReady(true);
      return undefined;
    }
    apiClient('/api/v1/auth/me')
      .then((r) => {
        const nextUser = r.data?.user || null;
        setUser(nextUser);
        const stored = sessionStorage.getItem(VIEW_STORAGE_KEY);
        setView(resolveView(nextUser, stored));
      })
      .catch(removeAuthToken)
      .finally(() => setAuthReady(true));
  }, []);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      return undefined;
    }
    apiClient('/api/v1/notifications')
      .then((r) => setNotifications(r.data?.notifications || []))
      .catch(() => setNotifications([]));
  }, [user]);

  useEffect(() => {
    if (!user || !getAuthToken()) return undefined;
    socketService.connect(getAuthToken());
    const onNew = (notification) => {
      setNotifications((current) => [{ ...notification, _id: notification.id, isRead: false, readAt: null }, ...current]);
    };
    socketService.onNotificationNew(onNew);
    return () => {
      socketService.disconnect();
    };
  }, [user]);

  const logout = () => {
    removeAuthToken();
    setUser(null);
    setNotifications([]);
    sessionStorage.removeItem(VIEW_STORAGE_KEY);
    setView('discover');
  };

  const unreadCount = notifications.filter((n) => !n.readAt && !n.isRead).length;

  return (
    <div className={`app-shell ${user?.role === ROLE.RESTAURANT_OWNER ? 'shell-owner' : ''} ${user?.role === ROLE.DELIVERY_PARTNER ? 'shell-delivery' : ''}`}>
      <Navbar
        user={user}
        onOpenAuth={() => setAuthModalOpen(true)}
        onLogout={logout}
        onHome={() => changeView(homeViewFor(user))}
        onOpenCart={() => (user ? changeView('orders') : setAuthModalOpen(true))}
        unreadCount={unreadCount}
        onOpenNotifications={() => changeView('account')}
        onSwitchDemo={handleSwitchDemo}
      />
      <main>
        {!isOpsRole(user) && (
          <section className="product-hero">
            <div className="container hero-grid">
              <div>
                <p className="eyebrow"><MapPin size={15} /> Delivering across Nagpur & Maharashtra</p>
                <h1>Good food,<br /><em>right at your door.</em></h1>
                <p className="hero-copy">
                  Discover comforting Indian favourites from neighbourhood kitchens, with live updates from kitchen to doorstep.
                </p>
                <div className="hero-actions">
                  <button className="hero-cta" onClick={() => document.getElementById('discover')?.scrollIntoView({ behavior: 'smooth' })}>
                    Explore restaurants <UtensilsCrossed size={18} />
                  </button>
                  {user && (
                    <button className="text-cta" onClick={() => changeView('orders')}>
                      <ShoppingBag size={17} /> Your orders
                    </button>
                  )}
                </div>
              </div>
              <div className="hero-art" aria-hidden="true">
                <span>🍛</span>
                <small>Freshly made,<br />thoughtfully delivered</small>
              </div>
            </div>
          </section>
        )}

        {user?.role === ROLE.RESTAURANT_OWNER && (
          <section className="ops-hero owner-hero">
            <div className="container">
              <p className="eyebrow"><Store size={15} /> Kitchen operations</p>
              <h1>Keep the thalis moving.</h1>
              <p>Accept incoming tickets, cook, and mark orders ready for pickup — without leaving the pass.</p>
            </div>
          </section>
        )}

        {user?.role === ROLE.DELIVERY_PARTNER && (
          <section className="ops-hero delivery-hero">
            <div className="container">
              <p className="eyebrow"><Bike size={15} /> On-shift</p>
              <h1>Pick up. Deliver. Repeat.</h1>
              <p>Go online, claim nearby drops, and keep customers updated from restaurant to door.</p>
            </div>
          </section>
        )}

        {user?.role === ROLE.ADMIN && (
          <section className="ops-hero admin-hero">
            <div className="container">
              <p className="eyebrow"><Shield size={15} /> Administration</p>
              <h1>Platform Command & Telemetry</h1>
              <p>Monitor service health, database readiness probes, and system performance metrics.</p>
            </div>
          </section>
        )}

        <div className="container product-nav">
          {!isOpsRole(user) && (
            <>
              <button className={view === 'discover' ? 'active' : ''} onClick={() => changeView('discover')}>Discover</button>
              <button className={view === 'orders' ? 'active' : ''} onClick={() => (user ? changeView('orders') : setAuthModalOpen(true))}>Cart & orders</button>
            </>
          )}
          {user?.role === ROLE.RESTAURANT_OWNER && (
            <button className={view === 'owner' ? 'active' : ''} onClick={() => changeView('owner')}>Kitchen</button>
          )}
          {user?.role === ROLE.DELIVERY_PARTNER && (
            <button className={view === 'delivery' ? 'active' : ''} onClick={() => changeView('delivery')}>Deliveries</button>
          )}
          {user?.role === ROLE.ADMIN && (
            <button className={view === 'admin' ? 'active' : ''} onClick={() => changeView('admin')}>Admin Diagnostics</button>
          )}
          {user && (
            <button className={view === 'account' ? 'active' : ''} onClick={() => changeView('account')}>Account</button>
          )}
          {user && (
            <button className="notification-chip" onClick={() => changeView('account')}>
              <Bell size={15} />
              {unreadCount ? `${unreadCount} new` : 'No new updates'}
            </button>
          )}
        </div>

        <section id="discover" className="container product-content">
          {authReady && view === 'discover' && (
            <CustomerRestaurantSearch
              onCheckout={() => changeView('orders')}
              onRequireAuth={() => setAuthModalOpen(true)}
              user={user}
            />
          )}
          {view === 'orders' && (
            <OrdersPage user={user} onRequireAuth={() => setAuthModalOpen(true)} />
          )}
          {view === 'owner' && <RestaurantOwnerDashboard user={user} />}
          {view === 'delivery' && <DriverDashboard user={user} />}
          {view === 'admin' && <AdminDashboard user={user} />}
          {view === 'account' && (
            <section className="account-card p-6 bg-gray-900 border border-gray-800 rounded-xl space-y-6 max-w-2xl mx-auto">
              <div className="flex justify-between items-start border-b border-gray-800 pb-4">
                <div>
                  <span className="text-xs uppercase font-bold text-amber-500">User Profile</span>
                  <h2 className="text-2xl font-bold text-white mt-1">{user?.name}</h2>
                  <p className="text-sm text-gray-400">{user?.email}</p>
                </div>
                <span className="px-3 py-1 bg-amber-500/10 border border-amber-500/30 text-amber-400 font-semibold text-xs rounded-full">
                  {roleLabelSafe(user?.role)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-4 text-sm bg-gray-800/40 p-4 rounded-lg border border-gray-800">
                <div>
                  <span className="text-xs text-gray-400 block">Phone Number</span>
                  <span className="font-medium">{user?.phone || '+91 98230 12345'}</span>
                </div>
                <div>
                  <span className="text-xs text-gray-400 block">Default Delivery City</span>
                  <span className="font-medium">Nagpur, MH</span>
                </div>
              </div>

              <div className="notifications-section space-y-3">
                <div className="account-notify-head flex justify-between items-center border-b border-gray-800 pb-2">
                  <h3 className="font-bold text-base text-gray-200">Notifications</h3>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      className="text-xs text-amber-400 hover:underline font-semibold"
                      onClick={async () => {
                        try {
                          await apiClient('/api/v1/notifications/read-all', { method: 'PATCH' });
                          setNotifications((current) =>
                            current.map((n) => ({ ...n, readAt: n.readAt || new Date().toISOString(), isRead: true }))
                          );
                        } catch (e) {
                          console.error(e);
                        }
                      }}
                    >
                      Mark all as read
                    </button>
                  )}
                </div>

                {notifications.length ? (
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {notifications.slice(0, 10).map((n) => (
                      <div
                        className={`p-3 rounded-lg text-sm border transition ${n.readAt || n.isRead ? 'bg-gray-800/30 border-gray-800 text-gray-400' : 'bg-gray-800 border-amber-500/40 text-white'}`}
                        key={n._id || n.id}
                      >
                        <strong className="block text-amber-400 font-semibold">{n.title || 'System Notification'}</strong>
                        <p className="text-xs mt-0.5">{n.message}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-gray-500 italic p-3 text-center bg-gray-800/20 rounded">
                    You’re all caught up. Order updates will appear here in real-time.
                  </p>
                )}
              </div>

              <div className="pt-4 border-t border-gray-800 flex justify-between items-center">
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={async () => {
                    const pass = window.prompt('WARNING: Deleting your account is permanent. Please enter your password to confirm:');
                    if (!pass) return;
                    try {
                      await apiClient('/api/v1/auth/me', {
                        method: 'DELETE',
                        body: { password: pass }
                      });
                      toast.success('Account successfully deleted.');
                      logout();
                    } catch (err) {
                      toast.error(`Account deletion failed: ${err.message}`);
                    }
                  }}
                >
                  Delete Account
                </Button>

                <Button
                  variant="secondary"
                  size="md"
                  onClick={logout}
                >
                  Sign Out of Account
                </Button>
              </div>
            </section>
          )}
        </section>
      </main>
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={(nextUser) => {
          setUser(nextUser);
          const nextView = homeViewFor(nextUser);
          setView(nextView);
          sessionStorage.setItem(VIEW_STORAGE_KEY, nextView);
        }}
      />
      <Footer />
    </div>
  );
}

function roleLabelSafe(role) {
  if (role === 'RESTAURANT_OWNER') return 'Restaurant owner';
  if (role === 'DELIVERY_PARTNER') return 'Delivery partner';
  if (role === 'ADMIN') return 'Admin';
  return 'Customer';
}
