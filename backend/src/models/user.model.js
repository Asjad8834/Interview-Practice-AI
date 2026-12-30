const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      unique: [true, "username already taken"],
      required: true,
      trim: true,
    },

    email: {
      type: String,
      unique: [true, "Account already exists with this email address"],
      required: true,
      lowercase: true,
      trim: true,
    },

    password: {
      type: String,
      required: true,
    },

    isVerified: {
      type: Boolean,
      default: false,
    },

    verificationOtp: {
      type: String,
      default: null,
    },

    verificationOtpExpiresAt: {
      type: Date,
      default: null,
    },

    verificationOtpLastSentAt: {
      type: Date,
      default: null,
    },

    verificationOtpAttempts: {
      type: Number,
      default: 0,
    },

    resetPasswordOtp: {
      type: String,
      default: null,
    },

    resetPasswordOtpExpiresAt: {
      type: Date,
      default: null,
    },

    resetPasswordOtpLastSentAt: {
      type: Date,
      default: null,
    },

    resetPasswordOtpAttempts: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

const userModel = mongoose.model("user", userSchema);

module.exports = userModel;
