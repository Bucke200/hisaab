import mongoose from 'mongoose';

const MAX_MEMBERS = 50;

const groupSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 60,
    },
    members: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
        },
      ],
      validate: [
        {
          validator(members) {
            return (
              Array.isArray(members) &&
              members.length >= 1 &&
              members.length <= MAX_MEMBERS
            );
          },
          message: `Members must contain between 1 and ${MAX_MEMBERS} users`,
        },
        {
          validator(members) {
            const ids = members.map((memberId) => String(memberId));
            return new Set(ids).size === ids.length;
          },
          message: 'Members must be unique',
        },
        {
          validator(members) {
            return members.some(
              (memberId) => String(memberId) === String(this.createdBy),
            );
          },
          message: 'Creator must be a member of the group',
        },
      ],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true },
);

groupSchema.index({ members: 1 });

groupSchema.set('toJSON', {
  transform(_doc, ret) {
    ret.id = String(ret._id);
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

const Group = mongoose.models.Group || mongoose.model('Group', groupSchema);

export default Group;
