// backend/src/modules/delivery/deliveryPartnerModel.js
import mongoose from 'mongoose';
const { Schema, model } = mongoose;

export const PARTNER_STATUSES = ['IDLE', 'ON_DELIVERY', 'OFFLINE'];
export const VEHICLE_TYPES = ['BIKE', 'SCOOTER', 'BICYCLE', 'CAR'];

const deliveryPartnerSchema = new Schema(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true
    },
    isOnline: {
      type: Boolean,
      default: false,
      index: true
    },
    status: {
      type: String,
      enum: PARTNER_STATUSES,
      default: 'OFFLINE',
      index: true
    },
    currentLocation: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point'
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        required: [true, 'Driver location coordinates [longitude, latitude] are required']
      }
    },
    vehicleType: {
      type: String,
      enum: VEHICLE_TYPES,
      default: 'BIKE'
    }
  },
  { timestamps: true }
);

// 2dsphere index for spatial driver discovery
deliveryPartnerSchema.index({ currentLocation: '2dsphere' });

export const DeliveryPartner = model('DeliveryPartner', deliveryPartnerSchema);
