import { firebaseAdmin } from "../config/firebase.config.js";

const db = firebaseAdmin.firestore();

/**
 * Firestore Service
 * Handles Firestore operations for conversations and messages
 */

/**
 * Create a conversation document in Firestore
 * @param {string} conversationId - Unique conversation ID (matches MongoDB firestoreId)
 * @param {Object} data - Conversation data
 * @param {string[]} data.participants - Array of user IDs
 * @param {Object} data.participantDetails - Map of userId to user details
 * @param {string} data.type - "direct" or "group"
 * @param {string} [data.groupName] - Group name (for group chats)
 * @returns {Promise<string>} Firestore document ID
 */
export const createConversation = async (conversationId, data) => {
  console.log("> Creating Firestore conversation:", conversationId);

  const conversationRef = db.collection("conversations").doc(conversationId);

  await conversationRef.set({
    participants: data.participants,
    participantDetails: data.participantDetails || {},
    type: data.type,
    groupName: data.groupName || null,
    createdAt: firebaseAdmin.firestore.FieldValue.serverTimestamp(),
    lastMessage: null,
    lastMessageAt: null,
  });

  console.log("> Firestore conversation created:", conversationId);
  return conversationId;
};

/**
 * Update conversation's last message
 * @param {string} conversationId - Conversation ID
 * @param {Object} lastMessage - Last message data
 * @param {string} lastMessage.text - Message text
 * @param {string} lastMessage.senderId - Sender's user ID
 */
export const updateLastMessage = async (conversationId, lastMessage) => {
  console.log("> Updating last message for:", conversationId);

  const conversationRef = db.collection("conversations").doc(conversationId);

  await conversationRef.update({
    lastMessage: {
      text: lastMessage.text,
      senderId: lastMessage.senderId,
    },
    lastMessageAt: firebaseAdmin.firestore.FieldValue.serverTimestamp(),
  });
};

/**
 * Get conversation from Firestore
 * @param {string} conversationId - Conversation ID
 * @returns {Promise<Object|null>} Conversation data or null
 */
export const getConversation = async (conversationId) => {
  console.log("> Getting Firestore conversation:", conversationId);

  const conversationRef = db.collection("conversations").doc(conversationId);
  const doc = await conversationRef.get();

  if (!doc.exists) {
    return null;
  }

  return { id: doc.id, ...doc.data() };
};

/**
 * Delete conversation from Firestore (soft delete - mark inactive)
 * @param {string} conversationId - Conversation ID
 */
export const deleteConversation = async (conversationId) => {
  console.log("> Deleting Firestore conversation:", conversationId);

  const conversationRef = db.collection("conversations").doc(conversationId);

  await conversationRef.update({
    isActive: false,
    deletedAt: firebaseAdmin.firestore.FieldValue.serverTimestamp(),
  });
};

/**
 * Add participant to group conversation
 * @param {string} conversationId - Conversation ID
 * @param {string} userId - User ID to add
 * @param {Object} [userDetails] - User details to add
 */
export const addParticipant = async (conversationId, userId, userDetails = null) => {
  console.log("> Adding participant to conversation:", conversationId, userId);

  const conversationRef = db.collection("conversations").doc(conversationId);

  const updateData = {
    participants: firebaseAdmin.firestore.FieldValue.arrayUnion(userId),
  };

  if (userDetails) {
    updateData[`participantDetails.${userId}`] = userDetails;
  }

  await conversationRef.update(updateData);
};

/**
 * Update participant details in conversation
 * @param {string} conversationId - Conversation ID
 * @param {Object} participantDetails - Map of userId to user details
 */
export const updateParticipantDetails = async (conversationId, participantDetails) => {
  console.log("> Updating participant details for:", conversationId);

  const conversationRef = db.collection("conversations").doc(conversationId);

  await conversationRef.update({ participantDetails });
};

/**
 * Remove participant from group conversation
 * @param {string} conversationId - Conversation ID
 * @param {string} userId - User ID to remove
 */
export const removeParticipant = async (conversationId, userId) => {
  console.log("> Removing participant from conversation:", conversationId, userId);

  const conversationRef = db.collection("conversations").doc(conversationId);

  await conversationRef.update({
    participants: firebaseAdmin.firestore.FieldValue.arrayRemove(userId),
  });
};

/**
 * Update group details
 * @param {string} conversationId - Conversation ID
 * @param {Object} data - Group data to update
 * @param {string} [data.groupName] - New group name
 */
export const updateGroupDetails = async (conversationId, data) => {
  console.log("> Updating group details:", conversationId);

  const conversationRef = db.collection("conversations").doc(conversationId);

  const updateData = {};
  if (data.groupName !== undefined) updateData.groupName = data.groupName;

  await conversationRef.update(updateData);
};

/**
 * Delete a message (soft delete for moderation)
 * @param {string} conversationId - Conversation ID
 * @param {string} messageId - Message ID
 */
export const deleteMessage = async (conversationId, messageId) => {
  console.log("> Deleting message:", conversationId, messageId);

  const messageRef = db
    .collection("conversations")
    .doc(conversationId)
    .collection("messages")
    .doc(messageId);

  await messageRef.update({
    deleted: true,
    deletedAt: firebaseAdmin.firestore.FieldValue.serverTimestamp(),
  });
};

/**
 * Get messages for a conversation (for moderation/admin)
 * @param {string} conversationId - Conversation ID
 * @param {number} limit - Number of messages to fetch
 * @returns {Promise<Object[]>} Array of messages
 */
export const getMessages = async (conversationId, limit = 50) => {
  console.log("> Getting messages for:", conversationId);

  const messagesRef = db
    .collection("conversations")
    .doc(conversationId)
    .collection("messages")
    .orderBy("createdAt", "desc")
    .limit(limit);

  const snapshot = await messagesRef.get();

  const messages = [];
  snapshot.forEach((doc) => {
    messages.push({ id: doc.id, ...doc.data() });
  });

  return messages.reverse();
};

export default {
  createConversation,
  updateLastMessage,
  getConversation,
  deleteConversation,
  addParticipant,
  updateParticipantDetails,
  removeParticipant,
  updateGroupDetails,
  deleteMessage,
  getMessages,
};
