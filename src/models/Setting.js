const mongoose = require("mongoose");

const settingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: "site"
    },
    ipLoggingEnabled: {
      type: Boolean,
      default: () => process.env.IP_LOGGING_ENABLED !== "false"
    },
    ipRetentionDays: {
      type: Number,
      min: 0,
      max: 3650,
      default: () => {
        const parsed = Number(process.env.IP_RETENTION_DAYS);
        return Number.isFinite(parsed) && parsed >= 0 ? parsed : 90;
      }
    },
    geoLookupEnabled: {
      type: Boolean,
      default: () => process.env.ENABLE_GEO_LOOKUP === "true"
    },
    privacyNoticeEnabled: {
      type: Boolean,
      default: true
    },
    privacyNoticeText: {
      type: String,
      default:
        "We log basic visit information (including IP address, page visited, and device type) for security and traffic analytics."
    },
    notificationEnabled: {
      type: Boolean,
      default: true
    },
    notificationText: {
      type: String,
      default: "Join our Telegram Group for the latest updates!"
    },
    notificationLinkText: {
      type: String,
      default: "Join Now"
    },
    notificationUrl: {
      type: String,
      default: "https://t.me/+YDhQcx47eoIxYzc1"
    },
    telegramUrl: {
      type: String,
      default: "https://t.me/+YDhQcx47eoIxYzc1"
    },
    maintenanceEnabled: {
      type: Boolean,
      default: false
    },
    maintenanceTitle: {
      type: String,
      default: "We'll be right back!"
    },
    maintenanceMessage: {
      type: String,
      default:
        "TechPath is currently undergoing scheduled maintenance to bring you fresh papers and improvements. Please check back shortly."
    },
    maintenanceEta: {
      type: String,
      default: ""
    }
  },
  { timestamps: true }
);

settingSchema.statics.getSiteSettings = async function () {
  let doc = await this.findOne({ key: "site" });
  if (!doc) {
    doc = await this.create({ key: "site" });
  }
  return doc;
};

module.exports = mongoose.model("Setting", settingSchema);
