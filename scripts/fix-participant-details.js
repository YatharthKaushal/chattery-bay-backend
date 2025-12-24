/**
 * One-time script to add participantDetails to existing Firestore conversations
 * Run with: node scripts/fix-participant-details.js
 */

import "dotenv/config";
import mongoose from "mongoose";
import { firebaseAdmin } from "../config/firebase.config.js";
import Conversation from "../schema/Conversation.js";
import "../schema/User.js"; // Register User model for populate()

const db = firebaseAdmin.firestore();

async function fixParticipantDetails() {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URL);
    console.log("Connected to MongoDB");

    // Get all active conversations from MongoDB
    const conversations = await Conversation.find({ isActive: true })
      .populate("participants", "username name profilePicture")
      .lean();

    console.log(`Found ${conversations.length} conversations to update`);

    for (const conv of conversations) {
      if (!conv.firestoreId) {
        console.log(`Skipping conversation ${conv._id} - no firestoreId`);
        continue;
      }

      // Build participantDetails map
      const participantDetails = {};
      for (const p of conv.participants) {
        participantDetails[p._id.toString()] = {
          name: p.name,
          username: p.username,
          profilePicture: p.profilePicture || null,
        };
      }

      // Update Firestore document
      const conversationRef = db.collection("conversations").doc(conv.firestoreId);
      const doc = await conversationRef.get();

      if (!doc.exists) {
        console.log(`Firestore doc not found for: ${conv.firestoreId}`);
        continue;
      }

      await conversationRef.update({ participantDetails });
      console.log(`Updated: ${conv.firestoreId}`);
    }

    console.log("Done!");
    process.exit(0);
  } catch (error) {
    console.error("Error:", error.message);
    process.exit(1);
  }
}

fixParticipantDetails();
