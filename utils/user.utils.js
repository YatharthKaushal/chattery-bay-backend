import Friends from "../schema/Friends.js";

/**
 * Format username with @ prefix for display
 * @param {string} username - Raw username
 * @returns {string} Username with @ prefix
 */
export const formatUsername = (username) => `@${username}`;

/**
 * Format user object with @ prefix on username
 * @param {Object} user - User object with username field
 * @returns {Object} User object with formatted username
 */
export const formatUser = (user) => {
  if (!user) return null;
  return {
    ...user,
    username: formatUsername(user.username),
  };
};

/**
 * Check if either user has blocked the other
 * @param {string} userIdA - First user ID
 * @param {string} userIdB - Second user ID
 * @returns {Promise<boolean>} True if either user blocked the other
 */
export const isBlocked = async (userIdA, userIdB) => {
  // Check if userA blocked userB
  const userAFriendsDoc = await Friends.findOne({ userId: userIdA });
  if (userAFriendsDoc?.blockList.some((e) => e.userId.toString() === userIdB.toString())) {
    return true;
  }

  // Check if userB blocked userA
  const userBFriendsDoc = await Friends.findOne({ userId: userIdB });
  if (userBFriendsDoc?.blockList.some((e) => e.userId.toString() === userIdA.toString())) {
    return true;
  }

  return false;
};
