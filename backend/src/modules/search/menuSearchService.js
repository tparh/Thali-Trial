// backend/src/modules/search/menuSearchService.js
import { Types } from 'mongoose';
import { Menu } from '../menus/menuModel.js';

/**
 * Search menus with optional text query and filters. Returns paginated result.
 */
export const searchMenus = async ({
  q,
  name,
  restaurantId,
  status,
  page = 1,
  limit = 20,
  sort = 'name'
} = {}) => {
  // Build filter criteria
  const filter = {};
  if (restaurantId) filter.restaurant = new Types.ObjectId(restaurantId);
  // Default to ACTIVE for public search if not explicitly provided
  filter.status = status || 'ACTIVE';
  if (name) filter.name = { $regex: `^${name}`, $options: 'i' };
  if (q) filter.$text = { $search: q };

  // Determine sort options
  const sortOption = {};
  if (q) {
    // Text relevance sorting
    sortOption.score = { $meta: 'textScore' };
    if (sort === 'name') sortOption.name = 1;
  } else {
    sortOption[sort] = 1;
  }

  const skip = (page - 1) * limit;
  const query = Menu.find(filter).skip(skip).limit(limit);
  if (q) query.sort({ score: { $meta: 'textScore' } });
  else query.sort(sortOption);

  const [menus, total] = await Promise.all([
    query.exec(),
    Menu.countDocuments(filter)
  ]);

  return { menus, total, page, limit, hasNextPage: skip + menus.length < total };
};
