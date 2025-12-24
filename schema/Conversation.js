import mongoose from "mongoose";

/**
 * Conversation Schema
 * Stores conversation metadata in MongoDB
 * Syncs with Firestore for real-time messaging
 */
const conversationSchema = new mongoose.Schema(
  {
    firestoreId: {
      type: String,
      required: true,
      unique: true,
    },
    participants: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
      },
    ],
    type: {
      type: String,
      enum: ["direct", "group"],
      default: "direct",
    },
    groupName: {
      type: String,
      maxlength: 100,
      default: null,
    },
    groupAvatar: {
      type: String,
      default: null,
    },
    groupAdmin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

// Index for finding user's conversations
conversationSchema.index({ participants: 1 });
conversationSchema.index({ firestoreId: 1 });
conversationSchema.index({ type: 1, participants: 1 });

/**
 * Find existing direct conversation between two users
 * @param {ObjectId} userA - First user ID
 * @param {ObjectId} userB - Second user ID
 * @returns {Promise<Conversation|null>}
 */
conversationSchema.statics.findDirectConversation = async function (userA, userB) {
  return this.findOne({
    type: "direct",
    isActive: true,
    participants: { $all: [userA, userB], $size: 2 },
  });
};

const Conversation = mongoose.model("Conversation", conversationSchema);

export default Conversation;
