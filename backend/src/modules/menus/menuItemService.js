// backend/src/modules/menus/menuItemService.js
import mongoose from 'mongoose';
import { Menu } from './menuModel.js';
import { MenuItem } from './menuItemModel.js';
import { Restaurant } from '../restaurants/restaurantModel.js';
import { AppError } from '../../shared/errors/AppError.js';
import { CACHE_TTL } from '../../config/cacheConfig.js';
import { deleteByPattern, get as getCache, nsKey, set as setCache } from '../../shared/services/cacheService.js';

const menuItemsCacheKey = (menuId, page, limit) => nsKey(`menu:${menuId}:items:${JSON.stringify({ page, limit })}`);
const menuItemsCachePattern = (menuId) => nsKey(`menu:${menuId}:items:*`);

/** Verify that the menu belongs to a restaurant owned by the user */
const verifyMenuOwnership = async (userId, menuId) => {
  const menu = await Menu.findById(menuId).populate('restaurant');
  if (!menu) throw new AppError('Menu not found', 404);
  if (!menu.restaurant) throw new AppError('Restaurant reference missing', 500);
  if (menu.restaurant.ownerId.toString() !== userId) {
    throw new AppError('You do not have permission to access this menu', 403);
  }
  return menu;
};

export const createMenuItem = async (userId, menuId, payload) => {
  await verifyMenuOwnership(userId, menuId);
  const item = await MenuItem.create({ menu: menuId, ...payload });
  await deleteByPattern(menuItemsCachePattern(menuId));
  return item;
};

export const getMenuItem = async (userId, menuId, itemId) => {
  await verifyMenuOwnership(userId, menuId);
  const item = await MenuItem.findOne({ _id: itemId, menu: menuId });
  if (!item) throw new AppError('Menu item not found', 404);
  return item;
};

export const updateMenuItem = async (userId, menuId, itemId, payload) => {
  await verifyMenuOwnership(userId, menuId);
  const item = await MenuItem.findOneAndUpdate({ _id: itemId, menu: menuId }, payload, { new: true, runValidators: true });
  if (!item) throw new AppError('Menu item not found', 404);
  await deleteByPattern(menuItemsCachePattern(menuId));
  return item;
};

export const deleteMenuItem = async (userId, menuId, itemId) => {
  await verifyMenuOwnership(userId, menuId);
  const result = await MenuItem.deleteOne({ _id: itemId, menu: menuId });
  if (result.deletedCount === 0) throw new AppError('Menu item not found', 404);
  await deleteByPattern(menuItemsCachePattern(menuId));
  return;
};

export const listMenuItems = async (userId, menuId, { page = 1, limit = 10 } = {}) => {
  await verifyMenuOwnership(userId, menuId);
  const skip = (page - 1) * limit;
  const query = { menu: menuId };
  const items = await MenuItem.find(query).skip(skip).limit(limit).sort({ createdAt: -1 });
  const total = await MenuItem.countDocuments(query);
  return { items, total, page, limit };
};

/** Public endpoint: list items of an ACTIVE menu */
export const publicListMenuItems = async (menuId, { page = 1, limit = 10 } = {}) => {
  const cacheKey = menuItemsCacheKey(menuId, page, limit);
  const cachedItems = await getCache(cacheKey);
  if (cachedItems) return cachedItems;

  const skip = (page - 1) * limit;
  const menu = await Menu.findById(menuId);
  if (!menu) throw new AppError('Menu not found', 404);
  if (menu.status !== 'ACTIVE') throw new AppError('Menu is not active', 404);
  const query = { menu: menuId };
  const items = await MenuItem.find(query).skip(skip).limit(limit).sort({ createdAt: -1 });
  const total = await MenuItem.countDocuments(query);
  const result = { items, total, page, limit };
  await setCache(cacheKey, result, CACHE_TTL.MENU_ITEMS);
  return result;
};
