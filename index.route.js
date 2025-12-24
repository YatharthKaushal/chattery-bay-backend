import { Router } from "express";
import { sendResponse } from "./utils/response.utils.js";
import uploadRoutes from "./src/cloudinary/cloudinary.route.js";
import userAuthRoutes from "./src/auth/user.route.js";
import adminAuthRoutes from "./src/auth/admin.route.js";
import friendsRoutes from "./src/friends/friends.route.js";
import usersRoutes from "./src/users/users.route.js";
import conversationsRoutes from "./src/conversations/conversations.route.js";
// import logsRoutes from "./src/logs/logs.route.js";

const router = Router();

/**
 * @route GET /api/health
 */
router.get("/health", (req, res) => {
  sendResponse(res, 200, "Server is running", { status: "ok" }, null);
});

/**
 * @route /api/upload
 */
router.use("/upload", uploadRoutes);

/**
 * @route /api/auth/user
 */
router.use("/auth/user", userAuthRoutes);

/**
 * @route /api/auth/admin
 */
router.use("/auth/admin", adminAuthRoutes);

/**
 * @route /api/friends
 */
router.use("/friends", friendsRoutes);

/**
 * @route /api/users
 */
router.use("/users", usersRoutes);

/**
 * @route /api/conversations
 */
router.use("/conversations", conversationsRoutes);

/**
 * @route /api/logs
 */
// router.use("/logs", logsRoutes);

export default router;
