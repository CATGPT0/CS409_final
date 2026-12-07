import mongoose from 'mongoose';

const roomSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true }, // 'Room 201'
    building: { type: String, required: true, default: 'Grainger Engineering Library' },
    floor: { type: Number, required: true },
    capacity: { type: Number, required: true, min: 1 },
    features: { type: [String], default: [] }, // 'Whiteboard', 'Display', 'Power outlets'
    checkinCode: { type: String, required: true, uppercase: true, match: /^[A-Z0-9]{6}$/ },
    openHour: { type: Number, default: 8, min: 0, max: 23 },
    closeHour: { type: Number, default: 22, min: 1, max: 24 }, // bookable hours: openHour..closeHour-1
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

roomSchema.index({ building: 1, name: 1 }, { unique: true });
roomSchema.index({ checkinCode: 1 }, { unique: true });
roomSchema.index({ active: 1, floor: 1, capacity: 1 });

/** Public room fields (no check-in code: that is staff-only). */
roomSchema.methods.toDTO = function toDTO() {
  return {
    id: this._id.toString(),
    name: this.name,
    building: this.building,
    floor: this.floor,
    capacity: this.capacity,
    features: this.features,
    openHour: this.openHour,
    closeHour: this.closeHour,
  };
};

export const Room = mongoose.models.Room || mongoose.model('Room', roomSchema);
