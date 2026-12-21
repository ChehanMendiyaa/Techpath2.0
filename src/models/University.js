const mongoose = require("mongoose");

const courseSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200
    },
    driveUrl: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500
    }
  },
  { _id: true }
);

const universitySchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: 20
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160
    },
    shortName: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      maxlength: 20
    },
    websiteUrl: {
      type: String,
      trim: true,
      maxlength: 300,
      default: ""
    },
    intro: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: ""
    },
    logo: {
      type: String,
      trim: true,
      maxlength: 20,
      default: "🎓"
    },
    colorClass: {
      type: String,
      enum: ["coral", "violet", "yellow", "mint", "sky", "pink", "gray"],
      default: "coral"
    },
    courses: {
      type: [courseSchema],
      default: []
    },
    order: {
      type: Number,
      default: 0
    },
    isPublished: {
      type: Boolean,
      default: true
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("University", universitySchema);
