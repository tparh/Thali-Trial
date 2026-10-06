// Flush all menu and restaurant cache keys so stale empty caches are cleared
import { connectDB } from '../config/db.js';
import redisClient, { isRedisReady } from '../config/redisConfig.js';
import { deleteByPattern } from '../shared/services/cacheService.js';
import mongoose from 'mongoose';

await connectDB();

// Give Redis a moment to connect
await new Promise(r => setTimeout(r, 1000));

if (!isRedisReady()) {
  console.log('Redis not connected — nothing to flush');
  process.exit(0);
}

const patterns = [
  'foodapp:*:restaurant:*:menus:*',
  'foodapp:*:menu:*:items:*',
];

let total = 0;
for (const pattern of patterns) {
  const deleted = await deleteByPattern(pattern);
  console.log(`Deleted ${deleted} keys matching: ${pattern}`);
  total += deleted;
}

console.log(`\nFlushed ${total} stale cache entries.`);
await mongoose.disconnect();
process.exit(0);
