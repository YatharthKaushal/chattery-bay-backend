import { Router } from "express";
import { searchUsers, getUserProfile } from "./users.controller.js";
import { validate, schemas } from "../../middlewares/validate.middleware.js";
import { authenticateUser } from "../../middlewares/auth.middleware.js";

const router = Router();

// All routes require user authentication
router.use(authenticateUser);

/**
 * @route GET /api/users/search
 * @description Search for users by username or name
 * @access Private (User)
 *
 * @query q - Search query (with or without @)
 * @query limit - Max results (default 20)
 * @query skip - Pagination offset (default 0)
 *
 * @example
 * GET /api/users/search?q=john
 * GET /api/users/search?q=@johndoe&limit=10
 */
router.get("/search", validate(schemas.searchQuery, "query"), searchUsers);

/**
 * @route GET /api/users/:userId
 * @description Get a user's public profile
 * @access Private (User)
 */
router.get("/:userId", validate(schemas.userIdParam, "params"), getUserProfile);

export default router;
