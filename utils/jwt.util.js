import jwt from "jsonwebtoken";

const ACCESS_TOKEN_SECRET =
  process.env.JWT_ACCESS_SECRET || "access_secret_key";
const REFRESH_TOKEN_SECRET =
  process.env.JWT_REFRESH_SECRET || "refresh_secret_key";
const ACCESS_TOKEN_EXPIRY = process.env.JWT_ACCESS_EXPIRY || "15d";
const REFRESH_TOKEN_EXPIRY = process.env.JWT_REFRESH_EXPIRY || "70d";

/**
 * Generate access token (short-lived)
 * @param {object} payload - Token payload { id, username, role }
 * @returns {string} JWT access token
 */
export const generateAccessToken = (payload) => {
  const token = jwt.sign(payload, ACCESS_TOKEN_SECRET, {
    expiresIn: ACCESS_TOKEN_EXPIRY,
  });
  console.log(`> Access token generated for: ${payload.username}`);
  return token;
};

/**
 * Generate refresh token (long-lived)
 * @param {object} payload - Token payload { id, username, role }
 * @returns {string} JWT refresh token
 */
export const generateRefreshToken = (payload) => {
  const token = jwt.sign(payload, REFRESH_TOKEN_SECRET, {
    expiresIn: REFRESH_TOKEN_EXPIRY,
  });
  console.log(`> Refresh token generated for: ${payload.username}`);
  return token;
};

/**
 * Generate both access and refresh tokens
 * @param {object} payload - Token payload { id, username, role }
 * @returns {object} { accessToken, refreshToken }
 */
export const generateTokens = (payload) => {
  return {
    accessToken: generateAccessToken(payload),
    refreshToken: generateRefreshToken(payload),
  };
};

/**
 * Verify access token
 * @param {string} token - JWT access token
 * @returns {object|null} Decoded payload or null if invalid
 */
export const verifyAccessToken = (token) => {
  try {
    const decoded = jwt.verify(token, ACCESS_TOKEN_SECRET);
    return decoded;
  } catch (error) {
    console.log("> Access token verification failed:", error.message);
    return null;
  }
};

/**
 * Verify refresh token
 * @param {string} token - JWT refresh token
 * @returns {object|null} Decoded payload or null if invalid
 */
export const verifyRefreshToken = (token) => {
  try {
    const decoded = jwt.verify(token, REFRESH_TOKEN_SECRET);
    return decoded;
  } catch (error) {
    console.log("> Refresh token verification failed:", error.message);
    return null;
  }
};

export default {
  generateAccessToken,
  generateRefreshToken,
  generateTokens,
  verifyAccessToken,
  verifyRefreshToken,
};
