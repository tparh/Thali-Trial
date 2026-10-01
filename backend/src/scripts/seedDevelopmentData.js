import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { User } from '../modules/users/userModel.js';
import { Restaurant } from '../modules/restaurants/restaurantModel.js';
import { Menu } from '../modules/menus/menuModel.js';
import { MenuItem } from '../modules/menus/menuItemModel.js';
import { DeliveryPartner } from '../modules/delivery/deliveryPartnerModel.js';

export const DEMO_USERS = [
  {
    name: 'Rahul Sharma (Customer Demo)',
    email: 'customer.demo@thalitrail.test',
    password: 'devpassword123',
    role: 'CUSTOMER',
    phone: '+91 98230 12345'
  },
  {
    name: 'Chef Rajesh Ranade (Owner Demo)',
    email: 'owner.demo@thalitrail.test',
    password: 'devpassword123',
    role: 'RESTAURANT_OWNER',
    phone: '+91 98230 67890'
  },
  {
    name: 'Amit Verma (Driver Demo)',
    email: 'driver.demo@thalitrail.test',
    password: 'devpassword123',
    role: 'DELIVERY_PARTNER',
    phone: '+91 98230 54321'
  },
  {
    name: 'Admin System (Admin Demo)',
    email: 'admin.demo@thalitrail.test',
    password: 'devpassword123',
    role: 'ADMIN',
    phone: '+91 98230 99999'
  }
];

export const RESTAURANTS_DATA = [
  // NAGPUR - DHARAMPETH
  {
    name: 'Dharampeth Thali Junction',
    city: 'Nagpur',
    street: 'West High Court Road, Dharampeth',
    coordinates: [79.0669, 21.1408],
    cuisines: ['Maharashtrian', 'North Indian', 'Gujarati'],
    radius: 15,
    description: 'Authentic Maharashtrian Pithla Bhakri and rich Varhadi thalis cooked fresh daily.',
    items: [
      { name: 'Varhadi Chicken Thali', priceInPaise: 34900, category: 'Thali', description: 'Spicy Vidarbha style chicken curry, bhakri, rassa, indrayani rice and sol kadi.' },
      { name: 'Nagpuri Saoji Mutton Thali', priceInPaise: 42900, category: 'Thali', description: 'Legendary fiery Saoji mutton curry served with jowar bhakri and steamed rice.' },
      { name: 'Pithla Bhakri Combo', priceInPaise: 18900, category: 'Main Course', description: 'Garlic tempered gram flour curry with hot jowar bhakri and fried green chilies.' },
      { name: 'Kanda Poha', priceInPaise: 6900, category: 'Breakfast', description: 'Steamed flattened rice tossed with onions, mustard seeds, and crunchy sev.' },
      { name: 'Gulab Jamun (2 pcs)', priceInPaise: 7900, category: 'Desserts', description: 'Soft fried milk solid dumplings in cardamom syrup.' }
    ]
  },
  {
    name: 'Saoji Spice House',
    city: 'Nagpur',
    street: 'Coffee House Square, Dharampeth',
    coordinates: [79.0680, 21.1420],
    cuisines: ['Saoji', 'Maharashtrian', 'Non-Veg Specialties'],
    radius: 15,
    description: 'Traditional slow-cooked Saoji curries with rich hand-ground whole spices.',
    items: [
      { name: 'Special Saoji Chicken Curry', priceInPaise: 32900, category: 'Main Course', description: 'Fiery red gravy chicken simmered in thirty handmade Saoji spices.' },
      { name: 'Saoji Paneer Masala', priceInPaise: 26900, category: 'Main Course', description: 'Cottage cheese cubes tossed in spicy Saoji onion-coconut masala.' },
      { name: 'Mutton Sukka', priceInPaise: 39900, category: 'Starters', description: 'Dry pan-roasted spiced mutton morsels with fresh cilantro.' },
      { name: 'Wheat Roti (3 pcs)', priceInPaise: 4500, category: 'Breads', description: 'Tawa toasted whole wheat rotis.' },
      { name: 'Taak (Spiced Buttermilk)', priceInPaise: 4900, category: 'Beverages', description: 'Cooling churned buttermilk with roasted cumin and mint.' }
    ]
  },
  {
    name: 'Dosa & Filter Coffee Express',
    city: 'Nagpur',
    street: 'Gokulpeth Market, Dharampeth',
    coordinates: [79.0645, 21.1390],
    cuisines: ['South Indian', 'Breakfast'],
    radius: 12,
    description: 'Golden paper dosas, fluffy steamed idlis and fresh filter kaapi.',
    items: [
      { name: 'Nagpur Spl Butter Masala Dosa', priceInPaise: 15900, category: 'Dosa', description: 'Crispy rice crepe filled with spiced potato mash and topped with Amul butter.' },
      { name: 'Ghee Podi Idli (4 pcs)', priceInPaise: 12900, category: 'Breakfast', description: 'Button idlis tossed in pure cow ghee and gun powder spice mix.' },
      { name: 'Medu Vada Sambar (2 pcs)', priceInPaise: 9900, category: 'Breakfast', description: 'Crispy lentil donuts served with piping hot dal sambar and coconut chutney.' },
      { name: 'South Indian Filter Coffee', priceInPaise: 5900, category: 'Beverages', description: 'Authentic frothy chicory filter coffee in brass tumbler.' }
    ]
  },
  {
    name: 'Royal Biryani Darbar',
    city: 'Nagpur',
    street: 'Shankar Nagar Square, Dharampeth',
    coordinates: [79.0655, 21.1360],
    cuisines: ['Biryani', 'Mughlai', 'Kebabs'],
    radius: 15,
    description: 'Handi dum biryanis layered with long-grain basmati and secret aromatic spices.',
    items: [
      { name: 'Hyderabadi Chicken Dum Biryani', priceInPaise: 33900, category: 'Biryani', description: 'Authentic sealed handi dum biryani served with mirchi ka salan and raita.' },
      { name: 'Veg Dum Biryani', priceInPaise: 24900, category: 'Biryani', description: 'Aromatic basmati rice layered with paneer, vegetables and saffron.' },
      { name: 'Tandoori Chicken (Half)', priceInPaise: 29900, category: 'Kebabs', description: 'Char-grilled bone-in chicken marinated in hung yogurt and kashmiri chili.' },
      { name: 'Phirni', priceInPaise: 8900, category: 'Desserts', description: 'Slow-cooked ground rice pudding garnished with pistachio and saffron.' }
    ]
  },

  // NAGPUR - SADAR
  {
    name: 'Sadar Grill & Tandoor',
    city: 'Nagpur',
    street: 'Mount Road, Sadar',
    coordinates: [79.0818, 21.1611],
    cuisines: ['North Indian', 'Punjabi', 'Mughlai'],
    radius: 15,
    description: 'Sadar’s favourite destination for sizzling kebabs and rich buttery curries.',
    items: [
      { name: 'Butter Chicken Special', priceInPaise: 35900, category: 'Main Course', description: 'Classic velvety tomato and cashew gravy with smoky tandoori chicken.' },
      { name: 'Paneer Butter Masala', priceInPaise: 27900, category: 'Main Course', description: 'Soft paneer cubes in rich sweet-spicy butter gravy.' },
      { name: 'Dal Makhani', priceInPaise: 22900, category: 'Main Course', description: 'Slow cooked black lentils simmered overnight with cream and butter.' },
      { name: 'Butter Garlic Naan', priceInPaise: 7500, category: 'Breads', description: 'Fluffy tandoor baked bread topped with garlic and butter.' }
    ]
  },
  {
    name: 'Haldiram Planet Sadar',
    city: 'Nagpur',
    street: 'Residency Road, Sadar',
    coordinates: [79.0830, 21.1625],
    cuisines: ['Street Food', 'Chaats', 'North Indian', 'Sweets'],
    radius: 15,
    description: 'Iconic Nagpur street food, tangy chaats, chole bhature and legendary sweets.',
    items: [
      { name: 'Chole Bhature', priceInPaise: 17900, category: 'Main Course', description: 'Spiced chickpeas curry served with 2 giant puffed bhaturas.' },
      { name: 'Raj Kachori', priceInPaise: 13900, category: 'Chaat', description: 'Crispy shell stuffed with sprouts, yogurt, sweet and tangy chutneys.' },
      { name: 'Pav Bhaji Extra Butter', priceInPaise: 16900, category: 'Street Food', description: 'Mashed spicy vegetable gravy served with buttery toasted pav.' },
      { name: 'Rasgulla (2 pcs)', priceInPaise: 6900, category: 'Sweets', description: 'Spongy cottage cheese balls in sugar syrup.' }
    ]
  },
  {
    name: 'Kababish Mughlai Kitchen',
    city: 'Nagpur',
    street: 'Mangalwari Complex, Sadar',
    coordinates: [79.0800, 21.1590],
    cuisines: ['Mughlai', 'Kebabs', 'North Indian'],
    radius: 12,
    description: 'Rich Awadhi and Mughlai delicacies cooked using traditional dum methods.',
    items: [
      { name: 'Mutton Galouti Kebab', priceInPaise: 38900, category: 'Starters', description: 'Melt in mouth spiced minced mutton patties served with paratha.' },
      { name: 'Chicken Korma', priceInPaise: 32900, category: 'Main Course', description: 'Creamy almond cashew gravy with succulent chicken cuts.' },
      { name: 'Rumali Roti', priceInPaise: 3500, category: 'Breads', description: 'Hand-tossed paper thin soft bread.' }
    ]
  },

  // NAGPUR - ITWARI
  {
    name: 'Itwari Misal & Street Flavours',
    city: 'Nagpur',
    street: 'Sarafa Bazar, Itwari',
    coordinates: [79.1120, 21.1565],
    cuisines: ['Maharashtrian', 'Street Food'],
    radius: 15,
    description: 'Historic Itwari market street eats, spicy misal pav, samosas and jalebi.',
    items: [
      { name: 'Nagpuri Tarri Poha', priceInPaise: 5900, category: 'Breakfast', description: 'Famous Nagpur poha served with spicy black chickpea tarri gravy.' },
      { name: 'Puneri Misal Pav', priceInPaise: 13900, category: 'Breakfast', description: 'Spicy sprouts gravy with crunchy farsan, onions and lemon.' },
      { name: 'Samosa Chat (2 pcs)', priceInPaise: 8900, category: 'Snacks', description: 'Crushed potato samosas drizzled with yogurt and tamarind chutney.' },
      { name: 'Kesar Jalebi (100g)', priceInPaise: 6900, category: 'Sweets', description: 'Hot crispy saffron soaked jalebis.' }
    ]
  },
  {
    name: 'Bhandara Road Rasoi',
    city: 'Nagpur',
    street: 'Main Road, Itwari',
    coordinates: [79.1150, 21.1580],
    cuisines: ['North Indian', 'Thali'],
    radius: 15,
    description: 'Hearty homestyle pure vegetarian lunch and dinner thalis.',
    items: [
      { name: 'Special Veg Deluxe Thali', priceInPaise: 22900, category: 'Thali', description: 'Paneer butter masala, dal fry, mix veg, 4 butter rotis, rice and sweet.' },
      { name: 'Kaju Curry', priceInPaise: 27900, category: 'Main Course', description: 'Whole roasted cashews in creamy onion tomato gravy.' },
      { name: 'Jeera Rice', priceInPaise: 11900, category: 'Rice', description: 'Basmati rice tempered with cumin seeds and ghee.' }
    ]
  },

  // NAGPUR - IT PARK & BAJAJ NAGAR
  {
    name: 'IT Park Food Court & Bowl Co.',
    city: 'Nagpur',
    street: 'Gayatri Nagar, IT Park Road',
    coordinates: [79.0526, 21.1215],
    cuisines: ['North Indian', 'Biryani', 'Bowls'],
    radius: 15,
    description: 'Quick lunch bowls, meal boxes and fresh executive thalis for IT professionals.',
    items: [
      { name: 'Butter Chicken Rice Bowl', priceInPaise: 24900, category: 'Bowls', description: 'Boneless butter chicken served over fragrant jeera rice.' },
      { name: 'Paneer Tikka Rice Bowl', priceInPaise: 21900, category: 'Bowls', description: 'Char-grilled paneer tikka over aromatic spiced rice.' },
      { name: 'Rajma Chawal Combo', priceInPaise: 16900, category: 'Bowls', description: 'Punjabi red kidney bean curry served with steamed basmati rice.' },
      { name: 'Cold Coffee with Ice Cream', priceInPaise: 9900, category: 'Beverages', description: 'Blended thick cold coffee topped with vanilla scoop.' }
    ]
  },
  {
    name: 'Bajaj Nagar Tiffin Box',
    city: 'Nagpur',
    street: 'Abhyankar Nagar Sq, Bajaj Nagar',
    coordinates: [79.0628, 21.1275],
    cuisines: ['Maharashtrian', 'Home Style'],
    radius: 12,
    description: 'Pure wholesome Maharashtrian tiffin meals cooked with low oil and fresh ingredients.',
    items: [
      { name: 'Daily Executive Veg Thali', priceInPaise: 19900, category: 'Thali', description: '2 seasonal sabzis, varan, bhat, 4 phulkas, salad and papad.' },
      { name: 'Zunka Bhakri', priceInPaise: 16900, category: 'Main Course', description: 'Dry spiced besan zunka with jowar bhakri and garlic chutney.' },
      { name: 'Ukadiche Modak (2 pcs)', priceInPaise: 11900, category: 'Desserts', description: 'Steamed rice flour dumplings stuffed with jaggery and coconut.' }
    ]
  },

  // NAGPUR - NANDANVAN
  {
    name: 'Nandanvan Punjabi Tadka',
    city: 'Nagpur',
    street: 'KDK College Road, Nandanvan',
    coordinates: [79.1245, 21.1340],
    cuisines: ['Punjabi', 'North Indian'],
    radius: 15,
    description: 'Dhaba style Punjabi curries, stuffed parathas and heavy thalis.',
    items: [
      { name: 'Aloo Paratha with White Butter (2 pcs)', priceInPaise: 14900, category: 'Breakfast', description: 'Whole wheat parathas stuffed with spiced potatoes and white butter.' },
      { name: 'Kadhai Paneer', priceInPaise: 26900, category: 'Main Course', description: 'Cottage cheese cooked with bell peppers and freshly ground kadhai masala.' },
      { name: 'Dal Tadka', priceInPaise: 17900, category: 'Main Course', description: 'Yellow lentils tempered with ghee, garlic and dry red chilies.' }
    ]
  }
];

export async function seedAllData() {
  console.log('[SEED] Ensuring real demo users & Nagpur restaurants in database...');

  // 1. Seed Demo Users
  const seededUsers = {};
  for (const uData of DEMO_USERS) {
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

  for (const [index, entry] of RESTAURANTS_DATA.entries()) {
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

  console.log(`[SEED] Idempotent seed complete: ${RESTAURANTS_DATA.length} Nagpur restaurants & 4 demo accounts verified.`);
}

export async function autoSeedIfMissing() {
  try {
    const customerCount = await User.countDocuments({ email: 'customer.demo@thalitrail.test' });
    // Check specifically for Nagpur demo restaurants, not any restaurant
    const nagpurCount = await Restaurant.countDocuments({ 'address.city': 'Nagpur' });
    if (customerCount === 0 || nagpurCount < 12) {
      console.log('[SEED] Demo accounts or Nagpur restaurants missing in MongoDB. Auto-running seed...');
      await seedAllData();
    }
  } catch (err) {
    console.error('[SEED ERROR] Auto-seed failed:', err.message);
  }
}

if (process.argv[1].endsWith('seedDevelopmentData.js')) {
  connectDB()
    .then(() => seedAllData())
    .then(() => mongoose.disconnect())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[SEED ERROR]', err);
      process.exit(1);
    });
}
