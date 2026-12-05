const mongoose = require('mongoose');

// A topic belongs to one unit of a subject (Unit 1..N).
const topicSchema = new mongoose.Schema(
  {
    subject: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true },
    unit: { type: Number, required: true, min: 1, max: 20 },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    // Rough study time a student needs for this topic; used by the planner.
    estimatedHours: { type: Number, default: 4, min: 0.5, max: 100 },
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);

topicSchema.index({ subject: 1, name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });
topicSchema.index({ subject: 1, unit: 1, order: 1 });

module.exports = mongoose.model('Topic', topicSchema);
