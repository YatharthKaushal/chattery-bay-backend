import { firebaseAdmin } from "../config/firebase.config.js";

/**
 * Generate Firebase custom token for user authentication
 * @param {string} userId - User's MongoDB ObjectId as string
 * @returns {Promise<string>} Firebase custom token
 */
export const generateFirebaseToken = async (userId) => {
  try {
    const firebaseToken = await firebaseAdmin.auth().createCustomToken(userId);
    console.log("> Firebase token generated for:", userId);
    return firebaseToken;
  } catch (error) {
    console.log("> Firebase token generation failed:", error.message);
    throw error;
  }
};
