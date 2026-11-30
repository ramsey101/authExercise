const { Schema, model } = require('mongoose');

const bookingSchema = new Schema({
  workshop: { type: Schema.Types.ObjectId, ref: 'Workshop', required: true },
  member: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
}, { timestamps: { createdAt: true, updatedAt: false }, versionKey: false });

bookingSchema.index({ workshop: 1, member: 1 }, { unique: true });

module.exports = model('Booking', bookingSchema);
