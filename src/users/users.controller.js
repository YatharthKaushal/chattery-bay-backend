import User from "../../schema/User.js";
import Friends from "../../schema/Friends.js";
import { sendResponse } from "../../utils/response.utils.js";
import { formatUsername } from "../../utils/user.utils.js";

/**
 * @route GET /api/users/search
 * @description Search for users by username or name
 * @access Private (User)
 *
 * @query q - Search query (username or name, @ prefix optional)
 * @query limit - Max results (default 20, max 50)
 * @query skip - Skip results for pagination (default 0)
 *
 * @example Request
 * GET /api/users/search?q=john&limit=10
 * GET /api/users/search?q=@johndoe
 *
 * @responseBody Success (200)
 * {
 *   "message": "Users found",
 *   "data": {
 *     "users": [
 *       {
 *         "_id": "507f1f77bcf86cd799439011",
 *         "username": "@johndoe",
 *         "name": "John Doe",
 *         "profilePicture": "https://...",
 *         "bio": "Hello",
 *         "status": "NORMIE",
 *         "isFriend": false,
 *         "isPending": false,
 *         "hasSentRequest": false
 *       }
 *     ],
 *     "count": 1
 *   },
 *   "error": null
 * }
 */
export const searchUsers = async (req, res) => {
  console.log("> Search users request");
  console.log("> Query:", req.query);

  try {
    const currentUserId = req.userDoc._id;
    const { q, limit, skip } = req.query;

    // Get current user's friends doc for filtering
    const friendsDoc = await Friends.findOne({ userId: currentUserId });
    const blockedIds = friendsDoc?.blockList.map((e) => e.userId.toString()) || [];
    const friendIds = friendsDoc?.friendList.map((e) => e.userId.toString()) || [];
    const pendingFromMe = []; // IDs where I sent request
    const pendingToMe = friendsDoc?.friendRequests.map((e) => e.userId.toString()) || [];

    // Find users who have pending requests from current user
    const sentRequests = await Friends.find({
      "friendRequests.userId": currentUserId,
    }).select("userId");
    sentRequests.forEach((doc) => pendingFromMe.push(doc.userId.toString()));

    // Find users blocked by them (who blocked current user)
    const blockedByOthers = await Friends.find({
      "blockList.userId": currentUserId,
    }).select("userId");
    const blockedByOthersIds = blockedByOthers.map((doc) => doc.userId.toString());

    // Build exclusion list
    const excludeIds = [
      currentUserId.toString(),
      ...blockedIds,
      ...blockedByOthersIds,
    ];

    // Search query - match username or name
    const searchRegex = new RegExp(q, "i");
    const users = await User.find({
      $and: [
        { _id: { $nin: excludeIds } },
        { isDeleted: false },
        {
          $or: [
            { username: searchRegex },
            { name: searchRegex },
          ],
        },
      ],
    })
      .select("username name profilePicture bio status")
      .limit(limit)
      .skip(skip)
      .lean();

    // Add relationship status and format username
    const usersWithStatus = users.map((user) => {
      const oderId = user._id.toString();
      return {
        ...user,
        username: formatUsername(user.username),
        isFriend: friendIds.includes(oderId),
        isPending: pendingToMe.includes(oderId), // They sent me request
        hasSentRequest: pendingFromMe.includes(oderId), // I sent them request
      };
    });

    console.log(`> Found ${usersWithStatus.length} users`);
    return sendResponse(res, 200, "Users found", {
      users: usersWithStatus,
      count: usersWithStatus.length,
    }, null);
  } catch (error) {
    console.log("> Search error:", error.message);
    return sendResponse(res, 500, "Search failed", null, error.message);
  }
};

/**
 * @route GET /api/users/:userId
 * @description Get a user's public profile
 * @access Private (User)
 *
 * @param userId - User ID
 *
 * @example Request
 * GET /api/users/507f1f77bcf86cd799439011
 *
 * @responseBody Success (200)
 * {
 *   "message": "User found",
 *   "data": {
 *     "_id": "507f1f77bcf86cd799439011",
 *     "username": "@johndoe",
 *     "name": "John Doe",
 *     "profilePicture": "https://...",
 *     "bio": "Hello",
 *     "status": "NORMIE",
 *     "isFriend": true,
 *     "isPending": false,
 *     "hasSentRequest": false,
 *     "isBlocked": false
 *   },
 *   "error": null
 * }
 *
 * @responseBody Error (404)
 * { "message": "User not found", "data": null, "error": "User not found" }
 */
export const getUserProfile = async (req, res) => {
  console.log("> Get user profile request");
  console.log("> Params:", req.params);

  try {
    const currentUserId = req.userDoc._id;
    const { userId } = req.params;

    // Cannot view own profile through this endpoint
    if (currentUserId.toString() === userId) {
      console.log("> Use /profile endpoint for own profile");
      return sendResponse(res, 400, "Invalid request", null, "Use /api/auth/user/profile for your own profile");
    }

    const user = await User.findOne({ _id: userId, isDeleted: false })
      .select("username name profilePicture bio status")
      .lean();

    if (!user) {
      console.log("> User not found:", userId);
      return sendResponse(res, 404, "User not found", null, "User not found");
    }

    // Check if blocked by target user
    const targetFriendsDoc = await Friends.findOne({ userId });
    const isBlockedByTarget = targetFriendsDoc?.blockList.some(
      (e) => e.userId.toString() === currentUserId.toString()
    );
    if (isBlockedByTarget) {
      console.log("> Blocked by target user");
      return sendResponse(res, 404, "User not found", null, "User not found");
    }

    // Get current user's friends doc
    const myFriendsDoc = await Friends.findOne({ userId: currentUserId });

    const isFriend = myFriendsDoc?.friendList.some(
      (e) => e.userId.toString() === userId
    ) || false;

    const isPending = myFriendsDoc?.friendRequests.some(
      (e) => e.userId.toString() === userId
    ) || false;

    const isBlocked = myFriendsDoc?.blockList.some(
      (e) => e.userId.toString() === userId
    ) || false;

    // Check if current user sent request to target
    const hasSentRequest = targetFriendsDoc?.friendRequests.some(
      (e) => e.userId.toString() === currentUserId.toString()
    ) || false;

    const userData = {
      ...user,
      username: formatUsername(user.username),
      isFriend,
      isPending,
      hasSentRequest,
      isBlocked,
    };

    console.log("> User profile fetched:", userId);
    return sendResponse(res, 200, "User found", userData, null);
  } catch (error) {
    console.log("> Get user profile error:", error.message);
    return sendResponse(res, 500, "Failed to fetch user", null, error.message);
  }
};
