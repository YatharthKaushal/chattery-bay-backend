import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      minlength: 3,
      maxlength: 30,
    },
    password: {
      type: String,
      required: true,
      minlength: 6,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    profilePicture: {
      type: String,
      default: null,
    },
    bio: {
      type: String,
      maxlength: 100,
      default: null,
    },
    status: {
      type: String,
      enum: [
        "BANKAI",
        "DOMAIN",
        "ARCANE",
        "GOTHAM",
        "STARBOY",
        "UTOPIA",
        "OFFLINE",
        "GLITCH",
        "STOIC",
        "MAVERICK",
        "NORMIE",
      ],
      default: "NORMIE",
    },
    deviceType: {
      type: String,
      enum: ["IOS", "ANDROID", "WEB", null],
      default: null,
    },
    deviceToken: {
      type: String,
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      default: null,
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
    refreshToken: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Index for soft delete queries
userSchema.index({ isDeleted: 1 });
userSchema.index({ username: 1, isDeleted: 1 });

const User = mongoose.model("User", userSchema);

export default User;
