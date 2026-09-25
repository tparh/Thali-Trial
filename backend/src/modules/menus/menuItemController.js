// backend/src/modules/menus/menuItemController.js
import {
  createMenuItem,
  getMenuItem,
  updateMenuItem,
  deleteMenuItem,
  listMenuItems,
  publicListMenuItems,
} from './menuItemService.js';
const asyncHandler = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export const createMenuItemHandler = asyncHandler(async (req, res, next) => {
  const userId = req.user.id;
  const { menuId } = req.params;
  const payload = req.body;
  const item = await createMenuItem(userId, menuId, payload);
  res.status(201).json({ success: true, data: item });
});

export const getMenuItemHandler = asyncHandler(async (req, res, next) => {
  const userId = req.user.id;
  const { menuId, itemId } = req.params;
  const item = await getMenuItem(userId, menuId, itemId);
  res.json({ success: true, data: item });
});

export const updateMenuItemHandler = asyncHandler(async (req, res, next) => {
  const userId = req.user.id;
  const { menuId, itemId } = req.params;
  const item = await updateMenuItem(userId, menuId, itemId, req.body);
  res.json({ success: true, data: item });
});

export const deleteMenuItemHandler = asyncHandler(async (req, res, next) => {
  const userId = req.user.id;
  const { menuId, itemId } = req.params;
  await deleteMenuItem(userId, menuId, itemId);
  res.status(204).send();
});

export const listMenuItemsHandler = asyncHandler(async (req, res, next) => {
  const userId = req.user.id;
  const { menuId } = req.params;
  const { page, limit } = req.query;
  const result = await listMenuItems(userId, menuId, { page: Number(page), limit: Number(limit) });
  res.json({ success: true, data: result });
});

export const publicListMenuItemsHandler = asyncHandler(async (req, res, next) => {
  const { menuId } = req.params;
  const { page, limit } = req.query;
  const result = await publicListMenuItems(menuId, { page: Number(page), limit: Number(limit) });
  res.json({ success: true, data: result });
});
