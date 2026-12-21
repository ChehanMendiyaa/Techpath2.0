const mongoose = require("mongoose");

const trafficLogSchema = new mongoose.Schema(
  {
    ip: {
      type: String,
      required: true,
      index: true
    },
    method: {
      type: String,
      default: "GET"
    },
    path: {
      type: String,
      required: true,
      index: true
    },
    query: {
      type: String,
      default: ""
    },
    statusCode: {
      type: Number,
      default: 200
    },
    referrer: {
      type: String,
      default: ""
    },
    userAgent: {
      type: String,
      default: ""
    },
    browser: {
      type: String,
      default: "Unknown"
    },
    os: {
      type: String,
      default: "Unknown"
    },
    device: {
      type: String,
      enum: ["Desktop", "Mobile", "Tablet", "Bot", "Unknown"],
      default: "Unknown",
      index: true
    },
    country: {
      type: String,
      default: ""
    },
    region: {
      type: String,
      default: ""
    },
    city: {
      type: String,
      default: ""
    },
    isp: {
      type: String,
      default: ""
    },
    eventType: {
      type: String,
      enum: ["pageview", "resource_click", "api"],
      default: "pageview",
      index: true
    },
    resourceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Resource",
      default: null
    },
    resourceTitle: {
      type: String,
      default: ""
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },
    responseTimeMs: {
      type: Number,
      default: 0
    },
    expiresAt: {
      type: Date,
      default: null,
      index: { expireAfterSeconds: 0 }
    }
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

trafficLogSchema.index({ createdAt: -1 });
trafficLogSchema.index({ ip: 1, createdAt: -1 });
trafficLogSchema.index({ eventType: 1, createdAt: -1 });

module.exports = mongoose.model("TrafficLog", trafficLogSchema);
