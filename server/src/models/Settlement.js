import mongoose from 'mongoose';

const MAX_AMOUNT_PAISE = 1_000_000_000;

const settlementSchema = new mongoose.Schema(
  {
    group: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Group',
      required: true,
    },
    from: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    to: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      validate: {
        validator(to) {
          return !this.from || String(this.from) !== String(to);
        },
        message: 'from and to must be different users',
      },
    },
    amountPaise: {
      type: Number,
      required: true,
      min: 1,
      max: MAX_AMOUNT_PAISE,
      validate: {
        validator: Number.isInteger,
        message: 'Amount must be an integer number of paise',
      },
    },
    note: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true },
);

settlementSchema.index({ group: 1, createdAt: -1 });

settlementSchema.set('toJSON', {
  transform(_doc, ret) {
    ret.id = String(ret._id);
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

const Settlement =
  mongoose.models.Settlement || mongoose.model('Settlement', settlementSchema);

export default Settlement;
