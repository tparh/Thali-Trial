import React, { createContext, useContext, useState, useEffect } from 'react';

const CartContext = createContext();

export function CartProvider({ children }) {
  const [cart, setCart] = useState(() => {
    try {
      const saved = localStorage.getItem('food_app_cart');
      const parsed = saved ? JSON.parse(saved) : null;
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.items)) {
        return parsed;
      }
      return { restaurantId: null, restaurantName: null, items: [] };
    } catch {
      return { restaurantId: null, restaurantName: null, items: [] };
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('food_app_cart', JSON.stringify(cart));
    } catch (e) {
      console.error('Failed to save cart to localStorage', e);
    }
  }, [cart]);

  const addItem = (restaurant, item) => {
    if (!restaurant || !item) return;
    setCart((prev) => {
      const currentItems = Array.isArray(prev?.items) ? prev.items : [];
      // Single-restaurant cart invariant enforcement
      if (prev?.restaurantId && prev.restaurantId !== restaurant._id) {
        if (!window.confirm(`Your cart contains items from "${prev.restaurantName || 'another restaurant'}". Replace cart with items from "${restaurant.name}"?`)) {
          return prev;
        }
        return {
          restaurantId: restaurant._id,
          restaurantName: restaurant.name,
          items: [{ ...item, quantity: 1 }]
        };
      }

      const existingIndex = currentItems.findIndex((i) => i._id === item._id);
      let updatedItems = [];
      if (existingIndex > -1) {
        updatedItems = currentItems.map((i, idx) =>
          idx === existingIndex ? { ...i, quantity: (i.quantity || 1) + 1 } : i
        );
      } else {
        updatedItems = [...currentItems, { ...item, quantity: 1 }];
      }

      return {
        restaurantId: restaurant._id,
        restaurantName: restaurant.name,
        items: updatedItems
      };
    });
  };

  const updateQuantity = (itemId, quantity) => {
    setCart((prev) => {
      const currentItems = Array.isArray(prev?.items) ? prev.items : [];
      if (quantity <= 0) {
        const remaining = currentItems.filter((i) => i._id !== itemId);
        return {
          restaurantId: remaining.length === 0 ? null : prev.restaurantId,
          restaurantName: remaining.length === 0 ? null : prev.restaurantName,
          items: remaining
        };
      }
      return {
        ...prev,
        items: currentItems.map((i) => (i._id === itemId ? { ...i, quantity } : i))
      };
    });
  };

  const clearCart = () => {
    setCart({ restaurantId: null, restaurantName: null, items: [] });
  };

  const items = Array.isArray(cart?.items) ? cart.items : [];
  const subtotalInPaise = items.reduce((sum, item) => sum + ((item?.priceInPaise || 0) * (item?.quantity || 1)), 0);
  const deliveryFeeInPaise = items.length > 0 ? 3000 : 0;
  const totalInPaise = subtotalInPaise + deliveryFeeInPaise;

  return (
    <CartContext.Provider
      value={{
        cart: {
          restaurantId: cart?.restaurantId || null,
          restaurantName: cart?.restaurantName || null,
          items
        },
        addItem,
        updateQuantity,
        clearCart,
        subtotalInPaise,
        deliveryFeeInPaise,
        totalInPaise
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export const useCart = () => useContext(CartContext);
