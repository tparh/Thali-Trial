// backend/src/modules/menus/menuItemModel.js
import mongoose from 'mongoose';
const { Schema, model } = mongoose;

const menuItemSchema = new Schema(
  {
    menu: { type: Schema.Types.ObjectId, ref: 'Menu', required: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    priceInPaise: { type: Number, required: true, min: 0 },
    imageUrl: { type: String, trim: true },
    isAvailable: { type: Boolean, default: true }
  },
  { timestamps: true }
);

export const MenuItem = model('MenuItem', menuItemSchema);
// Text index for search (name, description)
menuItemSchema.index({ name: 'text', description: 'text' });
