// One-time cleanup: remove duplicate empty menus, keeping only the oldest 'Main Menu' per restaurant
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { Menu } from '../modules/menus/menuModel.js';
import { MenuItem } from '../modules/menus/menuItemModel.js';

await connectDB();

const allMenus = await Menu.find({}).sort({ createdAt: 1 }); // oldest first
const seen = {}; // restaurantId -> first menu kept

let removed = 0;
for (const menu of allMenus) {
  const rid = menu.restaurant.toString();
  if (!seen[rid]) {
    seen[rid] = menu._id.toString();
  } else {
    // This is a duplicate — check if it has items
    const itemCount = await MenuItem.countDocuments({ menu: menu._id });
    if (itemCount === 0) {
      await Menu.deleteOne({ _id: menu._id });
      console.log(`Removed empty duplicate menu "${menu.name}" (${menu._id}) for restaurant ${rid}`);
      removed++;
    } else {
      console.log(`Kept non-empty duplicate menu "${menu.name}" (${menu._id}) — ${itemCount} items`);
    }
  }
}

console.log(`\nDone. Removed ${removed} empty duplicate menus.`);
await mongoose.disconnect();
process.exit(0);
