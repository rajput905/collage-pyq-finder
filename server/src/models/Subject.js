const mongoose = require('mongoose');

const subjectSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    // Short code, e.g. "OS". Also the key the ML service uses for this subject's model.
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 20 },
    branch: { type: String, trim: true, default: 'BTech', maxlength: 60 },
    semester: { type: Number, min: 1, max: 10 },
    description: { type: String, trim: true, maxlength: 500 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Subject', subjectSchema);
