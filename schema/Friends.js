import mongoose from "mongoose";

/**
 * Friend request/list entry schema
 */
const friendEntrySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    addedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const friendsSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    friendRequests: {
      type: [friendEntrySchema],
      default: [],
    },
    friendList: {
      type: [friendEntrySchema],
      default: [],
    },
    blockList: {
      type: [friendEntrySchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

// Indexes
friendsSchema.index({ userId: 1 });
friendsSchema.index({ "friendList.userId": 1 });
friendsSchema.index({ "friendRequests.userId": 1 });
friendsSchema.index({ "blockList.userId": 1 });

const Friends = mongoose.model("Friends", friendsSchema);

export default Friends;
