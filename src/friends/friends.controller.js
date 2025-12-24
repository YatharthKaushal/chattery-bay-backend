import Friends from "../../schema/Friends.js";
import User from "../../schema/User.js";
import { sendResponse } from "../../utils/response.utils.js";

/**
 * Get or create Friends document for a user
 * @param {string} userId - User ID
 * @returns {Promise<object>} Friends document
 */
const getOrCreateFriendsDoc = async (userId) => {
  let friendsDoc = await Friends.findOne({ userId });
  if (!friendsDoc) {
    friendsDoc = await Friends.create({ userId });
    console.log("> Created new Friends document for:", userId);
  }
  return friendsDoc;
};

/**
 * @route POST /api/friends/request/:userId
 * @description Send a friend request to another user
 * @access Private (User)
 *
 * @param userId - Target user ID (in URL params)
 *
 * @example Request
 * POST /api/friends/request/507f1f77bcf86cd799439011
 *
 * @responseBody Success (200)
 * { "message": "Friend request sent", "data": null, "error": null }
 *
 * @responseBody Error (400)
 * { "message": "Request failed", "data": null, "error": "Cannot send request to yourself" }
 *
 * @responseBody Error (404)
 * { "message": "User not found", "data": null, "error": "User not found" }
 */
export const sendFriendRequest = async (req, res) => {
  console.log("> Send friend request");
  console.log("> Params:", req.params);

  try {
    const senderId = req.userDoc._id;
    const { userId: targetId } = req.params;

    // Cannot send request to self
    if (senderId.toString() === targetId) {
      console.log("> Cannot send request to self");
      return sendResponse(res, 400, "Request failed", null, "Cannot send request to yourself");
    }

    // Check if target user exists
    const targetUser = await User.findOne({ _id: targetId, isDeleted: false });
    if (!targetUser) {
      console.log("> Target user not found:", targetId);
      return sendResponse(res, 404, "User not found", null, "User not found");
    }

    const senderDoc = await getOrCreateFriendsDoc(senderId);
    const targetDoc = await getOrCreateFriendsDoc(targetId);

    // Check if sender is blocked by target
    const isBlocked = targetDoc.blockList.some(
      (entry) => entry.userId.toString() === senderId.toString()
    );
    if (isBlocked) {
      console.log("> Sender is blocked by target");
      return sendResponse(res, 400, "Request failed", null, "Cannot send request to this user");
    }

    // Check if sender has blocked target
    const hasBlocked = senderDoc.blockList.some(
      (entry) => entry.userId.toString() === targetId
    );
    if (hasBlocked) {
      console.log("> Sender has blocked target");
      return sendResponse(res, 400, "Request failed", null, "Unblock user first to send request");
    }

    // Check if already friends
    const alreadyFriends = senderDoc.friendList.some(
      (entry) => entry.userId.toString() === targetId
    );
    if (alreadyFriends) {
      console.log("> Already friends");
      return sendResponse(res, 400, "Request failed", null, "Already friends");
    }

    // Check if request already sent
    const alreadySent = targetDoc.friendRequests.some(
      (entry) => entry.userId.toString() === senderId.toString()
    );
    if (alreadySent) {
      console.log("> Request already sent");
      return sendResponse(res, 400, "Request failed", null, "Friend request already sent");
    }

    // Check if target already sent a request to sender (auto-accept)
    const pendingFromTarget = senderDoc.friendRequests.some(
      (entry) => entry.userId.toString() === targetId
    );
    if (pendingFromTarget) {
      // Auto-accept: remove from requests, add to both friend lists
      senderDoc.friendRequests = senderDoc.friendRequests.filter(
        (entry) => entry.userId.toString() !== targetId
      );
      senderDoc.friendList.push({ userId: targetId });
      targetDoc.friendList.push({ userId: senderId });

      await senderDoc.save();
      await targetDoc.save();

      console.log("> Auto-accepted friend request");
      return sendResponse(res, 200, "Friend added", null, null);
    }

    // Add request to target's friendRequests
    targetDoc.friendRequests.push({ userId: senderId });
    await targetDoc.save();

    console.log("> Friend request sent");
    return sendResponse(res, 200, "Friend request sent", null, null);
  } catch (error) {
    console.log("> Send request error:", error.message);
    return sendResponse(res, 500, "Request failed", null, error.message);
  }
};

/**
 * @route POST /api/friends/accept/:userId
 * @description Accept a pending friend request
 * @access Private (User)
 *
 * @param userId - Requester's user ID (in URL params)
 *
 * @example Request
 * POST /api/friends/accept/507f1f77bcf86cd799439011
 *
 * @responseBody Success (200)
 * { "message": "Friend request accepted", "data": null, "error": null }
 *
 * @responseBody Error (404)
 * { "message": "Accept failed", "data": null, "error": "No pending request from this user" }
 */
export const acceptFriendRequest = async (req, res) => {
  console.log("> Accept friend request");
  console.log("> Params:", req.params);

  try {
    const userId = req.userDoc._id;
    const { userId: requesterId } = req.params;

    const userDoc = await getOrCreateFriendsDoc(userId);
    const requesterDoc = await getOrCreateFriendsDoc(requesterId);

    // Check if request exists
    const requestIndex = userDoc.friendRequests.findIndex(
      (entry) => entry.userId.toString() === requesterId
    );
    if (requestIndex === -1) {
      console.log("> No pending request from:", requesterId);
      return sendResponse(res, 404, "Accept failed", null, "No pending request from this user");
    }

    // Remove from requests, add to both friend lists
    userDoc.friendRequests.splice(requestIndex, 1);
    userDoc.friendList.push({ userId: requesterId });
    requesterDoc.friendList.push({ userId: userId });

    await userDoc.save();
    await requesterDoc.save();

    console.log("> Friend request accepted");
    return sendResponse(res, 200, "Friend request accepted", null, null);
  } catch (error) {
    console.log("> Accept request error:", error.message);
    return sendResponse(res, 500, "Accept failed", null, error.message);
  }
};

/**
 * @route POST /api/friends/reject/:userId
 * @description Reject a pending friend request
 * @access Private (User)
 *
 * @param userId - Requester's user ID (in URL params)
 *
 * @example Request
 * POST /api/friends/reject/507f1f77bcf86cd799439011
 *
 * @responseBody Success (200)
 * { "message": "Friend request rejected", "data": null, "error": null }
 *
 * @responseBody Error (404)
 * { "message": "Reject failed", "data": null, "error": "No pending request from this user" }
 */
export const rejectFriendRequest = async (req, res) => {
  console.log("> Reject friend request");
  console.log("> Params:", req.params);

  try {
    const userId = req.userDoc._id;
    const { userId: requesterId } = req.params;

    const userDoc = await getOrCreateFriendsDoc(userId);

    // Check if request exists
    const requestIndex = userDoc.friendRequests.findIndex(
      (entry) => entry.userId.toString() === requesterId
    );
    if (requestIndex === -1) {
      console.log("> No pending request from:", requesterId);
      return sendResponse(res, 404, "Reject failed", null, "No pending request from this user");
    }

    // Remove from requests
    userDoc.friendRequests.splice(requestIndex, 1);
    await userDoc.save();

    console.log("> Friend request rejected");
    return sendResponse(res, 200, "Friend request rejected", null, null);
  } catch (error) {
    console.log("> Reject request error:", error.message);
    return sendResponse(res, 500, "Reject failed", null, error.message);
  }
};

/**
 * @route DELETE /api/friends/cancel/:userId
 * @description Cancel a sent friend request
 * @access Private (User)
 *
 * @param userId - Target user ID (in URL params)
 *
 * @example Request
 * DELETE /api/friends/cancel/507f1f77bcf86cd799439011
 *
 * @responseBody Success (200)
 * { "message": "Friend request cancelled", "data": null, "error": null }
 *
 * @responseBody Error (404)
 * { "message": "Cancel failed", "data": null, "error": "No pending request to this user" }
 */
export const cancelFriendRequest = async (req, res) => {
  console.log("> Cancel friend request");
  console.log("> Params:", req.params);

  try {
    const senderId = req.userDoc._id;
    const { userId: targetId } = req.params;

    const targetDoc = await Friends.findOne({ userId: targetId });
    if (!targetDoc) {
      console.log("> No pending request to:", targetId);
      return sendResponse(res, 404, "Cancel failed", null, "No pending request to this user");
    }

    // Check if request exists in target's requests
    const requestIndex = targetDoc.friendRequests.findIndex(
      (entry) => entry.userId.toString() === senderId.toString()
    );
    if (requestIndex === -1) {
      console.log("> No pending request to:", targetId);
      return sendResponse(res, 404, "Cancel failed", null, "No pending request to this user");
    }

    // Remove from target's requests
    targetDoc.friendRequests.splice(requestIndex, 1);
    await targetDoc.save();

    console.log("> Friend request cancelled");
    return sendResponse(res, 200, "Friend request cancelled", null, null);
  } catch (error) {
    console.log("> Cancel request error:", error.message);
    return sendResponse(res, 500, "Cancel failed", null, error.message);
  }
};

/**
 * @route DELETE /api/friends/remove/:userId
 * @description Remove a friend (unfriend)
 * @access Private (User)
 *
 * @param userId - Friend's user ID (in URL params)
 *
 * @example Request
 * DELETE /api/friends/remove/507f1f77bcf86cd799439011
 *
 * @responseBody Success (200)
 * { "message": "Friend removed", "data": null, "error": null }
 *
 * @responseBody Error (404)
 * { "message": "Remove failed", "data": null, "error": "User is not in your friend list" }
 */
export const removeFriend = async (req, res) => {
  console.log("> Remove friend");
  console.log("> Params:", req.params);

  try {
    const userId = req.userDoc._id;
    const { userId: friendId } = req.params;

    const userDoc = await getOrCreateFriendsDoc(userId);
    const friendDoc = await Friends.findOne({ userId: friendId });

    // Check if in friend list
    const friendIndex = userDoc.friendList.findIndex(
      (entry) => entry.userId.toString() === friendId
    );
    if (friendIndex === -1) {
      console.log("> Not in friend list:", friendId);
      return sendResponse(res, 404, "Remove failed", null, "User is not in your friend list");
    }

    // Remove from both friend lists
    userDoc.friendList.splice(friendIndex, 1);
    await userDoc.save();

    if (friendDoc) {
      const reverseIndex = friendDoc.friendList.findIndex(
        (entry) => entry.userId.toString() === userId.toString()
      );
      if (reverseIndex !== -1) {
        friendDoc.friendList.splice(reverseIndex, 1);
        await friendDoc.save();
      }
    }

    console.log("> Friend removed");
    return sendResponse(res, 200, "Friend removed", null, null);
  } catch (error) {
    console.log("> Remove friend error:", error.message);
    return sendResponse(res, 500, "Remove failed", null, error.message);
  }
};

/**
 * @route POST /api/friends/block/:userId
 * @description Block a user
 * @access Private (User)
 *
 * @param userId - User ID to block (in URL params)
 *
 * @example Request
 * POST /api/friends/block/507f1f77bcf86cd799439011
 *
 * @responseBody Success (200)
 * { "message": "User blocked", "data": null, "error": null }
 *
 * @responseBody Error (400)
 * { "message": "Block failed", "data": null, "error": "Cannot block yourself" }
 */
export const blockUser = async (req, res) => {
  console.log("> Block user");
  console.log("> Params:", req.params);

  try {
    const userId = req.userDoc._id;
    const { userId: targetId } = req.params;

    if (userId.toString() === targetId) {
      console.log("> Cannot block self");
      return sendResponse(res, 400, "Block failed", null, "Cannot block yourself");
    }

    // Check if target exists
    const targetUser = await User.findOne({ _id: targetId, isDeleted: false });
    if (!targetUser) {
      console.log("> Target user not found:", targetId);
      return sendResponse(res, 404, "User not found", null, "User not found");
    }

    const userDoc = await getOrCreateFriendsDoc(userId);
    const targetDoc = await Friends.findOne({ userId: targetId });

    // Check if already blocked
    const alreadyBlocked = userDoc.blockList.some(
      (entry) => entry.userId.toString() === targetId
    );
    if (alreadyBlocked) {
      console.log("> User already blocked");
      return sendResponse(res, 400, "Block failed", null, "User already blocked");
    }

    // Remove from friend list if exists
    userDoc.friendList = userDoc.friendList.filter(
      (entry) => entry.userId.toString() !== targetId
    );

    // Remove from friend requests if exists
    userDoc.friendRequests = userDoc.friendRequests.filter(
      (entry) => entry.userId.toString() !== targetId
    );

    // Add to block list
    userDoc.blockList.push({ userId: targetId });
    await userDoc.save();

    // Remove user from target's friend list
    if (targetDoc) {
      targetDoc.friendList = targetDoc.friendList.filter(
        (entry) => entry.userId.toString() !== userId.toString()
      );
      targetDoc.friendRequests = targetDoc.friendRequests.filter(
        (entry) => entry.userId.toString() !== userId.toString()
      );
      await targetDoc.save();
    }

    console.log("> User blocked");
    return sendResponse(res, 200, "User blocked", null, null);
  } catch (error) {
    console.log("> Block user error:", error.message);
    return sendResponse(res, 500, "Block failed", null, error.message);
  }
};

/**
 * @route DELETE /api/friends/unblock/:userId
 * @description Unblock a user
 * @access Private (User)
 *
 * @param userId - User ID to unblock (in URL params)
 *
 * @example Request
 * DELETE /api/friends/unblock/507f1f77bcf86cd799439011
 *
 * @responseBody Success (200)
 * { "message": "User unblocked", "data": null, "error": null }
 *
 * @responseBody Error (404)
 * { "message": "Unblock failed", "data": null, "error": "User is not blocked" }
 */
export const unblockUser = async (req, res) => {
  console.log("> Unblock user");
  console.log("> Params:", req.params);

  try {
    const userId = req.userDoc._id;
    const { userId: targetId } = req.params;

    const userDoc = await getOrCreateFriendsDoc(userId);

    // Check if in block list
    const blockIndex = userDoc.blockList.findIndex(
      (entry) => entry.userId.toString() === targetId
    );
    if (blockIndex === -1) {
      console.log("> User not blocked:", targetId);
      return sendResponse(res, 404, "Unblock failed", null, "User is not blocked");
    }

    // Remove from block list
    userDoc.blockList.splice(blockIndex, 1);
    await userDoc.save();

    console.log("> User unblocked");
    return sendResponse(res, 200, "User unblocked", null, null);
  } catch (error) {
    console.log("> Unblock user error:", error.message);
    return sendResponse(res, 500, "Unblock failed", null, error.message);
  }
};

/**
 * @route GET /api/friends/list
 * @description Get current user's friend list
 * @access Private (User)
 *
 * @example Request
 * GET /api/friends/list
 *
 * @responseBody Success (200)
 * {
 *   "message": "Friends fetched",
 *   "data": {
 *     "friends": [
 *       { "userId": { "_id": "...", "username": "john", "name": "John", "profilePicture": "..." }, "addedAt": "..." }
 *     ],
 *     "count": 1
 *   },
 *   "error": null
 * }
 */
export const getFriendList = async (req, res) => {
  console.log("> Get friend list");

  try {
    const userId = req.userDoc._id;

    const userDoc = await Friends.findOne({ userId }).populate({
      path: "friendList.userId",
      select: "username name profilePicture bio status",
      match: { isDeleted: false },
    });

    const friends = userDoc?.friendList || [];
    const validFriends = friends.filter((entry) => entry.userId !== null);

    console.log(`> Found ${validFriends.length} friends`);
    return sendResponse(res, 200, "Friends fetched", {
      friends: validFriends,
      count: validFriends.length,
    }, null);
  } catch (error) {
    console.log("> Get friends error:", error.message);
    return sendResponse(res, 500, "Failed to fetch friends", null, error.message);
  }
};

/**
 * @route GET /api/friends/requests
 * @description Get pending friend requests (received)
 * @access Private (User)
 *
 * @example Request
 * GET /api/friends/requests
 *
 * @responseBody Success (200)
 * {
 *   "message": "Requests fetched",
 *   "data": {
 *     "requests": [
 *       { "userId": { "_id": "...", "username": "jane", "name": "Jane" }, "addedAt": "..." }
 *     ],
 *     "count": 1
 *   },
 *   "error": null
 * }
 */
export const getFriendRequests = async (req, res) => {
  console.log("> Get friend requests");

  try {
    const userId = req.userDoc._id;

    const userDoc = await Friends.findOne({ userId }).populate({
      path: "friendRequests.userId",
      select: "username name profilePicture bio status",
      match: { isDeleted: false },
    });

    const requests = userDoc?.friendRequests || [];
    const validRequests = requests.filter((entry) => entry.userId !== null);

    console.log(`> Found ${validRequests.length} pending requests`);
    return sendResponse(res, 200, "Requests fetched", {
      requests: validRequests,
      count: validRequests.length,
    }, null);
  } catch (error) {
    console.log("> Get requests error:", error.message);
    return sendResponse(res, 500, "Failed to fetch requests", null, error.message);
  }
};

/**
 * @route GET /api/friends/sent
 * @description Get sent friend requests (pending)
 * @access Private (User)
 *
 * @example Request
 * GET /api/friends/sent
 *
 * @responseBody Success (200)
 * {
 *   "message": "Sent requests fetched",
 *   "data": {
 *     "sent": [
 *       { "userId": { "_id": "...", "username": "bob", "name": "Bob" }, "addedAt": "..." }
 *     ],
 *     "count": 1
 *   },
 *   "error": null
 * }
 */
export const getSentRequests = async (req, res) => {
  console.log("> Get sent requests");

  try {
    const userId = req.userDoc._id;

    // Find all users who have this user in their friendRequests
    const docs = await Friends.find({
      "friendRequests.userId": userId,
    }).populate({
      path: "userId",
      select: "username name profilePicture bio status",
      match: { isDeleted: false },
    });

    const sent = docs
      .filter((doc) => doc.userId !== null)
      .map((doc) => {
        const request = doc.friendRequests.find(
          (entry) => entry.userId.toString() === userId.toString()
        );
        return {
          userId: doc.userId,
          addedAt: request?.addedAt || doc.createdAt,
        };
      });

    console.log(`> Found ${sent.length} sent requests`);
    return sendResponse(res, 200, "Sent requests fetched", {
      sent,
      count: sent.length,
    }, null);
  } catch (error) {
    console.log("> Get sent requests error:", error.message);
    return sendResponse(res, 500, "Failed to fetch sent requests", null, error.message);
  }
};

/**
 * @route GET /api/friends/blocked
 * @description Get blocked users list
 * @access Private (User)
 *
 * @example Request
 * GET /api/friends/blocked
 *
 * @responseBody Success (200)
 * {
 *   "message": "Blocked users fetched",
 *   "data": {
 *     "blocked": [
 *       { "userId": { "_id": "...", "username": "spam", "name": "Spam" }, "addedAt": "..." }
 *     ],
 *     "count": 1
 *   },
 *   "error": null
 * }
 */
export const getBlockedUsers = async (req, res) => {
  console.log("> Get blocked users");

  try {
    const userId = req.userDoc._id;

    const userDoc = await Friends.findOne({ userId }).populate({
      path: "blockList.userId",
      select: "username name profilePicture",
      match: { isDeleted: false },
    });

    const blocked = userDoc?.blockList || [];
    const validBlocked = blocked.filter((entry) => entry.userId !== null);

    console.log(`> Found ${validBlocked.length} blocked users`);
    return sendResponse(res, 200, "Blocked users fetched", {
      blocked: validBlocked,
      count: validBlocked.length,
    }, null);
  } catch (error) {
    console.log("> Get blocked error:", error.message);
    return sendResponse(res, 500, "Failed to fetch blocked users", null, error.message);
  }
};
