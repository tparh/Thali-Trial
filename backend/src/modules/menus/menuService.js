// backend/src/modules/menus/menuService.js
import mongoose from 'mongoose';
import { Menu } from './menuModel.js';
import { MenuItem } from './menuItemModel.js';
import { Restaurant } from '../restaurants/restaurantModel.js';
import { AppError } from '../../shared/errors/AppError.js';
import { CACHE_TTL } from '../../config/cacheConfig.js';
import { deleteByPattern, get as getCache, nsKey, set as setCache } from '../../shared/services/cacheService.js';

const restaurantMenusCacheKey = (restaurantId, page, limit) => nsKey(`restaurant:${restaurantId}:menus:${JSON.stringify({ page, limit })}`);
const restaurantMenusCachePattern = (restaurantId) => nsKey(`restaurant:${restaurantId}:menus:*`);
const menuItemsCachePattern = (menuId) => nsKey(`menu:${menuId}:items:*`);

/** Helper to verify the restaurant belongs to the authenticated user */
const verifyOwnership = async (userId, restaurantId) => {
  const restaurant = await Restaurant.findById(restaurantId).select('ownerId');
  if (!restaurant) {
    throw new AppError('Restaurant not found', 404);
  }
  if (restaurant.ownerId.toString() !== userId) {
    throw new AppError('You do not have permission to access this restaurant', 403);
  }
  return restaurant;
};

export const createMenu = async (userId, payload) => {
  const { restaurantId, name, description, status } = payload;
  await verifyOwnership(userId, restaurantId);
  const menu = await Menu.create({ restaurant: restaurantId, name, description, status });
  await deleteByPattern(restaurantMenusCachePattern(restaurantId));
  return menu;
};

export const getMenuById = async (userId, menuId) => {
  const menu = await Menu.findById(menuId).populate('restaurant');
  if (!menu) throw new AppError('Menu not found', 404);
  // Ensure the menu belongs to a restaurant owned by the user
  if (menu.restaurant.ownerId.toString() !== userId) {
    throw new AppError('Forbidden', 403);
  }
  return menu;
};

export const updateMenu = async (userId, menuId, payload) => {
  const menu = await Menu.findById(menuId).populate('restaurant');
  if (!menu) throw new AppError('Menu not found', 404);
  if (menu.restaurant.ownerId.toString() !== userId) {
    throw new AppError('Forbidden', 403);
  }
  Object.assign(menu, payload);
  await menu.save();
  await deleteByPattern(restaurantMenusCachePattern(menu.restaurant._id));
  await deleteByPattern(menuItemsCachePattern(menuId));
  return menu;
};

export const deleteMenu = async (userId, menuId) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const menu = await Menu.findById(menuId).populate('restaurant').session(session);
    if (!menu) throw new AppError('Menu not found', 404);
    if (menu.restaurant.ownerId.toString() !== userId) {
      throw new AppError('Forbidden', 403);
    }
    // Delete associated items
    await MenuItem.deleteMany({ menu: menuId }).session(session);
    // Delete the menu itself
    await menu.deleteOne({ session });
    await session.commitTransaction();
    session.endSession();
    await deleteByPattern(restaurantMenusCachePattern(menu.restaurant._id));
    await deleteByPattern(menuItemsCachePattern(menuId));
    return; // nothing to return
  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    throw err;
  }
};

export const listMenus = async (userId, { page = 1, limit = 10 } = {}) => {
  const skip = (page - 1) * limit;
  // Find restaurants owned by user
  const ownedRestaurants = await Restaurant.find({ ownerId: userId }).select('_id');
  const restaurantIds = ownedRestaurants.map(r => r._id);
  const query = { restaurant: { $in: restaurantIds } };
  const menus = await Menu.find(query).skip(skip).limit(limit).sort({ createdAt: -1 });
  const total = await Menu.countDocuments(query);
  return { menus, total, page, limit };
};

/** Owner endpoint: list ALL menus (ACTIVE + INACTIVE) for a restaurant the user owns */
export const listMenusByRestaurant = async (userId, restaurantId, { page = 1, limit = 10 } = {}) => {
  await verifyOwnership(userId, restaurantId);
  const skip = (page - 1) * limit;
  const query = { restaurant: restaurantId }; // no status filter
  const menus = await Menu.find(query).skip(skip).limit(limit).sort({ createdAt: -1 });
  const total = await Menu.countDocuments(query);
  return { menus, total, page, limit };
};

export const publicListMenus = async (restaurantId, { page = 1, limit = 10 } = {}) => {
  const cacheKey = restaurantMenusCacheKey(restaurantId, page, limit);
  const cachedMenus = await getCache(cacheKey);
  // Only use cached result if it actually contains menus
  if (cachedMenus && cachedMenus.menus?.length > 0) return cachedMenus;

  const skip = (page - 1) * limit;
  const query = { restaurant: restaurantId, status: 'ACTIVE' };
  const menus = await Menu.find(query).skip(skip).limit(limit).sort({ createdAt: -1 });
  const total = await Menu.countDocuments(query);
  const result = { menus, total, page, limit };
  // Only cache non-empty results
  if (menus.length > 0) await setCache(cacheKey, result, CACHE_TTL.MENU_LIST);
  return result;
};
