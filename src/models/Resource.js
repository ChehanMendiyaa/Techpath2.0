const mongoose = require("mongoose");

const RESOURCE_TYPES = [
  "Past Paper",
  "Textbook",
  "Teachers' Guide",
  "Model Paper",
  "Question-wise Paper",
  "Province Paper",
  "Extra Notes"
];

const SUBJECTS = [
  "Engineering Technology",
  "Science for Technology",
  "Information & Communication Technology",
  "Bio Systems Technology",
  "Agricultural Science"
];

const MEDIUMS = ["Sinhala", "English", "Tamil"];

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
      enum: RESOURCE_TYPES,
      index: true
    },
    subject: {
      type: String,
      required: true,
      enum: SUBJECTS,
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
      enum: MEDIUMS,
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
  Resource: mongoose.model("Resource", resourceSchema),
  RESOURCE_TYPES,
  SUBJECTS,
  MEDIUMS
};
