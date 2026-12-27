const mongoose = require("mongoose");

const blackListTokenSchema = new mongoose.Schema(
  {
    token: {
      type: String,
      required: [true, "Token is required for blacklisting"],
      index: true,
      unique: true,
    },
  },
  { timestamps: true }
);

// Automatically expire blacklisted tokens after 24 hours (matches JWT 1d lifetime)
blackListTokenSchema.index({ createdAt: 1 }, { expireAfterSeconds: 24 * 60 * 60 });

const tokenBlackListModel = mongoose.model(
  "blacklistTokens",
  blackListTokenSchema
);

module.exports = tokenBlackListModel;
