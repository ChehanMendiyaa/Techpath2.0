const mongoose = require("mongoose");

const resourceSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200
    },
    type: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
      index: true
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
      index: true
    },
    year: {
      type: Number,
      min: 1990,
      max: 2100,
      default: null,
      index: true
    },
    medium: {
      type: String,
      required: true,
      trim: true,
      maxlength: 40,
      default: "Sinhala",
      index: true
    },
    driveUrl: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ""
    },
    isPublished: {
      type: Boolean,
      default: true,
      index: true
    },
    clickCount: {
      type: Number,
      default: 0,
      min: 0
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    }
  },
  { timestamps: true }
);

resourceSchema.index({ title: "text", subject: "text", type: "text", medium: "text" });
resourceSchema.index({ subject: 1, type: 1, medium: 1, year: -1 });

module.exports = {
  Resource: mongoose.model("Resource", resourceSchema)
};
