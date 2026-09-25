// backend/src/modules/menus/menuModel.js
import mongoose from 'mongoose';
const { Schema, model } = mongoose;

const menuSchema = new Schema(
  {
    restaurant: { type: Schema.Types.ObjectId, ref: 'Restaurant', required: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' }
  },
  { timestamps: true }
);

export const Menu = model('Menu', menuSchema);
// Text index for search (name, description)
menuSchema.index({ name: 'text', description: 'text' });
