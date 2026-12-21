const mongoose = require("mongoose");

const resourceTypeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 60 },
    label: { type: String, required: true, trim: true, maxlength: 60 },
    cssClass: {
      type: String,
      enum: ["paper", "book", "guide", "model", "question", "province", "notes", "degree"],
      default: "paper"
    },
    order: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

module.exports = mongoose.model("ResourceType", resourceTypeSchema);
