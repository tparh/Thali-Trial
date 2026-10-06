// backend/src/modules/menus/menuController.js
import { createMenu, getMenuById, updateMenu, deleteMenu, listMenus, listMenusByRestaurant, publicListMenus } from './menuService.js';
const asyncHandler = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export const createMenuHandler = asyncHandler(async (req, res, next) => {
  const userId = req.user.id; // set by auth middleware
  const payload = { ...req.body, restaurantId: req.body.restaurantId };
  const menu = await createMenu(userId, payload);
  res.status(201).json({ success: true, data: menu });
});

export const getMenuHandler = asyncHandler(async (req, res, next) => {
  const userId = req.user.id;
  const menu = await getMenuById(userId, req.params.menuId);
  res.json({ success: true, data: menu });
});

export const updateMenuHandler = asyncHandler(async (req, res, next) => {
  const userId = req.user.id;
  const menu = await updateMenu(userId, req.params.menuId, req.body);
  res.json({ success: true, data: menu });
});

export const deleteMenuHandler = asyncHandler(async (req, res, next) => {
  const userId = req.user.id;
  await deleteMenu(userId, req.params.menuId);
  res.status(204).send();
});

export const listMenusHandler = asyncHandler(async (req, res, next) => {
  const userId = req.user.id;
  const { page, limit } = req.query;
  const result = await listMenus(userId, { page: Number(page), limit: Number(limit) });
  res.json({ success: true, data: result });
});

export const listMenusByRestaurantHandler = asyncHandler(async (req, res, next) => {
  const userId = req.user.id;
  const { restaurantId } = req.params;
  const { page, limit } = req.query;
  const result = await listMenusByRestaurant(userId, restaurantId, { page: Number(page), limit: Number(limit) });
  res.json({ success: true, data: result });
});

export const publicListMenusHandler = asyncHandler(async (req, res, next) => {
  const { restaurantId } = req.params;
  const { page, limit } = req.query;
  const result = await publicListMenus(restaurantId, { page: Number(page), limit: Number(limit) });
  res.json({ success: true, data: result });
});
