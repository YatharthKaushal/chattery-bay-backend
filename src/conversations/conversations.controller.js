import mongoose from "mongoose";
import Conversation from "../../schema/Conversation.js";
import User from "../../schema/User.js";
import { sendResponse } from "../../utils/response.utils.js";
import { formatUser, isBlocked } from "../../utils/user.utils.js";
import * as firestoreService from "../../services/firestore.service.js";

/**
 * Generate unique Firestore ID
 * @returns {string} UUID-like string
 */
const generateFirestoreId = () => {
  return new mongoose.Types.ObjectId().toString();
};

/**
 * @route POST /api/conversations
 * @description Create a new conversation (direct or group)
 * @access Private (User)
 *
 * @requestBody
 * Direct chat: { "participantId": "userId" }
 * Group chat: { "participantIds": ["userId1", "userId2"], "groupName": "Group Name" }
 *
 * @responseBody Success (201)
 * {
 *   "message": "Conversation created",
 *   "data": {
 *     "conversationId": "...",
 *     "firestoreId": "...",
 *     "type": "direct",
 *     "participants": [{ "_id": "...", "username": "@john", "name": "John" }]
 *   },
 *   "error": null
 * }
 */
export const createConversation = async (req, res) => {
  console.log("> Create conversation request");
  console.log("> Request body:", req.body);

  try {
    const currentUserId = req.userDoc._id;
    const { participantId, participantIds, groupName } = req.body;

    // Determine conversation type
    const isGroup = Array.isArray(participantIds) && participantIds.length > 0;
    const type = isGroup ? "group" : "direct";

    let participants = [];

    if (type === "direct") {
      // Direct conversation
      if (!participantId) {
        return sendResponse(res, 400, "Invalid request", null, "participantId is required for direct chat");
      }

      // Cannot chat with self
      if (participantId === currentUserId.toString()) {
        return sendResponse(res, 400, "Invalid request", null, "Cannot create conversation with yourself");
      }

      // Check if participant exists
      const participant = await User.findOne({ _id: participantId, isDeleted: false });
      if (!participant) {
        return sendResponse(res, 404, "User not found", null, "Participant not found");
      }

      // Check if blocked
      const blocked = await isBlocked(currentUserId.toString(), participantId);
      if (blocked) {
        return sendResponse(res, 403, "Cannot create conversation", null, "Cannot message this user");
      }

      // Check if conversation already exists
      const existingConversation = await Conversation.findDirectConversation(currentUserId, participantId);
      if (existingConversation) {
        console.log("> Existing conversation found:", existingConversation._id);

        // Populate participant info
        const populatedConversation = await Conversation.findById(existingConversation._id)
          .populate("participants", "username name profilePicture status")
          .lean();

        return sendResponse(res, 200, "Conversation exists", {
          conversationId: existingConversation._id,
          firestoreId: existingConversation.firestoreId,
          type: existingConversation.type,
          participants: populatedConversation.participants.map(formatUser),
          isExisting: true,
        }, null);
      }

      participants = [currentUserId, participantId];
    } else {
      // Group conversation
      if (!groupName || groupName.trim() === "") {
        return sendResponse(res, 400, "Invalid request", null, "groupName is required for group chat");
      }

      if (participantIds.length < 1) {
        return sendResponse(res, 400, "Invalid request", null, "At least one participant is required");
      }

      // Add current user to participants
      const uniqueParticipants = [...new Set([currentUserId.toString(), ...participantIds])];

      // Verify all participants exist and are not blocked
      for (const pid of participantIds) {
        if (pid === currentUserId.toString()) continue;

        const participant = await User.findOne({ _id: pid, isDeleted: false });
        if (!participant) {
          return sendResponse(res, 404, "User not found", null, `Participant ${pid} not found`);
        }

        const blocked = await isBlocked(currentUserId.toString(), pid);
        if (blocked) {
          return sendResponse(res, 403, "Cannot create conversation", null, `Cannot add user ${pid} to group`);
        }
      }

      participants = uniqueParticipants;
    }

    // Generate Firestore ID
    const firestoreId = generateFirestoreId();

    // Create in MongoDB
    const conversation = await Conversation.create({
      firestoreId,
      participants,
      type,
      groupName: type === "group" ? groupName.trim() : null,
      groupAdmin: type === "group" ? currentUserId : null,
      createdBy: currentUserId,
    });

    // Populate participant info for both MongoDB response and Firestore
    const populatedConversation = await Conversation.findById(conversation._id)
      .populate("participants", "username name profilePicture status")
      .lean();

    // Build participantDetails map for Firestore
    const participantDetails = {};
    for (const p of populatedConversation.participants) {
      participantDetails[p._id.toString()] = {
        name: p.name,
        username: p.username,
        profilePicture: p.profilePicture || null,
      };
    }

    // Create in Firestore with participant details
    await firestoreService.createConversation(firestoreId, {
      participants: participants.map((p) => p.toString()),
      participantDetails,
      type,
      groupName: type === "group" ? groupName.trim() : null,
    });

    console.log("> Conversation created:", conversation._id);
    return sendResponse(res, 201, "Conversation created", {
      conversationId: conversation._id,
      firestoreId: conversation.firestoreId,
      type: conversation.type,
      groupName: conversation.groupName,
      participants: populatedConversation.participants.map(formatUser),
      isExisting: false,
    }, null);
  } catch (error) {
    console.log("> Create conversation error:", error.message);
    return sendResponse(res, 500, "Failed to create conversation", null, error.message);
  }
};

/**
 * @route GET /api/conversations
 * @description Get user's conversations
 * @access Private (User)
 *
 * @query limit - Max results (default 50)
 * @query skip - Pagination offset (default 0)
 *
 * @responseBody Success (200)
 * {
 *   "message": "Conversations fetched",
 *   "data": {
 *     "conversations": [...],
 *     "count": 10
 *   },
 *   "error": null
 * }
 */
export const getConversations = async (req, res) => {
  console.log("> Get conversations request");

  try {
    const currentUserId = req.userDoc._id;
    const { limit = 50, skip = 0 } = req.query;

    const conversations = await Conversation.find({
      participants: currentUserId,
      isActive: true,
    })
      .populate("participants", "username name profilePicture status")
      .populate("createdBy", "username name")
      .sort({ updatedAt: -1 })
      .limit(parseInt(limit))
      .skip(parseInt(skip))
      .lean();

    // Format usernames with @
    const formattedConversations = conversations.map((conv) => ({
      ...conv,
      participants: conv.participants.map(formatUser),
      createdBy: formatUser(conv.createdBy),
    }));

    console.log(`> Found ${formattedConversations.length} conversations`);
    return sendResponse(res, 200, "Conversations fetched", {
      conversations: formattedConversations,
      count: formattedConversations.length,
    }, null);
  } catch (error) {
    console.log("> Get conversations error:", error.message);
    return sendResponse(res, 500, "Failed to fetch conversations", null, error.message);
  }
};

/**
 * @route GET /api/conversations/:conversationId
 * @description Get a single conversation
 * @access Private (User)
 *
 * @responseBody Success (200)
 * {
 *   "message": "Conversation fetched",
 *   "data": { ... },
 *   "error": null
 * }
 */
export const getConversation = async (req, res) => {
  console.log("> Get conversation request");
  console.log("> Params:", req.params);

  try {
    const currentUserId = req.userDoc._id;
    const { conversationId } = req.params;

    const conversation = await Conversation.findOne({
      _id: conversationId,
      participants: currentUserId,
      isActive: true,
    })
      .populate("participants", "username name profilePicture status")
      .populate("createdBy", "username name")
      .populate("groupAdmin", "username name")
      .lean();

    if (!conversation) {
      return sendResponse(res, 404, "Conversation not found", null, "Conversation not found");
    }

    // Format usernames
    const formattedConversation = {
      ...conversation,
      participants: conversation.participants.map(formatUser),
      createdBy: formatUser(conversation.createdBy),
      groupAdmin: formatUser(conversation.groupAdmin),
    };

    console.log("> Conversation fetched:", conversationId);
    return sendResponse(res, 200, "Conversation fetched", formattedConversation, null);
  } catch (error) {
    console.log("> Get conversation error:", error.message);
    return sendResponse(res, 500, "Failed to fetch conversation", null, error.message);
  }
};

/**
 * @route PUT /api/conversations/:conversationId
 * @description Update group conversation (name, avatar)
 * @access Private (User - Group Admin only)
 *
 * @requestBody
 * {
 *   "groupName": "New Group Name",
 *   "groupAvatar": "https://example.com/avatar.jpg"
 * }
 *
 * @responseBody Success (200)
 * {
 *   "message": "Conversation updated",
 *   "data": {
 *     "conversationId": "507f1f77bcf86cd799439011",
 *     "groupName": "New Group Name",
 *     "groupAvatar": "https://example.com/avatar.jpg"
 *   },
 *   "error": null
 * }
 *
 * @responseBody Error (403)
 * { "message": "Forbidden", "data": null, "error": "Only group admin can update the group" }
 */
export const updateConversation = async (req, res) => {
  console.log("> Update conversation request");
  console.log("> Params:", req.params);
  console.log("> Body:", req.body);

  try {
    const currentUserId = req.userDoc._id;
    const { conversationId } = req.params;
    const { groupName, groupAvatar } = req.body;

    const conversation = await Conversation.findOne({
      _id: conversationId,
      participants: currentUserId,
      isActive: true,
    });

    if (!conversation) {
      return sendResponse(res, 404, "Conversation not found", null, "Conversation not found");
    }

    if (conversation.type !== "group") {
      return sendResponse(res, 400, "Invalid request", null, "Only group conversations can be updated");
    }

    // Only group admin can update
    if (conversation.groupAdmin.toString() !== currentUserId.toString()) {
      return sendResponse(res, 403, "Forbidden", null, "Only group admin can update the group");
    }

    // Update MongoDB
    if (groupName !== undefined) conversation.groupName = groupName.trim();
    if (groupAvatar !== undefined) conversation.groupAvatar = groupAvatar;
    await conversation.save();

    // Update Firestore
    await firestoreService.updateGroupDetails(conversation.firestoreId, {
      groupName: conversation.groupName,
    });

    console.log("> Conversation updated:", conversationId);
    return sendResponse(res, 200, "Conversation updated", {
      conversationId: conversation._id,
      groupName: conversation.groupName,
      groupAvatar: conversation.groupAvatar,
    }, null);
  } catch (error) {
    console.log("> Update conversation error:", error.message);
    return sendResponse(res, 500, "Failed to update conversation", null, error.message);
  }
};

/**
 * @route DELETE /api/conversations/:conversationId
 * @description Leave/delete a conversation
 * @access Private (User)
 *
 * For direct chats: Deactivates conversation
 * For groups: Removes user from participants
 *
 * @responseBody Success (200) - Direct chat
 * { "message": "Conversation deleted", "data": null, "error": null }
 *
 * @responseBody Success (200) - Group chat
 * { "message": "Left group", "data": null, "error": null }
 *
 * @responseBody Error (404)
 * { "message": "Conversation not found", "data": null, "error": "Conversation not found" }
 */
export const deleteConversation = async (req, res) => {
  console.log("> Delete conversation request");
  console.log("> Params:", req.params);

  try {
    const currentUserId = req.userDoc._id;
    const { conversationId } = req.params;

    const conversation = await Conversation.findOne({
      _id: conversationId,
      participants: currentUserId,
      isActive: true,
    });

    if (!conversation) {
      return sendResponse(res, 404, "Conversation not found", null, "Conversation not found");
    }

    if (conversation.type === "direct") {
      // For direct chats, mark as inactive
      conversation.isActive = false;
      await conversation.save();
      await firestoreService.deleteConversation(conversation.firestoreId);

      console.log("> Direct conversation deactivated:", conversationId);
      return sendResponse(res, 200, "Conversation deleted", null, null);
    } else {
      // For groups, remove user from participants
      conversation.participants = conversation.participants.filter(
        (p) => p.toString() !== currentUserId.toString()
      );

      // If group admin leaves, assign new admin
      if (conversation.groupAdmin.toString() === currentUserId.toString()) {
        if (conversation.participants.length > 0) {
          conversation.groupAdmin = conversation.participants[0];
        } else {
          // No participants left, deactivate group
          conversation.isActive = false;
        }
      }

      await conversation.save();
      await firestoreService.removeParticipant(conversation.firestoreId, currentUserId.toString());

      console.log("> User left group:", conversationId);
      return sendResponse(res, 200, "Left group", null, null);
    }
  } catch (error) {
    console.log("> Delete conversation error:", error.message);
    return sendResponse(res, 500, "Failed to delete conversation", null, error.message);
  }
};

/**
 * @route POST /api/conversations/:conversationId/participants
 * @description Add participant to group conversation
 * @access Private (User - Group Admin only)
 *
 * @requestBody
 * { "userId": "507f1f77bcf86cd799439011" }
 *
 * @responseBody Success (200)
 * {
 *   "message": "Participant added",
 *   "data": {
 *     "userId": "507f1f77bcf86cd799439011",
 *     "conversationId": "507f1f77bcf86cd799439012"
 *   },
 *   "error": null
 * }
 *
 * @responseBody Error (403)
 * { "message": "Forbidden", "data": null, "error": "Only group admin can add participants" }
 */
export const addParticipant = async (req, res) => {
  console.log("> Add participant request");
  console.log("> Params:", req.params);
  console.log("> Body:", req.body);

  try {
    const currentUserId = req.userDoc._id;
    const { conversationId } = req.params;
    const { userId } = req.body;

    if (!userId) {
      return sendResponse(res, 400, "Invalid request", null, "userId is required");
    }

    const conversation = await Conversation.findOne({
      _id: conversationId,
      participants: currentUserId,
      isActive: true,
    });

    if (!conversation) {
      return sendResponse(res, 404, "Conversation not found", null, "Conversation not found");
    }

    if (conversation.type !== "group") {
      return sendResponse(res, 400, "Invalid request", null, "Can only add participants to group conversations");
    }

    // Only group admin can add participants
    if (conversation.groupAdmin.toString() !== currentUserId.toString()) {
      return sendResponse(res, 403, "Forbidden", null, "Only group admin can add participants");
    }

    // Check if user exists
    const user = await User.findOne({ _id: userId, isDeleted: false });
    if (!user) {
      return sendResponse(res, 404, "User not found", null, "User not found");
    }

    // Check if already a participant
    if (conversation.participants.some((p) => p.toString() === userId)) {
      return sendResponse(res, 400, "Invalid request", null, "User is already a participant");
    }

    // Check if blocked
    const blocked = await isBlocked(currentUserId.toString(), userId);
    if (blocked) {
      return sendResponse(res, 403, "Cannot add user", null, "Cannot add this user to the group");
    }

    // Add to MongoDB
    conversation.participants.push(userId);
    await conversation.save();

    // Add to Firestore with user details
    const userDetails = {
      name: user.name,
      username: user.username,
      profilePicture: user.profilePicture || null,
    };
    await firestoreService.addParticipant(conversation.firestoreId, userId, userDetails);

    console.log("> Participant added:", userId);
    return sendResponse(res, 200, "Participant added", {
      userId,
      conversationId: conversation._id,
    }, null);
  } catch (error) {
    console.log("> Add participant error:", error.message);
    return sendResponse(res, 500, "Failed to add participant", null, error.message);
  }
};

/**
 * @route DELETE /api/conversations/:conversationId/participants/:userId
 * @description Remove participant from group conversation
 * @access Private (User - Group Admin only)
 *
 * @responseBody Success (200)
 * { "message": "Participant removed", "data": null, "error": null }
 *
 * @responseBody Error (403)
 * { "message": "Forbidden", "data": null, "error": "Only group admin can remove participants" }
 *
 * @responseBody Error (400)
 * { "message": "Invalid request", "data": null, "error": "User is not a participant" }
 */
export const removeParticipant = async (req, res) => {
  console.log("> Remove participant request");
  console.log("> Params:", req.params);

  try {
    const currentUserId = req.userDoc._id;
    const { conversationId, userId } = req.params;

    const conversation = await Conversation.findOne({
      _id: conversationId,
      participants: currentUserId,
      isActive: true,
    });

    if (!conversation) {
      return sendResponse(res, 404, "Conversation not found", null, "Conversation not found");
    }

    if (conversation.type !== "group") {
      return sendResponse(res, 400, "Invalid request", null, "Can only remove participants from group conversations");
    }

    // Only group admin can remove participants
    if (conversation.groupAdmin.toString() !== currentUserId.toString()) {
      return sendResponse(res, 403, "Forbidden", null, "Only group admin can remove participants");
    }

    // Cannot remove yourself (use leave instead)
    if (userId === currentUserId.toString()) {
      return sendResponse(res, 400, "Invalid request", null, "Use DELETE /conversations/:id to leave the group");
    }

    // Check if user is a participant
    if (!conversation.participants.some((p) => p.toString() === userId)) {
      return sendResponse(res, 400, "Invalid request", null, "User is not a participant");
    }

    // Remove from MongoDB
    conversation.participants = conversation.participants.filter(
      (p) => p.toString() !== userId
    );
    await conversation.save();

    // Remove from Firestore
    await firestoreService.removeParticipant(conversation.firestoreId, userId);

    console.log("> Participant removed:", userId);
    return sendResponse(res, 200, "Participant removed", null, null);
  } catch (error) {
    console.log("> Remove participant error:", error.message);
    return sendResponse(res, 500, "Failed to remove participant", null, error.message);
  }
};
