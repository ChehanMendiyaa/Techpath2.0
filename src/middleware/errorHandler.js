function errorHandler(err, _req, res, _next) {
  console.error("Server error:", err);

  if (err.name === "ValidationError") {
    const messages = Object.values(err.errors || {}).map((e) => e.message);
    return res.status(400).json({ error: messages.join(" ") || "Validation error." });
  }
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || "field";
    return res.status(409).json({ error: `A record with that ${field} already exists.` });
  }
  if (err.name === "CastError") {
    return res.status(400).json({ error: "Invalid identifier format." });
  }
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON request body." });
  }

  return res.status(err.status || 500).json({
    error: process.env.NODE_ENV === "production" ? "Internal server error." : err.message
  });
}

module.exports = { errorHandler };
