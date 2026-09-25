export const ROLE = {
  CUSTOMER: 'CUSTOMER',
  RESTAURANT_OWNER: 'RESTAURANT_OWNER',
  DELIVERY_PARTNER: 'DELIVERY_PARTNER',
  ADMIN: 'ADMIN'
};

export const roleLabel = (role) => {
  switch (role) {
    case ROLE.RESTAURANT_OWNER:
      return 'Restaurant owner';
    case ROLE.DELIVERY_PARTNER:
      return 'Delivery partner';
    case ROLE.ADMIN:
      return 'Admin';
    default:
      return 'Customer';
  }
};

export const homeViewFor = (user) => {
  if (user?.role === ROLE.RESTAURANT_OWNER) return 'owner';
  if (user?.role === ROLE.DELIVERY_PARTNER) return 'delivery';
  if (user?.role === ROLE.ADMIN) return 'admin';
  return 'discover';
};

export const allowedViewsFor = (user) => {
  if (user?.role === ROLE.RESTAURANT_OWNER) return ['owner', 'account'];
  if (user?.role === ROLE.DELIVERY_PARTNER) return ['delivery', 'account'];
  if (user?.role === ROLE.ADMIN) return ['admin', 'discover', 'orders', 'owner', 'delivery', 'account'];
  return ['discover', 'orders', 'account'];
};

export const isOpsRole = (user) =>
  user?.role === ROLE.RESTAURANT_OWNER || user?.role === ROLE.DELIVERY_PARTNER || user?.role === ROLE.ADMIN;
