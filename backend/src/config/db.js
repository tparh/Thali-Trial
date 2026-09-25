import mongoose from 'mongoose';
import { env } from './env.js';

let isConnected = false;

export const connectDB = async () => {
  if (isConnected) {
    return;
  }

  const isAtlas = env.mongoUri.startsWith('mongodb+srv://');
  const targetType = isAtlas ? 'MongoDB Atlas (Cloud)' : 'Localhost/Standard MongoDB';

  try {
    console.log(`[DATABASE] Connecting to ${targetType}...`);
    const conn = await mongoose.connect(env.mongoUri, {
      serverSelectionTimeoutMS: 5000 // 5 second connection timeout
    });

    isConnected = conn.connection.readyState === 1;
    console.log(`[DATABASE] Connected successfully to ${targetType}. Active Database: '${conn.connection.name}'`);
  } catch (error) {
    console.error(`[DATABASE ERROR] Connection to ${targetType} failed: ${error.message}`);
    isConnected = false;
  }
};

export const checkDBHealth = () => {
  const readyState = mongoose.connection.readyState;
  const states = {
    0: 'DISCONNECTED',
    1: 'CONNECTED',
    2: 'CONNECTING',
    3: 'DISCONNECTING'
  };

  const isAtlas = env.mongoUri.startsWith('mongodb+srv://');

  return {
    isHealthy: readyState === 1,
    status: states[readyState] || 'UNKNOWN',
    target: isAtlas ? 'MongoDB Atlas (Cloud)' : 'Localhost/Standard MongoDB',
    host: mongoose.connection.host || null,
    name: mongoose.connection.name || null
  };
};
