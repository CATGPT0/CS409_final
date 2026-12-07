import mongoose from 'mongoose';

// Single document { _id: 'global' } (SPEC §3.6).
const settingsSchema = new mongoose.Schema(
  {
    _id: { type: String, default: 'global' },
    demoClockOffsetMs: { type: Number, default: 0 },
  },
  { timestamps: true },
);

/** Returns the global settings document, creating it on first use. */
settingsSchema.statics.getGlobal = function getGlobal() {
  return this.findOneAndUpdate(
    { _id: 'global' },
    { $setOnInsert: { demoClockOffsetMs: 0 } },
    { upsert: true, returnDocument: 'after' },
  );
};

export const Settings = mongoose.models.Settings || mongoose.model('Settings', settingsSchema);
