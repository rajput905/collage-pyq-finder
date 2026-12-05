const mongoose = require('mongoose');

const PROGRESS_STATUSES = ['not_started', 'in_progress', 'done'];

const userProgressSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    subject: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true },
    topic: { type: mongoose.Schema.Types.ObjectId, ref: 'Topic', required: true },
    status: { type: String, enum: PROGRESS_STATUSES, default: 'not_started' },
  },
  { timestamps: true, collection: 'userProgress' }
);

userProgressSchema.index({ user: 1, topic: 1 }, { unique: true });
userProgressSchema.index({ user: 1, subject: 1 });

module.exports = mongoose.model('UserProgress', userProgressSchema);
module.exports.PROGRESS_STATUSES = PROGRESS_STATUSES;
