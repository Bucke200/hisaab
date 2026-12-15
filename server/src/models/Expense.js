import mongoose from 'mongoose';

const MAX_AMOUNT_PAISE = 1_000_000_000;
const MAX_PARTICIPANTS = 50;

export const EXPENSE_CATEGORIES = [
  'food',
  'transport',
  'stay',
  'activities',
  'shopping',
  'other',
];

const splitSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    amountPaise: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Split amount must be an integer number of paise',
      },
    },
    input: {
      type: Number,
      default: null,
    },
  },
  { _id: false },
);

const expenseSchema = new mongoose.Schema(
  {
    group: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Group',
      required: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 120,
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
    paidBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    splitType: {
      type: String,
      required: true,
      enum: ['equal', 'exact', 'percentage'],
    },
    splits: {
      type: [splitSchema],
      validate: [
        {
          validator(splits) {
            return (
              Array.isArray(splits) &&
              splits.length >= 1 &&
              splits.length <= MAX_PARTICIPANTS
            );
          },
          message: `Expense must have between 1 and ${MAX_PARTICIPANTS} splits`,
        },
        {
          validator(splits) {
            const ids = splits.map((split) => String(split.user));
            return new Set(ids).size === ids.length;
          },
          message: 'Split users must be unique',
        },
        {
          validator(splits) {
            const sum = splits.reduce(
              (total, split) => total + split.amountPaise,
              0,
            );
            return sum === this.amountPaise;
          },
          message: 'Split amounts must add up to the expense amount',
        },
      ],
    },
    category: {
      type: String,
      enum: EXPENSE_CATEGORIES,
    },
    date: {
      type: Date,
      required: true,
      default: Date.now,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true },
);

expenseSchema.index({ group: 1, date: -1, _id: -1 });

expenseSchema.set('toJSON', {
  transform(_doc, ret) {
    ret.id = String(ret._id);
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

const Expense =
  mongoose.models.Expense || mongoose.model('Expense', expenseSchema);

export default Expense;
