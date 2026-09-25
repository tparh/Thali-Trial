// backend/src/modules/search/menuItemSearchService.js
import { Types } from 'mongoose';
import { MenuItem } from '../menus/menuItemModel.js';
import { Menu } from '../menus/menuModel.js';

/**
 * Search menu items with optional text query and filters. Returns paginated result.
 */
export const searchMenuItems = async ({
  q,
  name,
  menuId,
  restaurantId,
  page = 1,
  limit = 20,
  sort = 'name'
} = {}) => {
  // If a specific menuId is supplied, verify the menu is ACTIVE before proceeding.
  if (menuId) {
    const menu = await Menu.findById(menuId);
    if (!menu || menu.status !== 'ACTIVE') {
      return { menuItems: [], total: 0, page, limit, hasNextPage: false };
    }
  }

  const filter = {};
  if (menuId) filter.menu = new Types.ObjectId(menuId);
  if (name) filter.name = { $regex: `^${name}`, $options: 'i' };

  if (restaurantId) {
    // Find ACTIVE menus belonging to the restaurant and limit items to those menus.
    const activeMenus = await Menu.find({ restaurant: new Types.ObjectId(restaurantId), status: 'ACTIVE' }).select('_id');
    const menuIds = activeMenus.map(m => m._id);
    filter.menu = { $in: menuIds };
  }

  if (q) filter.$text = { $search: q };

  const skip = (page - 1) * limit;
  const query = MenuItem.find(filter).skip(skip).limit(limit);
  if (q) query.sort({ score: { $meta: 'textScore' } });
  else query.sort({ [sort]: 1 });

  const [menuItems, total] = await Promise.all([
    query.exec(),
    MenuItem.countDocuments(filter)
  ]);

  return { menuItems, total, page, limit, hasNextPage: skip + menuItems.length < total };
};
