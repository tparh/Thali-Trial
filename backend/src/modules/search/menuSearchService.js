// backend/src/modules/search/menuSearchService.js
import { Types } from 'mongoose';
import { Menu } from '../menus/menuModel.js';

/**
 * Search menus with optional text query and filters. Returns paginated result.
 * For queries < 3 chars, falls back to regex-based partial matching
 * since MongoDB $text search doesn't support fuzzy/partial matching.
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

  let useTextSearch = false;
  if (q && q.length >= 3) {
    filter.$text = { $search: q };
    useTextSearch = true;
  }

  // Determine sort options
  const sortOption = {};
  if (useTextSearch) {
    // Text relevance sorting
    sortOption.score = { $meta: 'textScore' };
    if (sort === 'name') sortOption.name = 1;
  } else {
    sortOption[sort] = 1;
  }

  // For short queries (< 3 chars), add regex fallback on name/description
  // This provides partial matching (e.g., "th" matches "Thali House")
  if (q && q.length < 3) {
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { name: { $regex: escaped, $options: 'i' } },
      { description: { $regex: escaped, $options: 'i' } }
    ];
  }

  const skip = (page - 1) * limit;
  const query = Menu.find(filter).skip(skip).limit(limit);
  if (useTextSearch) query.sort({ score: { $meta: 'textScore' } });
  else query.sort(sortOption);

  const [menus, total] = await Promise.all([
    query.exec(),
    Menu.countDocuments(filter)
  ]);

  return { menus, total, page, limit, hasNextPage: skip + menus.length < total };
};
