import bcrypt from "bcrypt";
import Admin, { ACCESS_ATTRIBUTES } from "../../schema/Admin.js";
import User from "../../schema/User.js";
import { sendResponse } from "../../utils/response.utils.js";
import { generateTokens, verifyRefreshToken } from "../../utils/jwt.util.js";

const SALT_ROUNDS = 10;

/**
 * @route POST /api/auth/admin/register
 * @description Register a new admin (first admin is auto super_admin, rest require manage_admins)
 * @access Public (first admin) / Private (requires manage_admins)
 *
 * @requestBody
 * {
 *   "username": "admin1",
 *   "password": "adminpass123",
 *   "name": "Admin One",
 *   "access": ["manage_users", "manage_content"]
 * }
 *
 * @responseBody Success (201)
 * {
 *   "message": "Admin registered successfully",
 *   "data": {
 *     "admin": { "_id": "...", "username": "admin1", "name": "Admin One", "access": [...] },
 *     "accessToken": "...",
 *     "refreshToken": "..."
 *   },
 *   "error": null
 * }
 */
export const register = async (req, res) => {
  console.log("> Admin register request");
  console.log("> Request body:", { ...req.body, password: "[HIDDEN]" });

  try {
    const { username, password, name, access } = req.body;

    // Check if any admin exists
    const adminCount = await Admin.countDocuments({ isDeleted: false });
    const isFirstAdmin = adminCount === 0;

    console.log(`> Admin count: ${adminCount}, isFirstAdmin: ${isFirstAdmin}`);

    // Check if username exists
    const existingAdmin = await Admin.findOne({ username, isDeleted: false });
    if (existingAdmin) {
      console.log("> Username already exists:", username);
      return sendResponse(res, 409, "Registration failed", null, "Username already exists");
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

    // Create admin
    const admin = await Admin.create({
      username,
      password: hashedPassword,
      name,
      access: isFirstAdmin ? [ACCESS_ATTRIBUTES.SUPER_ADMIN] : access || [],
      createdBy: isFirstAdmin ? null : req.adminDoc?._id || null,
    });

    // Generate tokens
    const tokenPayload = { id: admin._id, username: admin.username, role: "admin" };
    const tokens = generateTokens(tokenPayload);

    // Save refresh token
    admin.refreshToken = tokens.refreshToken;
    await admin.save();

    const adminData = {
      _id: admin._id,
      username: admin.username,
      name: admin.name,
      access: admin.access,
    };

    console.log("> Admin registered:", admin._id);
    return sendResponse(res, 201, "Admin registered successfully", {
      admin: adminData,
      ...tokens,
    }, null);
  } catch (error) {
    console.log("> Register error:", error.message);
    return sendResponse(res, 500, "Registration failed", null, error.message);
  }
};

/**
 * @route POST /api/auth/admin/login
 * @description Login admin
 * @access Public
 *
 * @requestBody
 * { "username": "admin1", "password": "adminpass123" }
 *
 * @responseBody Success (200)
 * {
 *   "message": "Login successful",
 *   "data": {
 *     "admin": { "_id": "...", "username": "admin1", "name": "...", "access": [...] },
 *     "accessToken": "...",
 *     "refreshToken": "..."
 *   },
 *   "error": null
 * }
 */
export const login = async (req, res) => {
  console.log("> Admin login request");
  console.log("> Request body:", { username: req.body.username });

  try {
    const { username, password } = req.body;

    // Find admin
    const admin = await Admin.findOne({ username, isDeleted: false });
    if (!admin) {
      console.log("> Admin not found:", username);
      return sendResponse(res, 401, "Login failed", null, "Invalid credentials");
    }

    // Verify password
    const isValidPassword = await bcrypt.compare(password, admin.password);
    if (!isValidPassword) {
      console.log("> Invalid password for:", username);
      return sendResponse(res, 401, "Login failed", null, "Invalid credentials");
    }

    // Generate tokens
    const tokenPayload = { id: admin._id, username: admin.username, role: "admin" };
    const tokens = generateTokens(tokenPayload);

    // Save refresh token
    admin.refreshToken = tokens.refreshToken;
    await admin.save();

    const adminData = {
      _id: admin._id,
      username: admin.username,
      name: admin.name,
      access: admin.access,
    };

    console.log("> Admin logged in:", admin._id);
    return sendResponse(res, 200, "Login successful", {
      admin: adminData,
      ...tokens,
    }, null);
  } catch (error) {
    console.log("> Login error:", error.message);
    return sendResponse(res, 500, "Login failed", null, error.message);
  }
};

/**
 * @route POST /api/auth/admin/refresh
 * @description Refresh admin access token
 * @access Public
 *
 * @requestBody { "refreshToken": "..." }
 * @responseBody { accessToken, refreshToken }
 */
export const refresh = async (req, res) => {
  console.log("> Admin refresh token request");

  try {
    const { refreshToken } = req.body;

    const decoded = verifyRefreshToken(refreshToken);
    if (!decoded) {
      console.log("> Invalid refresh token");
      return sendResponse(res, 401, "Refresh failed", null, "Invalid refresh token");
    }

    const admin = await Admin.findOne({
      _id: decoded.id,
      refreshToken,
      isDeleted: false,
    });

    if (!admin) {
      console.log("> Admin not found or token mismatch");
      return sendResponse(res, 401, "Refresh failed", null, "Invalid refresh token");
    }

    const tokenPayload = { id: admin._id, username: admin.username, role: "admin" };
    const tokens = generateTokens(tokenPayload);

    admin.refreshToken = tokens.refreshToken;
    await admin.save();

    console.log("> Token refreshed for admin:", admin._id);
    return sendResponse(res, 200, "Token refreshed", tokens, null);
  } catch (error) {
    console.log("> Refresh error:", error.message);
    return sendResponse(res, 500, "Refresh failed", null, error.message);
  }
};

/**
 * @route POST /api/auth/admin/logout
 * @description Logout admin
 * @access Private (Admin)
 */
export const logout = async (req, res) => {
  console.log("> Admin logout request");

  try {
    const admin = req.adminDoc;
    admin.refreshToken = null;
    await admin.save();

    console.log("> Admin logged out:", admin._id);
    return sendResponse(res, 200, "Logged out successfully", null, null);
  } catch (error) {
    console.log("> Logout error:", error.message);
    return sendResponse(res, 500, "Logout failed", null, error.message);
  }
};

/**
 * @route GET /api/auth/admin/profile
 * @description Get current admin profile
 * @access Private (Admin)
 *
 * @responseBody { _id, username, name, access, createdAt, updatedAt }
 */
export const getProfile = async (req, res) => {
  console.log("> Get admin profile request");

  try {
    const admin = req.adminDoc;

    const adminData = {
      _id: admin._id,
      username: admin.username,
      name: admin.name,
      access: admin.access,
      createdBy: admin.createdBy,
      createdAt: admin.createdAt,
      updatedAt: admin.updatedAt,
    };

    console.log("> Profile fetched:", admin._id);
    return sendResponse(res, 200, "Profile fetched", adminData, null);
  } catch (error) {
    console.log("> Get profile error:", error.message);
    return sendResponse(res, 500, "Failed to fetch profile", null, error.message);
  }
};

/**
 * @route GET /api/auth/admin/list
 * @description List all admins
 * @access Private (requires manage_admins or super_admin)
 *
 * @responseBody { admins: [{ _id, username, name, access, createdAt }], count }
 */
export const listAdmins = async (req, res) => {
  console.log("> List admins request");

  try {
    const admins = await Admin.find({ isDeleted: false })
      .select("-password -refreshToken")
      .populate("createdBy", "username name")
      .sort({ createdAt: -1 });

    console.log(`> Found ${admins.length} admins`);
    return sendResponse(res, 200, "Admins fetched", { admins, count: admins.length }, null);
  } catch (error) {
    console.log("> List admins error:", error.message);
    return sendResponse(res, 500, "Failed to fetch admins", null, error.message);
  }
};

/**
 * @route PUT /api/auth/admin/:id
 * @description Update admin by ID
 * @access Private (requires manage_admins or super_admin)
 *
 * @requestBody { name?, access? }
 * @responseBody { _id, username, name, access, updatedAt }
 */
export const updateAdmin = async (req, res) => {
  console.log("> Update admin request");
  console.log("> Params:", req.params);
  console.log("> Body:", req.body);

  try {
    const { id } = req.params;
    const { name, access } = req.body;

    const admin = await Admin.findOne({ _id: id, isDeleted: false });
    if (!admin) {
      console.log("> Admin not found:", id);
      return sendResponse(res, 404, "Admin not found", null, "Admin not found");
    }

    // Prevent removing super_admin from self if last super admin
    if (access && admin.access.includes(ACCESS_ATTRIBUTES.SUPER_ADMIN)) {
      const superAdminCount = await Admin.countDocuments({
        access: ACCESS_ATTRIBUTES.SUPER_ADMIN,
        isDeleted: false,
      });
      if (superAdminCount === 1 && !access.includes(ACCESS_ATTRIBUTES.SUPER_ADMIN)) {
        console.log("> Cannot remove last super admin access");
        return sendResponse(res, 400, "Update failed", null, "Cannot remove last super admin access");
      }
    }

    if (name !== undefined) admin.name = name;
    if (access !== undefined) admin.access = access;

    await admin.save();

    const adminData = {
      _id: admin._id,
      username: admin.username,
      name: admin.name,
      access: admin.access,
      updatedAt: admin.updatedAt,
    };

    console.log("> Admin updated:", admin._id);
    return sendResponse(res, 200, "Admin updated", adminData, null);
  } catch (error) {
    console.log("> Update admin error:", error.message);
    return sendResponse(res, 500, "Failed to update admin", null, error.message);
  }
};

/**
 * @route DELETE /api/auth/admin/:id
 * @description Soft delete admin by ID
 * @access Private (requires manage_admins or super_admin)
 */
export const deleteAdmin = async (req, res) => {
  console.log("> Delete admin request");
  console.log("> Params:", req.params);

  try {
    const { id } = req.params;

    // Prevent self-deletion
    if (id === req.adminDoc._id.toString()) {
      console.log("> Cannot delete self");
      return sendResponse(res, 400, "Delete failed", null, "Cannot delete yourself");
    }

    const admin = await Admin.findOne({ _id: id, isDeleted: false });
    if (!admin) {
      console.log("> Admin not found:", id);
      return sendResponse(res, 404, "Admin not found", null, "Admin not found");
    }

    // Prevent deleting last super admin
    if (admin.access.includes(ACCESS_ATTRIBUTES.SUPER_ADMIN)) {
      const superAdminCount = await Admin.countDocuments({
        access: ACCESS_ATTRIBUTES.SUPER_ADMIN,
        isDeleted: false,
      });
      if (superAdminCount === 1) {
        console.log("> Cannot delete last super admin");
        return sendResponse(res, 400, "Delete failed", null, "Cannot delete last super admin");
      }
    }

    admin.isDeleted = true;
    admin.refreshToken = null;
    await admin.save();

    console.log("> Admin deleted:", admin._id);
    return sendResponse(res, 200, "Admin deleted", null, null);
  } catch (error) {
    console.log("> Delete admin error:", error.message);
    return sendResponse(res, 500, "Failed to delete admin", null, error.message);
  }
};

// ============ USER MANAGEMENT BY ADMIN ============

/**
 * @route POST /api/auth/admin/users
 * @description Create a user (by admin)
 * @access Private (requires manage_users)
 *
 * @requestBody { username, password, name, profilePicture? }
 * @responseBody { user: { _id, username, name, profilePicture, createdBy } }
 */
export const createUser = async (req, res) => {
  console.log("> Admin create user request");
  console.log("> Request body:", { ...req.body, password: "[HIDDEN]" });

  try {
    const { username, password, name, profilePicture } = req.body;

    const existingUser = await User.findOne({ username, isDeleted: false });
    if (existingUser) {
      console.log("> Username already exists:", username);
      return sendResponse(res, 409, "Creation failed", null, "Username already exists");
    }

    const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

    const user = await User.create({
      username,
      password: hashedPassword,
      name,
      profilePicture: profilePicture || null,
      createdBy: req.adminDoc._id,
    });

    const userData = {
      _id: user._id,
      username: user.username,
      name: user.name,
      profilePicture: user.profilePicture,
      createdBy: req.adminDoc._id,
    };

    console.log("> User created by admin:", user._id);
    return sendResponse(res, 201, "User created", { user: userData }, null);
  } catch (error) {
    console.log("> Create user error:", error.message);
    return sendResponse(res, 500, "Failed to create user", null, error.message);
  }
};

/**
 * @route GET /api/auth/admin/users
 * @description List all users
 * @access Private (requires manage_users)
 *
 * @responseBody { users: [...], count }
 */
export const listUsers = async (req, res) => {
  console.log("> List users request");

  try {
    const users = await User.find({ isDeleted: false })
      .select("-password -refreshToken")
      .populate("createdBy", "username name")
      .sort({ createdAt: -1 });

    console.log(`> Found ${users.length} users`);
    return sendResponse(res, 200, "Users fetched", { users, count: users.length }, null);
  } catch (error) {
    console.log("> List users error:", error.message);
    return sendResponse(res, 500, "Failed to fetch users", null, error.message);
  }
};

/**
 * @route DELETE /api/auth/admin/users/:id
 * @description Soft delete user by ID
 * @access Private (requires manage_users)
 */
export const deleteUser = async (req, res) => {
  console.log("> Delete user request");
  console.log("> Params:", req.params);

  try {
    const { id } = req.params;

    const user = await User.findOne({ _id: id, isDeleted: false });
    if (!user) {
      console.log("> User not found:", id);
      return sendResponse(res, 404, "User not found", null, "User not found");
    }

    user.isDeleted = true;
    user.refreshToken = null;
    await user.save();

    console.log("> User deleted:", user._id);
    return sendResponse(res, 200, "User deleted", null, null);
  } catch (error) {
    console.log("> Delete user error:", error.message);
    return sendResponse(res, 500, "Failed to delete user", null, error.message);
  }
};
