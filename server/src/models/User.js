import mongoose from 'mongoose';

export const ILLINOIS_EMAIL_RE = /^[a-z0-9._-]+@illinois\.edu$/i;

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      match: [ILLINOIS_EMAIL_RE, 'Use your @illinois.edu email address.'],
    },
    netid: { type: String, required: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    // select: false keeps the hash out of every query unless asked for with .select('+passwordHash')
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['student', 'staff'], default: 'student' },
    emailVerified: { type: Boolean, default: false },
    verifyTokenHash: { type: String, default: null, select: false },
    verifyTokenExpires: { type: Date, default: null, select: false },
    noShowCount: { type: Number, default: 0 },
    bookingHoldUntil: { type: Date, default: null },
    isDemo: { type: Boolean, default: false }, // seeded account: never sent real email (SPEC §9)
  },
  { timestamps: true },
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ netid: 1 }, { unique: true });

// Derive netid from the email local part when not set explicitly.
userSchema.pre('validate', function setNetid() {
  if (!this.netid && this.email) this.netid = this.email.split('@')[0].toLowerCase();
});

/** `user` DTO (SPEC §11.1). Never includes the password hash. */
userSchema.methods.toDTO = function toDTO() {
  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    netid: this.netid,
    role: this.role,
    emailVerified: this.emailVerified,
    bookingHoldUntil: this.bookingHoldUntil,
  };
};

export const User = mongoose.models.User || mongoose.model('User', userSchema);
