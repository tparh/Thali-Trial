/**
 * Ensure every restaurant in the DB has at least one ACTIVE menu with items.
 * Matches items to the restaurant's cuisine profile.
 */
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { Restaurant } from '../modules/restaurants/restaurantModel.js';
import { Menu } from '../modules/menus/menuModel.js';
import { MenuItem } from '../modules/menus/menuItemModel.js';

// Cuisine-matched item pools
const ITEM_POOLS = {
  punjabi: [
    { name: 'Butter Chicken', priceInPaise: 35900, category: 'Main Course', description: 'Tender chicken in rich creamy tomato gravy.' },
    { name: 'Paneer Butter Masala', priceInPaise: 27900, category: 'Main Course', description: 'Soft paneer in sweet-spicy butter masala.' },
    { name: 'Dal Makhani', priceInPaise: 22900, category: 'Main Course', description: 'Slow-cooked black lentils with cream and butter.' },
    { name: 'Aloo Paratha (2 pcs)', priceInPaise: 14900, category: 'Breakfast', description: 'Stuffed potato parathas with white butter.' },
    { name: 'Butter Garlic Naan', priceInPaise: 7500, category: 'Breads', description: 'Fluffy tandoor-baked garlic naan.' },
    { name: 'Mango Lassi', priceInPaise: 8900, category: 'Beverages', description: 'Thick chilled mango yogurt drink.' },
  ],
  maharashtrian: [
    { name: 'Varhadi Chicken Thali', priceInPaise: 34900, category: 'Thali', description: 'Spicy Vidarbha chicken curry with bhakri and rassa.' },
    { name: 'Pithla Bhakri Combo', priceInPaise: 18900, category: 'Main Course', description: 'Garlic gram flour curry with jowar bhakri.' },
    { name: 'Kanda Poha', priceInPaise: 6900, category: 'Breakfast', description: 'Steamed flattened rice with onions and mustard.' },
    { name: 'Misal Pav', priceInPaise: 13900, category: 'Breakfast', description: 'Spicy sprouts curry with pav and farsan.' },
    { name: 'Saoji Chicken Curry', priceInPaise: 32900, category: 'Main Course', description: 'Fiery 32-spice Saoji chicken gravy.' },
    { name: 'Shrikhand', priceInPaise: 9900, category: 'Desserts', description: 'Thick saffron yogurt sweetened with sugar.' },
  ],
  biryani: [
    { name: 'Hyderabadi Chicken Dum Biryani', priceInPaise: 33900, category: 'Biryani', description: 'Sealed handi dum biryani with mirchi ka salan.' },
    { name: 'Veg Dum Biryani', priceInPaise: 24900, category: 'Biryani', description: 'Aromatic basmati rice with paneer and vegetables.' },
    { name: 'Tandoori Chicken (Half)', priceInPaise: 29900, category: 'Starters', description: 'Char-grilled marinated chicken.' },
    { name: 'Raita', priceInPaise: 5900, category: 'Sides', description: 'Chilled cucumber yogurt.' },
    { name: 'Phirni', priceInPaise: 8900, category: 'Desserts', description: 'Slow-cooked rice pudding with saffron.' },
  ],
  southIndian: [
    { name: 'Masala Dosa', priceInPaise: 15900, category: 'Dosa', description: 'Crispy dosa with spiced potato filling.' },
    { name: 'Ghee Podi Idli (4 pcs)', priceInPaise: 12900, category: 'Breakfast', description: 'Idlis tossed in ghee and gun powder.' },
    { name: 'Medu Vada Sambar', priceInPaise: 9900, category: 'Breakfast', description: 'Crispy lentil donuts with sambar.' },
    { name: 'Filter Coffee', priceInPaise: 5900, category: 'Beverages', description: 'Authentic frothy chicory filter kaapi.' },
    { name: 'Rava Uttapam', priceInPaise: 13900, category: 'Breakfast', description: 'Thick semolina pancake with vegetables.' },
  ],
  streetFood: [
    { name: 'Chole Bhature', priceInPaise: 17900, category: 'Main Course', description: 'Spiced chickpeas with puffed bhatura.' },
    { name: 'Pav Bhaji', priceInPaise: 16900, category: 'Street Food', description: 'Mashed vegetable gravy with buttered pav.' },
    { name: 'Raj Kachori', priceInPaise: 13900, category: 'Chaat', description: 'Crispy shell with sprouts and chutneys.' },
    { name: 'Samosa (2 pcs)', priceInPaise: 6900, category: 'Snacks', description: 'Crispy potato-stuffed pastry triangles.' },
    { name: 'Cold Coffee', priceInPaise: 8900, category: 'Beverages', description: 'Thick blended cold coffee.' },
  ],
  northIndian: [
    { name: 'Butter Chicken', priceInPaise: 34900, category: 'Main Course', description: 'Classic smoky chicken in tomato butter gravy.' },
    { name: 'Paneer Tikka', priceInPaise: 28900, category: 'Starters', description: 'Char-grilled marinated cottage cheese.' },
    { name: 'Dal Fry', priceInPaise: 19900, category: 'Main Course', description: 'Yellow lentils tempered with ghee and spices.' },
    { name: 'Jeera Rice', priceInPaise: 11900, category: 'Rice', description: 'Basmati rice tempered with cumin.' },
    { name: 'Garlic Naan', priceInPaise: 6500, category: 'Breads', description: 'Tandoor-baked garlic bread.' },
    { name: 'Gulab Jamun (2 pcs)', priceInPaise: 7900, category: 'Desserts', description: 'Soft milk dumplings in sugar syrup.' },
  ],
};

function getItemsForRestaurant(restaurant) {
  const cuisines = (restaurant.cuisines || []).map(c => c.toLowerCase()).join(' ');
  const name = (restaurant.name || '').toLowerCase();

  if (cuisines.includes('biryani')) return ITEM_POOLS.biryani;
  if (cuisines.includes('south indian') || name.includes('dosa')) return ITEM_POOLS.southIndian;
  if (cuisines.includes('saoji') || cuisines.includes('maharashtrian')) return ITEM_POOLS.maharashtrian;
  if (cuisines.includes('punjabi')) return ITEM_POOLS.punjabi;
  if (cuisines.includes('street food') || cuisines.includes('chaat')) return ITEM_POOLS.streetFood;
  return ITEM_POOLS.northIndian;
}

await connectDB();

const restaurants = await Restaurant.find({});
let totalAdded = 0;

for (const restaurant of restaurants) {
  // Find or create an ACTIVE Main Menu
  let menu = await Menu.findOne({ restaurant: restaurant._id, status: 'ACTIVE', name: 'Main Menu' });
  if (!menu) {
    // Maybe there's a menu with a different name
    menu = await Menu.findOne({ restaurant: restaurant._id, status: 'ACTIVE' });
  }
  if (!menu) {
    menu = await Menu.create({
      restaurant: restaurant._id,
      name: 'Main Menu',
      description: 'Authentic Indian dining selections',
      status: 'ACTIVE',
    });
    console.log(`  Created menu for: ${restaurant.name}`);
  }

  // Check existing item count
  const existing = await MenuItem.countDocuments({ menu: menu._id });
  if (existing > 0) {
    console.log(`✓ ${restaurant.name} — already has ${existing} items`);
    continue;
  }

  // Seed items
  const items = getItemsForRestaurant(restaurant);
  for (const item of items) {
    await MenuItem.updateOne(
      { menu: menu._id, name: item.name },
      { $set: { menu: menu._id, ...item, isAvailable: true } },
      { upsert: true }
    );
  }
  console.log(`+ ${restaurant.name} — seeded ${items.length} items`);
  totalAdded += items.length;
}

console.log(`\nDone. Added ${totalAdded} items across restaurants.`);
await mongoose.disconnect();
process.exit(0);
