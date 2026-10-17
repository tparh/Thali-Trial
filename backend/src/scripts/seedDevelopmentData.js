import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { User } from '../modules/users/userModel.js';
import { Restaurant } from '../modules/restaurants/restaurantModel.js';
import { Menu } from '../modules/menus/menuModel.js';
import { MenuItem } from '../modules/menus/menuItemModel.js';
import { DeliveryPartner } from '../modules/delivery/deliveryPartnerModel.js';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const SEED_DATA_PATH = resolve('./src/scripts/seedData.json');

/**
 * Load seed data from JSON file for environment customization
 */
const loadSeedData = () => {
  try {
    const rawData = readFileSync(SEED_DATA_PATH, 'utf8');
    return JSON.parse(rawData);
  } catch (err) {
    console.error(`[SEED ERROR] Failed to load seed data from ${SEED_DATA_PATH}: ${err.message}`);
    process.exit(1);
  }
};

export const seedAllData = async () => {
  console.log('[SEED] Ensuring real demo users & Nagpur restaurants in database...');

  const { demoUsers, restaurants } = loadSeedData();
  const seededUsers = {};

  // 1. Seed Demo Users
  for (const uData of demoUsers) {
    let user = await User.findOne({ email: uData.email });
    if (!user) {
      user = await User.create(uData);
    } else {
      user.name = uData.name;
      user.role = uData.role;
      user.phone = uData.phone;
      await user.save();
    }
    seededUsers[uData.role] = user;

    // Create delivery profile for driver demo
    if (uData.role === 'DELIVERY_PARTNER') {
      let driverProf = await DeliveryPartner.findOne({ user: user._id });
      if (!driverProf) {
        await DeliveryPartner.create({
          user: user._id,
          isOnline: true,
          status: 'IDLE',
          currentLocation: { type: 'Point', coordinates: [79.0669, 21.1408] }
        });
      } else {
        driverProf.isOnline = true;
        driverProf.currentLocation = { type: 'Point', coordinates: [79.0669, 21.1408] };
        await driverProf.save();
      }
    }
  }

  // 2. Seed Restaurants and Menus
  const ownerUser = seededUsers['RESTAURANT_OWNER'];

  for (const [index, entry] of restaurants.entries()) {
    let restaurant = await Restaurant.findOne({ name: entry.name });
    if (!restaurant) {
      restaurant = await Restaurant.create({
        name: entry.name,
        ownerId: ownerUser._id,
        description: entry.description,
        cuisines: entry.cuisines,
        address: { street: entry.street, city: entry.city, state: 'MH', zipCode: '440010' },
        location: { type: 'Point', coordinates: entry.coordinates },
        deliveryRadiusKm: entry.radius || 15,
        isAcceptingOrders: true,
        status: 'OPEN',
        rating: Math.min(4.4 + (index % 5) / 10, 4.9),
        numRatings: 180 + index * 42
      });
    } else {
      restaurant.ownerId = ownerUser._id;
      restaurant.isAcceptingOrders = true;
      restaurant.status = 'OPEN';
      restaurant.address = { street: entry.street, city: entry.city, state: 'MH', zipCode: '440010' };
      restaurant.location = { type: 'Point', coordinates: entry.coordinates };
      restaurant.deliveryRadiusKm = Math.max(restaurant.deliveryRadiusKm, entry.radius || 15);
      await restaurant.save();
    }

    let menu = await Menu.findOne({ restaurant: restaurant._id, name: 'Main Menu' });
    if (!menu) {
      menu = await Menu.create({
        restaurant: restaurant._id,
        name: 'Main Menu',
        description: 'Authentic Indian dining selections',
        status: 'ACTIVE'
      });
    }

    for (const item of entry.items) {
      await MenuItem.updateOne(
        { menu: menu._id, name: item.name },
        {
          $set: {
            menu: menu._id,
            name: item.name,
            priceInPaise: item.priceInPaise,
            description: item.description,
            category: item.category || 'Main Course',
            isAvailable: true
          }
        },
        { upsert: true }
      );
    }
  }

  console.log(`[SEED] Idempotent seed complete: ${restaurants.length} Nagpur restaurants & ${demoUsers.length} demo accounts verified.`);
};

export const autoSeedIfMissing = async () => {
  try {
    const customerCount = await User.countDocuments({ email: 'customer.demo@thalitrail.test' });
    const { restaurants } = loadSeedData();
    const nagpurCount = await Restaurant.countDocuments({ 'address.city': 'Nagpur' });
    if (customerCount === 0 || nagpurCount < restaurants.length) {
      console.log('[SEED] Demo accounts or Nagpur restaurants missing in MongoDB. Auto-running seed...');
      await seedAllData();
    }
  } catch (err) {
    console.error('[SEED ERROR] Auto-seed failed:', err.message);
  }
};

// CLI: node src/scripts/seedDevelopmentData.js [--dry-run]
if (process.argv[1].endsWith('seedDevelopmentData.js')) {
  const dryRun = process.argv.includes('--dry-run');

  if (dryRun) {
    console.log('[SEED] Dry run mode: Would seed database but not making changes.');
    try {
      const { demoUsers, restaurants } = loadSeedData();
      console.log(`[SEED DRY RUN] Would seed ${restaurants.length} restaurants and ${demoUsers.length} demo users.`);
    } catch (err) {
      console.error(`[SEED ERROR] Dry run failed: ${err.message}`);
      process.exit(1);
    }
    process.exit(0);
  }

  connectDB()
    .then(() => seedAllData())
    .then(() => mongoose.disconnect())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[SEED ERROR]', err);
      process.exit(1);
    });
}