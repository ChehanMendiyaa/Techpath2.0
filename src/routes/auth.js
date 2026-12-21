const express = require("express");
const rateLimit = require("express-rate-limit");
const User = require("../models/User");
const { signToken, setAuthCookie, clearAuthCookie, requireAuth } = require("../middleware/auth");
const { getClientIp } = require("../utils/geoLookup");
const { isValidEmail } = require("../utils/validate");

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many login attempts. Please try again in 15 minutes." }
});

router.post("/login", loginLimiter, async (req, res, next) => {
  try {
    const email = String(req.body?.email || "").toLowerCase().trim();
    const password = String(req.body?.password || "");

    if (!isValidEmail(email) || !password) {
      return res.status(400).json({ error: "Please enter a valid email and password." });
    }

    const user = await User.findOne({ email }).select("+passwordHash");
    if (!user || !user.isActive) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const ok = await user.verifyPassword(password);
    if (!ok) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    user.lastLoginAt = new Date();
    user.lastLoginIp = getClientIp(req);
    await user.save();

    const token = signToken(user);
    setAuthCookie(res, token);

    return res.json({ user: user.toSafeJSON() });
  } catch (err) {
    return next(err);
  }
});

router.post("/logout", (_req, res) => {
  clearAuthCookie(res);
  return res.json({ ok: true });
});

router.get("/me", requireAuth, (req, res) => {
  return res.json({ user: req.user.toSafeJSON() });
});

router.put("/password", requireAuth, async (req, res, next) => {
  try {
    const currentPassword = String(req.body?.currentPassword || "");
    const newPassword = String(req.body?.newPassword || "");

    if (newPassword.length < 8) {
      return res.status(400).json({ error: "New password must be at least 8 characters long." });
    }

    const user = await User.findById(req.user._id).select("+passwordHash");
    if (!user) return res.status(404).json({ error: "User not found." });

    const valid = await user.verifyPassword(currentPassword);
    if (!valid) {
      return res.status(400).json({ error: "Current password is incorrect." });
    }

    user.passwordHash = await User.hashPassword(newPassword);
    await user.save();

    return res.json({ ok: true, message: "Password updated successfully." });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
