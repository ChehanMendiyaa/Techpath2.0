const mongoose = require("mongoose");

const subjectSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 100 },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 12 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 30 },
    displayLines: { type: [String], default: [] },
    icon: { type: String, default: "📘", maxlength: 20 },
    colorClass: {
      type: String,
      enum: ["coral", "violet", "yellow", "mint", "sky", "pink", "gray"],
      default: "coral"
    },
    description: { type: String, default: "", maxlength: 300 },
    order: { type: Number, default: 0 },
    isPublished: { type: Boolean, default: true }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Subject", subjectSchema);
