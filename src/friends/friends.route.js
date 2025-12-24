import { Router } from "express";
import {
  sendFriendRequest,
  acceptFriendRequest,
  rejectFriendRequest,
  cancelFriendRequest,
  removeFriend,
  blockUser,
  unblockUser,
  getFriendList,
  getFriendRequests,
  getSentRequests,
  getBlockedUsers,
} from "./friends.controller.js";
import { validate, schemas } from "../../middlewares/validate.middleware.js";
import { authenticateUser } from "../../middlewares/auth.middleware.js";

const router = Router();

// All routes require user authentication
router.use(authenticateUser);

/**
 * @route GET /api/friends/list
 * @description Get current user's friend list
 * @access Private (User)
 */
router.get("/list", getFriendList);

/**
 * @route GET /api/friends/requests
 * @description Get pending friend requests (received)
 * @access Private (User)
 */
router.get("/requests", getFriendRequests);

/**
 * @route GET /api/friends/sent
 * @description Get sent friend requests
 * @access Private (User)
 */
router.get("/sent", getSentRequests);

/**
 * @route GET /api/friends/blocked
 * @description Get blocked users list
 * @access Private (User)
 */
router.get("/blocked", getBlockedUsers);

/**
 * @route POST /api/friends/request/:userId
 * @description Send a friend request
 * @access Private (User)
 */
router.post("/request/:userId", validate(schemas.userIdParam, "params"), sendFriendRequest);

/**
 * @route POST /api/friends/accept/:userId
 * @description Accept a friend request
 * @access Private (User)
 */
router.post("/accept/:userId", validate(schemas.userIdParam, "params"), acceptFriendRequest);

/**
 * @route POST /api/friends/reject/:userId
 * @description Reject a friend request
 * @access Private (User)
 */
router.post("/reject/:userId", validate(schemas.userIdParam, "params"), rejectFriendRequest);

/**
 * @route DELETE /api/friends/cancel/:userId
 * @description Cancel a sent friend request
 * @access Private (User)
 */
router.delete("/cancel/:userId", validate(schemas.userIdParam, "params"), cancelFriendRequest);

/**
 * @route DELETE /api/friends/remove/:userId
 * @description Remove a friend (unfriend)
 * @access Private (User)
 */
router.delete("/remove/:userId", validate(schemas.userIdParam, "params"), removeFriend);

/**
 * @route POST /api/friends/block/:userId
 * @description Block a user
 * @access Private (User)
 */
router.post("/block/:userId", validate(schemas.userIdParam, "params"), blockUser);

/**
 * @route DELETE /api/friends/unblock/:userId
 * @description Unblock a user
 * @access Private (User)
 */
router.delete("/unblock/:userId", validate(schemas.userIdParam, "params"), unblockUser);

export default router;
