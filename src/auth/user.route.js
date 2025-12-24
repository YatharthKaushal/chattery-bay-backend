import { Router } from "express";
import {
  register,
  login,
  refresh,
  logout,
  getProfile,
  updateProfile,
  changePassword,
  updateDevice,
  removeDevice,
  removeProfilePicture,
  deleteAccount,
} from "./user.controller.js";
import { validate, schemas } from "../../middlewares/validate.middleware.js";
import { authenticateUser } from "../../middlewares/auth.middleware.js";

const router = Router();

/**
 * @route POST /api/auth/user/register
 * @description Register a new user
 * @access Public
 *
 * @requestBody { username, password, name, profilePicture?, bio?, status? }
 * @responseBody { user, accessToken, refreshToken, firebaseToken }
 */
router.post("/register", validate(schemas.register), register);

/**
 * @route POST /api/auth/user/login
 * @description Login user
 * @access Public
 *
 * @requestBody { username, password, deviceType?, deviceToken? }
 * @responseBody { user, accessToken, refreshToken, firebaseToken }
 */
router.post("/login", validate(schemas.login), login);

/**
 * @route POST /api/auth/user/refresh
 * @description Refresh access token
 * @access Public
 *
 * @requestBody { refreshToken }
 * @responseBody { accessToken, refreshToken, firebaseToken }
 */
router.post("/refresh", validate(schemas.refreshToken), refresh);

/**
 * @route POST /api/auth/user/logout
 * @description Logout user
 * @access Private (User)
 */
router.post("/logout", authenticateUser, logout);

/**
 * @route GET /api/auth/user/profile
 * @description Get current user profile
 * @access Private (User)
 *
 * @responseBody { _id, username, name, profilePicture, bio, status, createdAt, updatedAt }
 */
router.get("/profile", authenticateUser, getProfile);

/**
 * @route PUT /api/auth/user/profile
 * @description Update user profile
 * @access Private (User)
 *
 * @requestBody { name?, profilePicture?, bio?, status? }
 * @responseBody { _id, username, name, profilePicture, bio, status, updatedAt }
 */
router.put("/profile", authenticateUser, validate(schemas.updateProfile), updateProfile);

/**
 * @route PUT /api/auth/user/change-password
 * @description Change user password
 * @access Private (User)
 *
 * @requestBody { currentPassword, newPassword }
 */
router.put("/change-password", authenticateUser, validate(schemas.changePassword), changePassword);

/**
 * @route PUT /api/auth/user/device
 * @description Update device info for FCM push notifications
 * @access Private (User)
 *
 * @requestBody { deviceType: "IOS" | "ANDROID" | "WEB", deviceToken }
 */
router.put("/device", authenticateUser, validate(schemas.updateDevice), updateDevice);

/**
 * @route DELETE /api/auth/user/device
 * @description Remove device info (FCM token)
 * @access Private (User)
 */
router.delete("/device", authenticateUser, removeDevice);

/**
 * @route DELETE /api/auth/user/profile-picture
 * @description Remove profile picture
 * @access Private (User)
 */
router.delete("/profile-picture", authenticateUser, removeProfilePicture);

/**
 * @route DELETE /api/auth/user/account
 * @description Soft delete user account
 * @access Private (User)
 *
 * @requestBody { password }
 */
router.delete("/account", authenticateUser, validate(schemas.deleteAccount), deleteAccount);

export default router;
