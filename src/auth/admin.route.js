import { Router } from "express";
import {
  register,
  login,
  refresh,
  logout,
  getProfile,
  listAdmins,
  updateAdmin,
  deleteAdmin,
  createUser,
  listUsers,
  deleteUser,
} from "./admin.controller.js";
import { validate, schemas } from "../../middlewares/validate.middleware.js";
import {
  authenticateAdmin,
  requireAccess,
  ACCESS_ATTRIBUTES,
} from "../../middlewares/auth.middleware.js";
import Admin from "../../schema/Admin.js";
import { sendResponse } from "../../utils/response.utils.js";

const router = Router();

/**
 * Middleware to check if first admin (allows public registration)
 */
const allowFirstAdminOrRequireAccess = async (req, res, next) => {
  const adminCount = await Admin.countDocuments({ isDeleted: false });
  if (adminCount === 0) {
    console.log("> First admin registration - public access");
    return next();
  }
  // Require manage_admins access for subsequent admins
  return requireAccess(ACCESS_ATTRIBUTES.MANAGE_ADMINS)(req, res, next);
};

/**
 * @route POST /api/auth/admin/register
 * @description Register admin (first is super_admin, rest require manage_admins)
 * @access Public (first) / Private (manage_admins)
 *
 * @requestBody { username, password, name, access[] }
 * @responseBody { admin, accessToken, refreshToken }
 */
router.post(
  "/register",
  validate(schemas.adminRegister),
  allowFirstAdminOrRequireAccess,
  register
);

/**
 * @route POST /api/auth/admin/login
 * @description Login admin
 * @access Public
 *
 * @requestBody { username, password }
 * @responseBody { admin, accessToken, refreshToken }
 */
router.post("/login", validate(schemas.login), login);

/**
 * @route POST /api/auth/admin/refresh
 * @description Refresh admin access token
 * @access Public
 *
 * @requestBody { refreshToken }
 * @responseBody { accessToken, refreshToken }
 */
router.post("/refresh", validate(schemas.refreshToken), refresh);

/**
 * @route POST /api/auth/admin/logout
 * @description Logout admin
 * @access Private (Admin)
 */
router.post("/logout", authenticateAdmin, logout);

/**
 * @route GET /api/auth/admin/profile
 * @description Get current admin profile
 * @access Private (Admin)
 *
 * @responseBody { _id, username, name, access, createdAt, updatedAt }
 */
router.get("/profile", authenticateAdmin, getProfile);

/**
 * @route GET /api/auth/admin/list
 * @description List all admins
 * @access Private (manage_admins)
 *
 * @responseBody { admins[], count }
 */
router.get("/list", requireAccess(ACCESS_ATTRIBUTES.MANAGE_ADMINS), listAdmins);

/**
 * @route PUT /api/auth/admin/:id
 * @description Update admin by ID
 * @access Private (manage_admins)
 *
 * @requestBody { name?, access[]? }
 * @responseBody { _id, username, name, access, updatedAt }
 */
router.put(
  "/:id",
  validate(schemas.idParam, "params"),
  validate(schemas.updateAdmin),
  requireAccess(ACCESS_ATTRIBUTES.MANAGE_ADMINS),
  updateAdmin
);

/**
 * @route DELETE /api/auth/admin/:id
 * @description Soft delete admin
 * @access Private (manage_admins)
 */
router.delete(
  "/:id",
  validate(schemas.idParam, "params"),
  requireAccess(ACCESS_ATTRIBUTES.MANAGE_ADMINS),
  deleteAdmin
);

// ============ USER MANAGEMENT ROUTES ============

/**
 * @route POST /api/auth/admin/users
 * @description Create user (by admin)
 * @access Private (manage_users)
 *
 * @requestBody { username, password, name, profilePicture? }
 * @responseBody { user }
 */
router.post(
  "/users",
  validate(schemas.register),
  requireAccess(ACCESS_ATTRIBUTES.MANAGE_USERS),
  createUser
);

/**
 * @route GET /api/auth/admin/users
 * @description List all users
 * @access Private (manage_users)
 *
 * @responseBody { users[], count }
 */
router.get("/users", requireAccess(ACCESS_ATTRIBUTES.MANAGE_USERS), listUsers);

/**
 * @route DELETE /api/auth/admin/users/:id
 * @description Soft delete user
 * @access Private (manage_users)
 */
router.delete(
  "/users/:id",
  validate(schemas.idParam, "params"),
  requireAccess(ACCESS_ATTRIBUTES.MANAGE_USERS),
  deleteUser
);

export default router;
