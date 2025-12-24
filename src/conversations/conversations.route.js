import { Router } from "express";
import {
  createConversation,
  getConversations,
  getConversation,
  updateConversation,
  deleteConversation,
  addParticipant,
  removeParticipant,
} from "./conversations.controller.js";
import { validate, schemas } from "../../middlewares/validate.middleware.js";
import { authenticateUser } from "../../middlewares/auth.middleware.js";

const router = Router();

// All routes require user authentication
router.use(authenticateUser);

/**
 * @route POST /api/conversations
 * @description Create a new conversation (direct or group)
 * @access Private (User)
 *
 * @requestBody Direct: { participantId } | Group: { participantIds, groupName }
 * @responseBody { conversationId, firestoreId, type, participants }
 */
router.post("/", validate(schemas.createConversation), createConversation);

/**
 * @route GET /api/conversations
 * @description Get user's conversations
 * @access Private (User)
 *
 * @query limit - Max results (default 50)
 * @query skip - Pagination offset (default 0)
 * @responseBody { conversations, count }
 */
router.get("/", validate(schemas.conversationListQuery, "query"), getConversations);

/**
 * @route GET /api/conversations/:conversationId
 * @description Get a single conversation
 * @access Private (User)
 */
router.get("/:conversationId", validate(schemas.conversationIdParam, "params"), getConversation);

/**
 * @route PUT /api/conversations/:conversationId
 * @description Update group conversation details
 * @access Private (User - Group Admin only)
 *
 * @requestBody { groupName?, groupAvatar? }
 */
router.put(
  "/:conversationId",
  validate(schemas.conversationIdParam, "params"),
  validate(schemas.updateConversation),
  updateConversation
);

/**
 * @route DELETE /api/conversations/:conversationId
 * @description Leave/delete a conversation
 * @access Private (User)
 */
router.delete("/:conversationId", validate(schemas.conversationIdParam, "params"), deleteConversation);

/**
 * @route POST /api/conversations/:conversationId/participants
 * @description Add participant to group conversation
 * @access Private (User - Group Admin only)
 *
 * @requestBody { userId }
 */
router.post(
  "/:conversationId/participants",
  validate(schemas.conversationIdParam, "params"),
  validate(schemas.addParticipant),
  addParticipant
);

/**
 * @route DELETE /api/conversations/:conversationId/participants/:userId
 * @description Remove participant from group conversation
 * @access Private (User - Group Admin only)
 */
router.delete(
  "/:conversationId/participants/:userId",
  validate(schemas.conversationParticipantParams, "params"),
  removeParticipant
);

export default router;
