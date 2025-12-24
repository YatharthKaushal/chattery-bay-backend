import Joi from "joi";
import { sendResponse } from "../utils/response.utils.js";

/**
 * Custom Joi extension to strip @ from username
 * Usernames are stored without @ but displayed with @ (like Instagram)
 */
const usernameSchema = Joi.string()
  .min(3)
  .max(31) // 30 + 1 for potential @
  .required()
  .lowercase()
  .trim()
  .custom((value, helpers) => {
    // Strip @ prefix if present
    const cleaned = value.startsWith("@") ? value.slice(1) : value;
    // Validate alphanumeric and underscores only
    if (!/^[a-z0-9_]+$/.test(cleaned)) {
      return helpers.error("username.invalid");
    }
    if (cleaned.length < 3) {
      return helpers.error("username.min");
    }
    if (cleaned.length > 30) {
      return helpers.error("username.max");
    }
    return cleaned;
  })
  .messages({
    "username.invalid": "Username can only contain letters, numbers, and underscores",
    "username.min": "Username must be at least 3 characters",
    "username.max": "Username cannot exceed 30 characters",
  });

/**
 * Validation middleware factory using Joi
 * @param {Joi.Schema} schema - Joi validation schema
 * @param {string} property - Request property to validate (body, query, params)
 * @returns {Function} Express middleware
 */
export const validate = (schema, property = "body") => {
  return (req, res, next) => {
    const { error, value } = schema.validate(req[property], {
      abortEarly: false,
      stripUnknown: true,
    });

    if (error) {
      const errorMessages = error.details.map((detail) => detail.message).join(", ");
      console.log(`> Validation error: ${errorMessages}`);
      return sendResponse(res, 400, "Validation failed", null, errorMessages);
    }

    // req.query is read-only, so we need to mutate it in place
    if (property === "query") {
      Object.keys(req.query).forEach((key) => delete req.query[key]);
      Object.assign(req.query, value);
    } else {
      req[property] = value;
    }
    next();
  };
};

// Common validation schemas
export const schemas = {
  // Auth schemas
  register: Joi.object({
    username: usernameSchema,
    password: Joi.string().min(6).max(100).required(),
    name: Joi.string().max(100).required().trim(),
    profilePicture: Joi.string().uri().allow(null, "").optional(),
    bio: Joi.string().max(100).allow(null, "").optional(),
    status: Joi.string()
      .valid(
        "BANKAI",
        "DOMAIN",
        "ARCANE",
        "GOTHAM",
        "STARBOY",
        "UTOPIA",
        "OFFLINE",
        "GLITCH",
        "STOIC",
        "MAVERICK",
        "NORMIE"
      )
      .optional(),
  }),

  login: Joi.object({
    username: usernameSchema,
    password: Joi.string().required(),
    deviceType: Joi.string().valid("IOS", "ANDROID", "WEB").optional(),
    deviceToken: Joi.string().allow(null, "").optional(),
  }),

  refreshToken: Joi.object({
    refreshToken: Joi.string().required(),
  }),

  // Admin specific
  adminRegister: Joi.object({
    username: Joi.string().min(3).max(30).required().lowercase().trim(),
    password: Joi.string().min(6).max(100).required(),
    name: Joi.string().max(100).required().trim(),
    access: Joi.array()
      .items(
        Joi.string().valid(
          "manage_users",
          "manage_admins",
          "view_logs",
          "manage_content",
          "super_admin"
        )
      )
      .default([]),
  }),

  // Update profile
  updateProfile: Joi.object({
    name: Joi.string().max(100).trim().optional(),
    profilePicture: Joi.string().uri().allow(null, "").optional(),
    bio: Joi.string().max(100).allow(null, "").optional(),
    status: Joi.string()
      .valid(
        "BANKAI",
        "DOMAIN",
        "ARCANE",
        "GOTHAM",
        "STARBOY",
        "UTOPIA",
        "OFFLINE",
        "GLITCH",
        "STOIC",
        "MAVERICK",
        "NORMIE"
      )
      .optional(),
  }),

  // Update admin
  updateAdmin: Joi.object({
    name: Joi.string().max(100).trim().optional(),
    access: Joi.array()
      .items(
        Joi.string().valid(
          "manage_users",
          "manage_admins",
          "view_logs",
          "manage_content",
          "super_admin"
        )
      )
      .optional(),
  }),

  // Change password
  changePassword: Joi.object({
    currentPassword: Joi.string().required(),
    newPassword: Joi.string().min(6).max(100).required(),
  }),

  // Update device info (FCM)
  updateDevice: Joi.object({
    deviceType: Joi.string().valid("IOS", "ANDROID", "WEB").required(),
    deviceToken: Joi.string().required(),
  }),

  // Delete account
  deleteAccount: Joi.object({
    password: Joi.string().required(),
  }),

  // ID param
  idParam: Joi.object({
    id: Joi.string()
      .pattern(/^[0-9a-fA-F]{24}$/)
      .required()
      .messages({
        "string.pattern.base": "Invalid ID format",
      }),
  }),

  // User ID param (for routes using :userId)
  userIdParam: Joi.object({
    userId: Joi.string()
      .pattern(/^[0-9a-fA-F]{24}$/)
      .required()
      .messages({
        "string.pattern.base": "Invalid user ID format",
      }),
  }),

  // User search query
  searchQuery: Joi.object({
    q: Joi.string()
      .min(1)
      .max(31)
      .required()
      .trim()
      .custom((value) => {
        // Strip @ if present for search
        return value.startsWith("@") ? value.slice(1).toLowerCase() : value.toLowerCase();
      }),
    limit: Joi.number().integer().min(1).max(50).default(20),
    skip: Joi.number().integer().min(0).default(0),
  }),

  // Conversation schemas
  createConversation: Joi.object({
    // For direct chat
    participantId: Joi.string()
      .pattern(/^[0-9a-fA-F]{24}$/)
      .messages({ "string.pattern.base": "Invalid participant ID format" }),
    // For group chat
    participantIds: Joi.array().items(
      Joi.string()
        .pattern(/^[0-9a-fA-F]{24}$/)
        .messages({ "string.pattern.base": "Invalid participant ID format" })
    ),
    groupName: Joi.string().max(100).trim(),
  })
    .or("participantId", "participantIds")
    .messages({
      "object.missing": "Either participantId or participantIds is required",
    }),

  conversationIdParam: Joi.object({
    conversationId: Joi.string()
      .pattern(/^[0-9a-fA-F]{24}$/)
      .required()
      .messages({
        "string.pattern.base": "Invalid conversation ID format",
      }),
  }),

  conversationParticipantParams: Joi.object({
    conversationId: Joi.string()
      .pattern(/^[0-9a-fA-F]{24}$/)
      .required()
      .messages({
        "string.pattern.base": "Invalid conversation ID format",
      }),
    userId: Joi.string()
      .pattern(/^[0-9a-fA-F]{24}$/)
      .required()
      .messages({
        "string.pattern.base": "Invalid user ID format",
      }),
  }),

  conversationListQuery: Joi.object({
    limit: Joi.number().integer().min(1).max(100).default(50),
    skip: Joi.number().integer().min(0).default(0),
  }),

  updateConversation: Joi.object({
    groupName: Joi.string().max(100).trim().optional(),
    groupAvatar: Joi.string().uri().allow(null, "").optional(),
  }),

  addParticipant: Joi.object({
    userId: Joi.string()
      .pattern(/^[0-9a-fA-F]{24}$/)
      .required()
      .messages({
        "string.pattern.base": "Invalid user ID format",
      }),
  }),
};

export default validate;
