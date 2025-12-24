import { verifyAccessToken } from "../utils/jwt.util.js";
import { sendResponse } from "../utils/response.utils.js";
import User from "../schema/User.js";
import Admin, { ACCESS_ATTRIBUTES } from "../schema/Admin.js";

/**
 * Verify access token middleware
 * Attaches user/admin to req.user
 */
export const authenticate = async (req, res, next) => {
  console.log("> Authenticating request");

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    console.log("> No token provided");
    return sendResponse(res, 401, "Unauthorized", null, "No token provided");
  }

  const token = authHeader.split(" ")[1];
  const decoded = verifyAccessToken(token);

  if (!decoded) {
    console.log("> Invalid or expired token");
    return sendResponse(res, 401, "Unauthorized", null, "Invalid or expired token");
  }

  console.log(`> Token valid for: ${decoded.username} (${decoded.role})`);
  req.user = decoded;
  next();
};

/**
 * Verify user is authenticated as a User (not Admin)
 */
export const authenticateUser = async (req, res, next) => {
  await authenticate(req, res, async () => {
    if (req.user.role !== "user") {
      console.log("> Access denied: not a user");
      return sendResponse(res, 403, "Forbidden", null, "User access required");
    }

    // Verify user still exists and not deleted
    const user = await User.findOne({ _id: req.user.id, isDeleted: false });
    if (!user) {
      console.log("> User not found or deleted");
      return sendResponse(res, 401, "Unauthorized", null, "User not found");
    }

    req.userDoc = user;
    next();
  });
};

/**
 * Verify user is authenticated as an Admin
 */
export const authenticateAdmin = async (req, res, next) => {
  await authenticate(req, res, async () => {
    if (req.user.role !== "admin") {
      console.log("> Access denied: not an admin");
      return sendResponse(res, 403, "Forbidden", null, "Admin access required");
    }

    // Verify admin still exists and not deleted
    const admin = await Admin.findOne({ _id: req.user.id, isDeleted: false });
    if (!admin) {
      console.log("> Admin not found or deleted");
      return sendResponse(res, 401, "Unauthorized", null, "Admin not found");
    }

    req.adminDoc = admin;
    next();
  });
};

/**
 * Attribute-based access control middleware factory
 * @param {string|string[]} requiredAccess - Required access attribute(s)
 * @returns {Function} Express middleware
 *
 * @example
 * router.post("/users", requireAccess("manage_users"), createUser);
 * router.delete("/admin/:id", requireAccess(["manage_admins", "super_admin"]), deleteAdmin);
 */
export const requireAccess = (requiredAccess) => {
  const requiredAttrs = Array.isArray(requiredAccess) ? requiredAccess : [requiredAccess];

  return async (req, res, next) => {
    // Must be authenticated as admin first
    await authenticateAdmin(req, res, () => {
      const adminAccess = req.adminDoc.access || [];

      // Super admin has all access
      if (adminAccess.includes(ACCESS_ATTRIBUTES.SUPER_ADMIN)) {
        console.log("> Super admin access granted");
        return next();
      }

      // Check if admin has any of the required attributes
      const hasAccess = requiredAttrs.some((attr) => adminAccess.includes(attr));

      if (!hasAccess) {
        console.log(`> Access denied: requires ${requiredAttrs.join(" or ")}`);
        return sendResponse(
          res,
          403,
          "Forbidden",
          null,
          `Access denied: requires ${requiredAttrs.join(" or ")}`
        );
      }

      console.log(`> Access granted: ${requiredAttrs.join(", ")}`);
      next();
    });
  };
};

/**
 * Check if admin has specific access (helper function)
 * @param {object} admin - Admin document
 * @param {string} access - Access attribute to check
 * @returns {boolean}
 */
export const hasAccess = (admin, access) => {
  if (!admin || !admin.access) return false;
  if (admin.access.includes(ACCESS_ATTRIBUTES.SUPER_ADMIN)) return true;
  return admin.access.includes(access);
};

export { ACCESS_ATTRIBUTES };
