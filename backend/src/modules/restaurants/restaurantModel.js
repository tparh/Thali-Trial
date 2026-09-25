import mongoose from 'mongoose';

const restaurantSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Restaurant name is required'],
      trim: true
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Restaurant must have an owner'],
      index: true
    },
    description: {
      type: String,
      trim: true
    },
    cuisines: {
      type: [String],
      default: []
    },
    address: {
      street: { type: String, required: true, trim: true },
      city: { type: String, required: true, trim: true },
      state: { type: String, trim: true },
      zipCode: { type: String, trim: true }
    },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point'
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        required: [true, 'Geographic coordinates [longitude, latitude] are required']
      }
    },
    deliveryRadiusKm: {
      type: Number,
      default: 5.0,
      min: [0.5, 'Delivery radius must be at least 0.5 km'],
      max: [50.0, 'Delivery radius cannot exceed 50 km']
    },
    // Operating hours array
    operatingHours: {
      type: [{
        day: { type: String, required: true },
        open: { type: String, required: true },
        close: { type: String, required: true }
      }],
      default: []
    },
    isAcceptingOrders: {
      type: Boolean,
      default: true
    },
    // Status field indicating restaurant operational state
    status: {
      type: String,
      enum: ['OPEN', 'CLOSED', 'PAUSED'],
      default: 'OPEN'
    },
    rating: {
      type: Number,
      default: 4.5,
      min: 0,
      max: 5
    },
    numRatings: {
      type: Number,
      default: 0
    }
  },
  {
    timestamps: true
  }
);

// 2dsphere index for MongoDB geospatial queries
restaurantSchema.index({ location: '2dsphere' });
// Text index for search (name, description, cuisines)
restaurantSchema.index({ name: 'text', description: 'text', cuisines: 'text' });

export const Restaurant = mongoose.model('Restaurant', restaurantSchema);
