import bcrypt from "bcrypt";
import User from "../../schema/User.js";
import { sendResponse } from "../../utils/response.utils.js";
import { generateTokens, verifyRefreshToken } from "../../utils/jwt.util.js";
import { generateFirebaseToken } from "../../utils/firebase.util.js";

const SALT_ROUNDS = 10;

/**
 * @route POST /api/auth/user/register
 * @description Register a new user
 * @access Public
 *
 * @requestBody
 * {
 *   "username": "johndoe",
 *   "password": "password123",
 *   "name": "John Doe",
 *   "profilePicture": "https://example.com/pic.jpg", // optional
 *   "bio": "Hello world", // optional
 *   "status": "NORMIE" // optional
 * }
 *
 * @responseBody Success (201)
 * {
 *   "message": "User registered successfully",
 *   "data": {
 *     "user": { "_id": "...", "username": "@johndoe", "name": "John Doe", "bio": "...", "status": "NORMIE" },
 *     "accessToken": "...",
 *     "refreshToken": "...",
 *     "firebaseToken": "..."
 *   },
 *   "error": null
 * }
 *
 * @responseBody Error (409)
 * { "message": "Registration failed", "data": null, "error": "Username already exists" }
 */
export const register = async (req, res) => {
  console.log("> User register request");
  console.log("> Request body:", { ...req.body, password: "[HIDDEN]" });

  try {
    const { username, password, name, profilePicture, bio, status } = req.body;

    // Check if username exists
    const existingUser = await User.findOne({ username, isDeleted: false });
    if (existingUser) {
      console.log("> Username already exists:", username);
      return sendResponse(res, 409, "Registration failed", null, "Username already exists");
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

    // Create user
    const user = await User.create({
      username,
      password: hashedPassword,
      name,
      profilePicture: profilePicture || null,
      bio: bio || null,
      status: status || "NORMIE",
    });

    // Generate tokens
    const tokenPayload = { id: user._id, username: user.username, role: "user" };
    const tokens = generateTokens(tokenPayload);
    const firebaseToken = await generateFirebaseToken(user._id.toString());

    // Save refresh token
    user.refreshToken = tokens.refreshToken;
    await user.save();

    const userData = {
      _id: user._id,
      username: user.username,
      name: user.name,
      profilePicture: user.profilePicture,
      bio: user.bio,
      status: user.status,
    };

    console.log("> User registered:", user._id);
    return sendResponse(res, 201, "User registered successfully", {
      user: userData,
      ...tokens,
      firebaseToken,
    }, null);
  } catch (error) {
    console.log("> Register error:", error.message);
    return sendResponse(res, 500, "Registration failed", null, error.message);
  }
};

/**
 * @route POST /api/auth/user/login
 * @description Login user
 * @access Public
 *
 * @requestBody
 * {
 *   "username": "johndoe",
 *   "password": "password123",
 *   "deviceType": "IOS", // optional: IOS, ANDROID, WEB
 *   "deviceToken": "fcm_token" // optional
 * }
 *
 * @responseBody Success (200)
 * {
 *   "message": "Login successful",
 *   "data": {
 *     "user": { "_id": "...", "username": "@johndoe", "name": "John Doe", "bio": "...", "status": "NORMIE" },
 *     "accessToken": "...",
 *     "refreshToken": "...",
 *     "firebaseToken": "..."
 *   },
 *   "error": null
 * }
 *
 * @responseBody Error (401)
 * { "message": "Login failed", "data": null, "error": "Invalid credentials" }
 */
export const login = async (req, res) => {
  console.log("> User login request");
  console.log("> Request body:", { username: req.body.username, deviceType: req.body.deviceType });

  try {
    const { username, password, deviceType, deviceToken } = req.body;

    // Find user
    const user = await User.findOne({ username, isDeleted: false });
    if (!user) {
      console.log("> User not found:", username);
      return sendResponse(res, 401, "Login failed", null, "Invalid credentials");
    }

    // Verify password
    const isValidPassword = await bcrypt.compare(password, user.password);
    if (!isValidPassword) {
      console.log("> Invalid password for:", username);
      return sendResponse(res, 401, "Login failed", null, "Invalid credentials");
    }

    // Generate tokens
    const tokenPayload = { id: user._id, username: user.username, role: "user" };
    const tokens = generateTokens(tokenPayload);
    const firebaseToken = await generateFirebaseToken(user._id.toString());

    // Save refresh token and device info
    user.refreshToken = tokens.refreshToken;
    if (deviceType) user.deviceType = deviceType;
    if (deviceToken) user.deviceToken = deviceToken;
    await user.save();

    const userData = {
      _id: user._id,
      username: user.username,
      name: user.name,
      profilePicture: user.profilePicture,
      bio: user.bio,
      status: user.status,
    };

    console.log("> User logged in:", user._id);
    return sendResponse(res, 200, "Login successful", {
      user: userData,
      ...tokens,
      firebaseToken,
    }, null);
  } catch (error) {
    console.log("> Login error:", error.message);
    return sendResponse(res, 500, "Login failed", null, error.message);
  }
};

/**
 * @route POST /api/auth/user/refresh
 * @description Refresh access token using refresh token
 * @access Public
 *
 * @requestBody
 * { "refreshToken": "..." }
 *
 * @responseBody Success (200)
 * {
 *   "message": "Token refreshed",
 *   "data": { "accessToken": "...", "refreshToken": "...", "firebaseToken": "..." },
 *   "error": null
 * }
 *
 * @responseBody Error (401)
 * { "message": "Refresh failed", "data": null, "error": "Invalid refresh token" }
 */
export const refresh = async (req, res) => {
  console.log("> User refresh token request");

  try {
    const { refreshToken } = req.body;

    // Verify refresh token
    const decoded = verifyRefreshToken(refreshToken);
    if (!decoded) {
      console.log("> Invalid refresh token");
      return sendResponse(res, 401, "Refresh failed", null, "Invalid refresh token");
    }

    // Find user and verify stored refresh token
    const user = await User.findOne({
      _id: decoded.id,
      refreshToken,
      isDeleted: false,
    });

    if (!user) {
      console.log("> User not found or token mismatch");
      return sendResponse(res, 401, "Refresh failed", null, "Invalid refresh token");
    }

    // Generate new tokens
    const tokenPayload = { id: user._id, username: user.username, role: "user" };
    const tokens = generateTokens(tokenPayload);
    const firebaseToken = await generateFirebaseToken(user._id.toString());

    // Save new refresh token
    user.refreshToken = tokens.refreshToken;
    await user.save();

    console.log("> Token refreshed for:", user._id);
    return sendResponse(res, 200, "Token refreshed", { ...tokens, firebaseToken }, null);
  } catch (error) {
    console.log("> Refresh error:", error.message);
    return sendResponse(res, 500, "Refresh failed", null, error.message);
  }
};

/**
 * @route POST /api/auth/user/logout
 * @description Logout user (invalidate refresh token)
 * @access Private (User)
 *
 * @requestBody None
 *
 * @responseBody Success (200)
 * { "message": "Logged out successfully", "data": null, "error": null }
 */
export const logout = async (req, res) => {
  console.log("> User logout request");

  try {
    const user = req.userDoc;
    user.refreshToken = null;
    await user.save();

    console.log("> User logged out:", user._id);
    return sendResponse(res, 200, "Logged out successfully", null, null);
  } catch (error) {
    console.log("> Logout error:", error.message);
    return sendResponse(res, 500, "Logout failed", null, error.message);
  }
};

/**
 * @route GET /api/auth/user/profile
 * @description Get current user profile
 * @access Private (User)
 *
 * @responseBody Success (200)
 * {
 *   "message": "Profile fetched",
 *   "data": {
 *     "_id": "...",
 *     "username": "johndoe",
 *     "name": "John Doe",
 *     "profilePicture": "https://...",
 *     "createdAt": "..."
 *   },
 *   "error": null
 * }
 */
export const getProfile = async (req, res) => {
  console.log("> Get user profile request");

  try {
    const user = req.userDoc;

    const userData = {
      _id: user._id,
      username: user.username,
      name: user.name,
      profilePicture: user.profilePicture,
      bio: user.bio,
      status: user.status,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };

    console.log("> Profile fetched:", user._id);
    return sendResponse(res, 200, "Profile fetched", userData, null);
  } catch (error) {
    console.log("> Get profile error:", error.message);
    return sendResponse(res, 500, "Failed to fetch profile", null, error.message);
  }
};

/**
 * @route PUT /api/auth/user/profile
 * @description Update current user profile
 * @access Private (User)
 *
 * @requestBody
 * {
 *   "name": "John Updated",
 *   "profilePicture": "https://new-pic.jpg"
 * }
 *
 * @responseBody Success (200)
 * {
 *   "message": "Profile updated",
 *   "data": { "_id": "...", "username": "...", "name": "John Updated", ... },
 *   "error": null
 * }
 */
export const updateProfile = async (req, res) => {
  console.log("> Update user profile request");
  console.log("> Request body:", req.body);

  try {
    const user = req.userDoc;
    const { name, profilePicture, bio, status } = req.body;

    if (name !== undefined) user.name = name;
    if (profilePicture !== undefined) user.profilePicture = profilePicture;
    if (bio !== undefined) user.bio = bio;
    if (status !== undefined) user.status = status;

    await user.save();

    const userData = {
      _id: user._id,
      username: user.username,
      name: user.name,
      profilePicture: user.profilePicture,
      bio: user.bio,
      status: user.status,
      updatedAt: user.updatedAt,
    };

    console.log("> Profile updated:", user._id);
    return sendResponse(res, 200, "Profile updated", userData, null);
  } catch (error) {
    console.log("> Update profile error:", error.message);
    return sendResponse(res, 500, "Failed to update profile", null, error.message);
  }
};

/**
 * @route PUT /api/auth/user/change-password
 * @description Change user password
 * @access Private (User)
 *
 * @requestBody
 * {
 *   "currentPassword": "oldpass123",
 *   "newPassword": "newpass456"
 * }
 *
 * @responseBody Success (200)
 * { "message": "Password changed", "data": null, "error": null }
 *
 * @responseBody Error (400)
 * { "message": "Password change failed", "data": null, "error": "Current password is incorrect" }
 */
export const changePassword = async (req, res) => {
  console.log("> Change password request");

  try {
    const user = req.userDoc;
    const { currentPassword, newPassword } = req.body;

    // Verify current password
    const isValid = await bcrypt.compare(currentPassword, user.password);
    if (!isValid) {
      console.log("> Current password incorrect");
      return sendResponse(res, 400, "Password change failed", null, "Current password is incorrect");
    }

    // Hash new password
    user.password = await bcrypt.hash(newPassword, SALT_ROUNDS);
    user.refreshToken = null; // Invalidate all sessions
    await user.save();

    console.log("> Password changed:", user._id);
    return sendResponse(res, 200, "Password changed", null, null);
  } catch (error) {
    console.log("> Change password error:", error.message);
    return sendResponse(res, 500, "Password change failed", null, error.message);
  }
};

/**
 * @route PUT /api/auth/user/device
 * @description Update device info for FCM push notifications
 * @access Private (User)
 *
 * @requestBody
 * {
 *   "deviceType": "IOS",
 *   "deviceToken": "fcm_token_here"
 * }
 *
 * @responseBody Success (200)
 * {
 *   "message": "Device info updated",
 *   "data": { "deviceType": "IOS", "deviceToken": "..." },
 *   "error": null
 * }
 */
export const updateDevice = async (req, res) => {
  console.log("> Update device info request");
  console.log("> Request body:", req.body);

  try {
    const user = req.userDoc;
    const { deviceType, deviceToken } = req.body;

    user.deviceType = deviceType;
    user.deviceToken = deviceToken;
    await user.save();

    console.log("> Device info updated:", user._id);
    return sendResponse(res, 200, "Device info updated", {
      deviceType: user.deviceType,
      deviceToken: user.deviceToken,
    }, null);
  } catch (error) {
    console.log("> Update device error:", error.message);
    return sendResponse(res, 500, "Failed to update device info", null, error.message);
  }
};

/**
 * @route DELETE /api/auth/user/device
 * @description Remove device info (FCM token)
 * @access Private (User)
 *
 * @responseBody Success (200)
 * { "message": "Device info removed", "data": null, "error": null }
 */
export const removeDevice = async (req, res) => {
  console.log("> Remove device info request");

  try {
    const user = req.userDoc;

    user.deviceType = null;
    user.deviceToken = null;
    await user.save();

    console.log("> Device info removed:", user._id);
    return sendResponse(res, 200, "Device info removed", null, null);
  } catch (error) {
    console.log("> Remove device error:", error.message);
    return sendResponse(res, 500, "Failed to remove device info", null, error.message);
  }
};

/**
 * @route DELETE /api/auth/user/profile-picture
 * @description Remove profile picture
 * @access Private (User)
 *
 * @responseBody Success (200)
 * { "message": "Profile picture removed", "data": null, "error": null }
 */
export const removeProfilePicture = async (req, res) => {
  console.log("> Remove profile picture request");

  try {
    const user = req.userDoc;

    user.profilePicture = null;
    await user.save();

    console.log("> Profile picture removed:", user._id);
    return sendResponse(res, 200, "Profile picture removed", null, null);
  } catch (error) {
    console.log("> Remove profile picture error:", error.message);
    return sendResponse(res, 500, "Failed to remove profile picture", null, error.message);
  }
};

/**
 * @route DELETE /api/auth/user/account
 * @description Soft delete user account
 * @access Private (User)
 *
 * @requestBody
 * { "password": "current_password" }
 *
 * @responseBody Success (200)
 * { "message": "Account deleted", "data": null, "error": null }
 *
 * @responseBody Error (400)
 * { "message": "Delete failed", "data": null, "error": "Invalid password" }
 */
export const deleteAccount = async (req, res) => {
  console.log("> Delete account request");

  try {
    const user = req.userDoc;
    const { password } = req.body;

    // Verify password
    const isValid = await bcrypt.compare(password, user.password);
    if (!isValid) {
      console.log("> Invalid password for delete");
      return sendResponse(res, 400, "Delete failed", null, "Invalid password");
    }

    // Soft delete
    user.isDeleted = true;
    user.refreshToken = null;
    user.deviceToken = null;
    user.deviceType = null;
    await user.save();

    console.log("> Account deleted:", user._id);
    return sendResponse(res, 200, "Account deleted", null, null);
  } catch (error) {
    console.log("> Delete account error:", error.message);
    return sendResponse(res, 500, "Failed to delete account", null, error.message);
  }
};
