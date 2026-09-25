import React from 'react';
import { Utensils, User, LogOut, KeyRound, Bell, ShoppingBag } from 'lucide-react';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { useCart } from '../../context/CartContext';
import './Navbar.css';

export const Navbar = ({ user, onOpenAuth, onLogout, onHome, onOpenCart, unreadCount = 0, onOpenNotifications, onSwitchDemo }) => {
  const { cart } = useCart();
  const totalCartItems = cart.items.reduce((total, item) => total + item.quantity, 0);

  return (
    <header className="navbar">
      <div className="container navbar-container">
        <button className="navbar-brand" onClick={onHome} aria-label="Go to home">
          <div className="logo-icon">
            <Utensils size={22} />
          </div>
          <div>
            <span className="brand-title">Thali Trail</span>
            <span className="brand-badge">Indian food, warmly delivered</span>
          </div>
        </button>

        <div className="navbar-user-section flex items-center gap-3">
          {/* Development Quick Account Switcher */}
          <div className="dev-switcher bg-gray-900 border border-gray-800 rounded-lg px-2 py-1 flex items-center gap-1.5 text-[11px] text-gray-400">
            <span className="font-bold text-amber-500 uppercase tracking-wider hidden md:inline">Demo Switch:</span>
            <button
              onClick={() => onSwitchDemo?.('customer.demo@thalitrail.test')}
              className={`px-1.5 py-0.5 rounded font-semibold transition ${user?.email === 'customer.demo@thalitrail.test' ? 'bg-amber-500 text-black font-bold' : 'hover:bg-gray-800 text-gray-300'}`}
              title="Switch to Customer Demo"
            >
              Customer
            </button>
            <button
              onClick={() => onSwitchDemo?.('owner.demo@thalitrail.test')}
              className={`px-1.5 py-0.5 rounded font-semibold transition ${user?.email === 'owner.demo@thalitrail.test' ? 'bg-amber-500 text-black font-bold' : 'hover:bg-gray-800 text-gray-300'}`}
              title="Switch to Owner Demo"
            >
              Owner
            </button>
            <button
              onClick={() => onSwitchDemo?.('driver.demo@thalitrail.test')}
              className={`px-1.5 py-0.5 rounded font-semibold transition ${user?.email === 'driver.demo@thalitrail.test' ? 'bg-amber-500 text-black font-bold' : 'hover:bg-gray-800 text-gray-300'}`}
              title="Switch to Driver Demo"
            >
              Driver
            </button>
            <button
              onClick={() => onSwitchDemo?.('admin.demo@thalitrail.test')}
              className={`px-1.5 py-0.5 rounded font-semibold transition ${user?.email === 'admin.demo@thalitrail.test' ? 'bg-amber-500 text-black font-bold' : 'hover:bg-gray-800 text-gray-300'}`}
              title="Switch to Admin Demo"
            >
              Admin
            </button>
          </div>

          {user ? (
            <>
              {user.role === 'CUSTOMER' && (
                <button
                  className="relative p-2 text-gray-300 hover:text-emerald-400 transition"
                  onClick={onOpenCart}
                  title="View Cart"
                >
                  <ShoppingBag size={20} />
                  {totalCartItems > 0 && (
                    <span className="absolute -top-1 -right-1 bg-emerald-500 text-white text-xs w-4 h-4 rounded-full flex items-center justify-center font-bold">
                      {totalCartItems}
                    </span>
                  )}
                </button>
              )}

              <button
                className="relative p-2 text-gray-300 hover:text-amber-400 transition"
                onClick={onOpenNotifications}
                title="Notifications"
              >
                <Bell size={20} />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 bg-amber-500 text-black text-xs w-4 h-4 rounded-full flex items-center justify-center font-bold animate-pulse">
                    {unreadCount}
                  </span>
                )}
              </button>

              <div className="user-profile-pill">
                <div className="user-avatar">
                  <User size={16} />
                </div>
                <div className="user-info">
                  <span className="user-name">{user.name}</span>
                  <Badge variant={user.role === 'ADMIN' ? 'error' : user.role === 'RESTAURANT_OWNER' ? 'warning' : 'info'}>
                    {user.role === 'RESTAURANT_OWNER' ? 'Kitchen Owner' : user.role === 'DELIVERY_PARTNER' ? 'Delivery Partner' : user.role}
                  </Badge>
                </div>
                <button className="logout-btn" onClick={onLogout} title="Sign Out">
                  <LogOut size={16} />
                </button>
              </div>
            </>
          ) : (
            <Button variant="primary" size="sm" icon={KeyRound} onClick={onOpenAuth}>
              Sign In / Register
            </Button>
          )}
        </div>
      </div>
    </header>
  );
};
