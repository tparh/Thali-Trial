// frontend/src/utils/fallbackMenuData.js

export const GENERIC_FALLBACK_MENU_ITEMS = [
  {
    _id: 'fb_item_1',
    name: 'Special Vidarbha Varhadi Thali',
    description: 'Authentic Vidarbha style spicy chicken/mutton curry, 2 hot jowar bhakri, tarri rassa, indrayani rice and chilled sol kadi.',
    priceInPaise: 34900,
    category: 'Thali',
    isAvailable: true,
    imageUrl: 'https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?auto=format&fit=crop&w=600&q=80'
  },
  {
    _id: 'fb_item_2',
    name: 'Nagpuri Saoji Mutton Thali',
    description: 'Legendary fiery Saoji mutton curry slow-cooked in 32 whole ground spices, served with bhakri & rice.',
    priceInPaise: 42900,
    category: 'Thali',
    isAvailable: true,
    imageUrl: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=600&q=80'
  },
  {
    _id: 'fb_item_3',
    name: 'Pithla Bhakri Special Combo',
    description: 'Garlic tempered gram flour curry with 2 hot jowar bhakri, fried green chilies, and fresh white butter.',
    priceInPaise: 18900,
    category: 'Main Course',
    isAvailable: true,
    imageUrl: 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=600&q=80'
  },
  {
    _id: 'fb_item_4',
    name: 'Hyderabadi Chicken Dum Biryani',
    description: 'Long-grain fragrant basmati rice layered with juicy marinated chicken and saffron dum cooked in handi. Served with Mirchi Ka Salan.',
    priceInPaise: 32900,
    category: 'Biryani',
    isAvailable: true,
    imageUrl: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=600&q=80'
  },
  {
    _id: 'fb_item_5',
    name: 'Nagpur Spl Butter Masala Dosa',
    description: 'Crispy golden rice crepe filled with spiced mashed potato, topped with Amul butter, served with coconut chutney & sambar.',
    priceInPaise: 15900,
    category: 'Breakfast',
    isAvailable: true,
    imageUrl: 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=600&q=80'
  },
  {
    _id: 'fb_item_6',
    name: 'Paneer Butter Masala',
    description: 'Soft cottage cheese cubes simmered in rich creamy tomato and cashew butter gravy.',
    priceInPaise: 26900,
    category: 'Main Course',
    isAvailable: true,
    imageUrl: 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=600&q=80'
  },
  {
    _id: 'fb_item_7',
    name: 'Tarri Poha Special',
    description: 'Famous Nagpur flattened rice cooked with onions and mustard, served with piping hot spicy black chickpea tarri.',
    priceInPaise: 6900,
    category: 'Breakfast',
    isAvailable: true,
    imageUrl: 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=600&q=80'
  },
  {
    _id: 'fb_item_8',
    name: 'Chilled Spiced Taak (Buttermilk)',
    description: 'Refreshing churned yogurt drink with roasted cumin, fresh cilantro, mint and rock salt.',
    priceInPaise: 4900,
    category: 'Beverages',
    isAvailable: true,
    imageUrl: 'https://images.unsplash.com/photo-1517256064527-09c73fc73e38?auto=format&fit=crop&w=600&q=80'
  },
  {
    _id: 'fb_item_9',
    name: 'Gulab Jamun (2 Pcs)',
    description: 'Warm, soft milk solid dumplings soaked in aromatic cardamom and rose sugar syrup.',
    priceInPaise: 7900,
    category: 'Desserts',
    isAvailable: true,
    imageUrl: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&q=80'
  }
];

export const getFallbackMenuItemsForRestaurant = (restaurant) => {
  const cuisines = (restaurant?.cuisines || []).join(' ').toLowerCase();
  const name = (restaurant?.name || '').toLowerCase();

  // Custom tailored menus based on restaurant cuisine style
  if (cuisines.includes('south indian') || name.includes('dosa')) {
    return [
      {
        _id: 'fb_s_1',
        name: 'Nagpur Spl Butter Masala Dosa',
        description: 'Crispy rice crepe filled with potato masala and generous Amul butter.',
        priceInPaise: 15900,
        category: 'Dosa',
        isAvailable: true,
        imageUrl: 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=600&q=80'
      },
      {
        _id: 'fb_s_2',
        name: 'Ghee Podi Button Idlis (4 Pcs)',
        description: 'Fluffy steamed rice cakes tossed in pure desi ghee and spicy gun powder.',
        priceInPaise: 12900,
        category: 'Breakfast',
        isAvailable: true,
        imageUrl: 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=600&q=80'
      },
      {
        _id: 'fb_s_3',
        name: 'Medu Vada Sambar (2 Pcs)',
        description: 'Crispy fried lentil donuts served with hot dal sambar and fresh coconut chutney.',
        priceInPaise: 9900,
        category: 'Breakfast',
        isAvailable: true,
        imageUrl: 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=600&q=80'
      },
      {
        _id: 'fb_s_4',
        name: 'South Indian Filter Coffee',
        description: 'Authentic frothy chicory filter kaapi served in a traditional brass tumbler.',
        priceInPaise: 5900,
        category: 'Beverages',
        isAvailable: true,
        imageUrl: 'https://images.unsplash.com/photo-1517256064527-09c73fc73e38?auto=format&fit=crop&w=600&q=80'
      }
    ];
  }

  if (cuisines.includes('biryani') || name.includes('biryani')) {
    return [
      {
        _id: 'fb_b_1',
        name: 'Royal Hyderabadi Chicken Dum Biryani',
        description: 'Slow dum-cooked aromatic basmati rice layered with tender spicy chicken pieces.',
        priceInPaise: 33900,
        category: 'Biryani',
        isAvailable: true,
        imageUrl: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=600&q=80'
      },
      {
        _id: 'fb_b_2',
        name: 'Special Veg Dum Biryani',
        description: 'Aromatic basmati rice cooked with fresh vegetables, cottage cheese, and saffron.',
        priceInPaise: 24900,
        category: 'Biryani',
        isAvailable: true,
        imageUrl: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=600&q=80'
      },
      {
        _id: 'fb_b_3',
        name: 'Char-Grilled Tandoori Chicken (Half)',
        description: 'Juicy bone-in chicken marinated in hung curd and Kashmiri spices.',
        priceInPaise: 29900,
        category: 'Starters',
        isAvailable: true,
        imageUrl: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=600&q=80'
      },
      {
        _id: 'fb_b_4',
        name: 'Shahi Phirni',
        description: 'Traditional slow-cooked rice pudding enriched with saffron, almonds and pistachios.',
        priceInPaise: 8900,
        category: 'Desserts',
        isAvailable: true,
        imageUrl: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&q=80'
      }
    ];
  }

  return GENERIC_FALLBACK_MENU_ITEMS;
};
