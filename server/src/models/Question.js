const mongoose = require('mongoose');
const { EXAM_TYPE_KEYS } = require('../utils/examTypes');
const { textKey } = require('../utils/text');

const questionSchema = new mongoose.Schema(
  {
    subject: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true },
    topic: { type: mongoose.Schema.Types.ObjectId, ref: 'Topic', default: null },
    // Copied from the topic so unit-level analytics need no join.
    unit: { type: Number, default: null },
    text: { type: String, required: true, trim: true, minlength: 5, maxlength: 2000 },
    textKey: { type: String, index: true },
    marks: { type: Number, min: 0, max: 100, default: null },
    examYear: { type: Number, required: true, min: 1990, max: 2100 },
    examType: { type: String, enum: EXAM_TYPE_KEYS, required: true },
    questionNo: { type: String, trim: true, maxlength: 20 },
    // How the topic was set: by a person, by the ML tagger, or not yet.
    topicSource: { type: String, enum: ['manual', 'ml', 'none'], default: 'none' },
    mlConfidence: { type: Number, min: 0, max: 1, default: null },
    needsReview: { type: Boolean, default: false },
    uploadBatch: { type: String, index: true },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

questionSchema.pre('validate', function setTextKey() {
  if (this.isModified('text') || !this.textKey) this.textKey = textKey(this.text);
});

// Indexes from the design doc: filter by subject + year, and by topic.
questionSchema.index({ subject: 1, examYear: 1 });
questionSchema.index({ topic: 1 });
questionSchema.index({ subject: 1, needsReview: 1 });

questionSchema.set('toJSON', {
  transform(_doc, ret) {
    delete ret.__v;
    delete ret.textKey;
    return ret;
  },
});

module.exports = mongoose.model('Question', questionSchema);
