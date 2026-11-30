const { Schema, model } = require('mongoose');

const workshopSchema = new Schema({
  title: { type: String, required: true, trim: true },
  description: { type: String, required: true, trim: true },
  startDate: { type: Date, required: true, index: true },
  capacity: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
}, {
  toJSON: {
    transform(_document, result) {
      delete result.__v;
      return result;
    },
  },
});

workshopSchema.statics.lockForUpdate = function (id, session) {
  // Write to the workshop so competing transactions retry against current data.
  return this.findOneAndUpdate({ _id: id }, { $inc: { __v: 1 } }, {
    session,
    returnDocument: 'after',
  });
};

module.exports = model('Workshop', workshopSchema);
