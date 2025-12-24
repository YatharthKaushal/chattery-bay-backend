import mongoose from "mongoose";

/**
 * Admin access attributes for attribute-based access control
 * Each attribute grants specific permissions
 */
const ACCESS_ATTRIBUTES = {
  MANAGE_USERS: "manage_users", // Create, update, delete users
  MANAGE_ADMINS: "manage_admins", // Create, update, delete other admins
  VIEW_LOGS: "view_logs", // View system logs
  MANAGE_CONTENT: "manage_content", // Manage application content
  SUPER_ADMIN: "super_admin", // Full access to everything
};

const adminSchema = new mongoose.Schema(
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
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      default: null,
    },
    access: {
      type: [String],
      enum: Object.values(ACCESS_ATTRIBUTES),
      default: [],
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
adminSchema.index({ isDeleted: 1 });
adminSchema.index({ username: 1, isDeleted: 1 });

const Admin = mongoose.model("Admin", adminSchema);

export { ACCESS_ATTRIBUTES };
export default Admin;
