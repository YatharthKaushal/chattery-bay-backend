# Chattery Bay - Development Roadmap

## Current Implementation Status

### Backend (Node.js + Express + MongoDB)

**Completed:**
- Express server with CORS, JSON parsing, request logging
- MongoDB connection via Mongoose
- User authentication (register, login, refresh, logout)
- Admin authentication with attribute-based access control
- JWT access token (15m) + refresh token (7d) strategy
- Firebase custom token generation (returned on login/register/refresh)
- User profile management (bio, status, profile picture)
- FCM device token storage (deviceType, deviceToken fields)
- Friends system (requests, accept, reject, cancel, remove, block, unblock)
- User search with relationship status
- File upload to Cloudinary (single/multiple)
- Soft delete support for users and admins
- Joi validation middleware
- Instagram-style username handling (@prefix)

**Schemas:**
- User (username, password, name, profilePicture, bio, status, deviceType, deviceToken, refreshToken, isDeleted)
- Admin (username, password, name, access[], refreshToken, isDeleted, createdBy)
- Friends (userId, friendRequests[], friendList[], blockList[])

### Frontend (React Native - Already Integrated)

**Completed:**
- Login/Logout/Register with backend
- User search
- Add friend functionality

---

## What Needs To Be Developed

### Phase 1: Backend - Conversation Management

**New Schema: Conversation Metadata (MongoDB)**

Purpose: Track conversation metadata for backend control while Firestore handles real-time messages.

```
schema/Conversation.js
- conversationId (String, unique - matches Firestore doc ID)
- participants (Array of userId refs)
- type (enum: "direct", "group")
- groupName (String, optional - for group chats)
- groupAdmin (userId ref, optional)
- createdBy (userId ref)
- createdAt
- isActive (Boolean, default true)
```

**New Endpoints:**

```
POST /api/conversations
- Create new conversation
- Check if direct conversation already exists between participants
- Create Firestore document with same ID
- Return conversationId

GET /api/conversations
- List user's conversations (from MongoDB metadata)
- Include participant details (populated)

GET /api/conversations/:conversationId
- Get single conversation details
- Verify user is participant

DELETE /api/conversations/:conversationId
- Soft delete / leave conversation
- For groups: remove user from participants
- For direct: mark as inactive
```

**Why Backend Creates Conversations:**
- Prevents duplicate direct chats
- Enforces business rules (blocked users cannot start chats)
- Maintains data integrity
- MongoDB remains source of truth for user relationships

---

### Phase 2: Backend - Firestore Integration

**New Service: firestore.service.js**

```javascript
// Initialize Firestore via Admin SDK
// Create conversation document in Firestore
// Delete/update conversation in Firestore
// Moderation: delete messages, ban users from conversations
```

**Firestore Data Structure (created by backend):**

```
conversations/{conversationId}
  - participants: [userId1, userId2]
  - type: "direct" | "group"
  - createdAt: timestamp
  - lastMessage: { text, senderId, createdAt }
  - lastMessageAt: timestamp

conversations/{conversationId}/messages/{messageId}
  - senderId: string
  - text: string
  - type: "text" | "image" | "file"
  - mediaUrl: string (optional)
  - createdAt: timestamp
  - deliveredTo: [userId]
  - readBy: [userId]
  - deleted: boolean
```

**Firestore Security Rules:**

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /conversations/{conversationId} {
      allow read, write: if request.auth != null &&
        request.auth.uid in resource.data.participants;

      match /messages/{messageId} {
        allow read, write: if request.auth != null &&
          request.auth.uid in get(/databases/$(database)/documents/conversations/$(conversationId)).data.participants;
      }
    }
  }
}
```

---

### Phase 3: Backend - Push Notifications

**New Service: notification.service.js**

```javascript
// Send push notification via FCM
// Batch notifications for multiple recipients
// Handle notification payload formatting
```

**New Endpoints:**

```
POST /api/notifications/send (internal/admin use)
- Send push to specific user(s)
- Used by Cloud Functions or backend triggers

PUT /api/auth/user/notification-settings
- Enable/disable notifications
- Mute specific conversations
```

**Integration Points:**
- Cloud Function triggers on Firestore message write
- OR backend webhook from client after message send
- Fetch recipient's FCM token from MongoDB
- Send via firebase-admin messaging

---

### Phase 4: Backend - Moderation

**New Endpoints:**

```
DELETE /api/admin/messages/:messageId
- Soft delete message in Firestore (set deleted: true)
- Requires manage_content access

POST /api/admin/users/:userId/ban
- Ban user from platform
- Invalidate all sessions
- Requires manage_users access

GET /api/admin/conversations
- List all conversations for moderation
- Requires manage_content access

GET /api/admin/conversations/:conversationId/messages
- Fetch message history for review
- Requires manage_content access
```

---

### Phase 5: Frontend - Firebase Setup

**Required Packages:**
```
npm install @react-native-firebase/app
npm install @react-native-firebase/firestore
npm install @react-native-firebase/messaging
npm install @react-native-firebase/auth
```

**Platform Setup:**
- iOS: GoogleService-Info.plist in ios/ChattersBay/
- Android: google-services.json in android/app/
- iOS: Enable Push Notifications + Background Modes in Xcode
- Android: Configure FCM in AndroidManifest.xml

---

### Phase 6: Frontend - Authentication Flow

**After Backend Login:**

```javascript
// 1. Store tokens from backend response
const { accessToken, refreshToken, firebaseToken, user } = response.data;
await AsyncStorage.setItem('accessToken', accessToken);
await AsyncStorage.setItem('refreshToken', refreshToken);

// 2. Sign into Firebase with custom token
import auth from '@react-native-firebase/auth';
await auth().signInWithCustomToken(firebaseToken);

// 3. Now Firestore access is authorized
```

**On App Launch (if already logged in):**

```javascript
// Check if Firebase auth is still valid
const currentUser = auth().currentUser;
if (!currentUser) {
  // Call /refresh endpoint to get new firebaseToken
  // Sign in again with new token
}
```

**On Logout:**

```javascript
await auth().signOut(); // Firebase
await api.post('/auth/user/logout'); // Backend
await AsyncStorage.clear();
```

---

### Phase 7: Frontend - FCM Token Registration

**On App Start (after login):**

```javascript
import messaging from '@react-native-firebase/messaging';

// Request permission (iOS)
const authStatus = await messaging().requestPermission();

// Get FCM token
const fcmToken = await messaging().getToken();

// Send to backend
await api.put('/auth/user/device', {
  deviceType: Platform.OS === 'ios' ? 'IOS' : 'ANDROID',
  deviceToken: fcmToken
});

// Listen for token refresh
messaging().onTokenRefresh(async (newToken) => {
  await api.put('/auth/user/device', {
    deviceType: Platform.OS === 'ios' ? 'IOS' : 'ANDROID',
    deviceToken: newToken
  });
});
```

---

### Phase 8: Frontend - Conversation List

**Screen: ConversationsScreen**

```javascript
import firestore from '@react-native-firebase/firestore';

useEffect(() => {
  const userId = currentUser.uid;

  const unsubscribe = firestore()
    .collection('conversations')
    .where('participants', 'array-contains', userId)
    .orderBy('lastMessageAt', 'desc')
    .onSnapshot(snapshot => {
      const conversations = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setConversations(conversations);
    });

  return () => unsubscribe();
}, []);
```

**Display:**
- Show lastMessage preview
- Show other participant's name/avatar (fetch from backend or cache)
- Show unread indicator
- Tap to open ChatScreen

---

### Phase 9: Frontend - Chat Screen

**Screen: ChatScreen**

**Real-time Message Listener:**

```javascript
useEffect(() => {
  const unsubscribe = firestore()
    .collection('conversations')
    .doc(conversationId)
    .collection('messages')
    .orderBy('createdAt', 'asc')
    .onSnapshot(snapshot => {
      const messages = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setMessages(messages);
    });

  return () => unsubscribe();
}, [conversationId]);
```

**Send Message (Client writes directly to Firestore):**

```javascript
const sendMessage = async (text) => {
  const userId = auth().currentUser.uid;

  // Add message to Firestore
  await firestore()
    .collection('conversations')
    .doc(conversationId)
    .collection('messages')
    .add({
      senderId: userId,
      text,
      type: 'text',
      createdAt: firestore.FieldValue.serverTimestamp(),
      deliveredTo: [],
      readBy: [],
      deleted: false
    });

  // Update conversation's lastMessage
  await firestore()
    .collection('conversations')
    .doc(conversationId)
    .update({
      lastMessage: { text, senderId: userId },
      lastMessageAt: firestore.FieldValue.serverTimestamp()
    });
};
```

**Mark Messages as Read:**

```javascript
const markAsRead = async (messageId) => {
  const userId = auth().currentUser.uid;

  await firestore()
    .collection('conversations')
    .doc(conversationId)
    .collection('messages')
    .doc(messageId)
    .update({
      readBy: firestore.FieldValue.arrayUnion(userId)
    });
};
```

---

### Phase 10: Frontend - Start New Conversation

**Flow:**

1. User searches for another user (existing /api/users/search)
2. User taps "Message" button
3. Call backend to create conversation:

```javascript
const startConversation = async (otherUserId) => {
  // Backend checks if conversation exists, creates if not
  const response = await api.post('/conversations', {
    participantId: otherUserId
  });

  const { conversationId } = response.data;

  // Navigate to chat
  navigation.navigate('Chat', { conversationId });
};
```

---

### Phase 11: Frontend - Media Messages

**Send Image:**

```javascript
const sendImage = async (imageUri) => {
  // 1. Upload to Cloudinary via backend
  const formData = new FormData();
  formData.append('file', {
    uri: imageUri,
    type: 'image/jpeg',
    name: 'chat-image.jpg'
  });

  const uploadResponse = await api.post('/upload?folder=chat-media', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  });

  const { url } = uploadResponse.data.files[0];

  // 2. Send message with media URL
  await firestore()
    .collection('conversations')
    .doc(conversationId)
    .collection('messages')
    .add({
      senderId: auth().currentUser.uid,
      text: '',
      type: 'image',
      mediaUrl: url,
      createdAt: firestore.FieldValue.serverTimestamp(),
      deliveredTo: [],
      readBy: [],
      deleted: false
    });
};
```

---

### Phase 12: Push Notification Handling

**Foreground Notifications:**

```javascript
messaging().onMessage(async remoteMessage => {
  // Show in-app notification
  // Don't show if user is in the same conversation
});
```

**Background/Quit Notifications:**

```javascript
messaging().setBackgroundMessageHandler(async remoteMessage => {
  // Handle data, update badge count
});

messaging().onNotificationOpenedApp(remoteMessage => {
  // Navigate to conversation
  const { conversationId } = remoteMessage.data;
  navigation.navigate('Chat', { conversationId });
});
```

---

## Development Priority Order

### Immediate (Phase 1-3)
1. Conversation schema and endpoints (backend)
2. Firestore service for conversation creation (backend)
3. Deploy Firestore security rules

### Short-term (Phase 5-9)
4. Firebase packages installation (frontend)
5. Firebase sign-in with custom token flow (frontend)
6. FCM token registration (frontend)
7. Conversation list screen (frontend)
8. Chat screen with real-time messages (frontend)

### Medium-term (Phase 10-12)
9. Start new conversation flow (frontend)
10. Media message support (frontend)
11. Push notification handling (frontend)
12. Cloud Function for push on message (backend/Firebase)

### Later (Phase 4)
13. Admin moderation endpoints (backend)
14. Admin dashboard integration (web frontend)

---

## Data Flow Summary

```
USER ACTIONS              HANDLED BY              DATA STORE
---------------------------------------------------------------------------
Register/Login            Backend                 MongoDB + Firebase Auth
Search Users              Backend                 MongoDB
Add Friend                Backend                 MongoDB (Friends schema)
Create Conversation       Backend                 MongoDB + Firestore
Send Message              Client (Firestore)      Firestore
Receive Messages          Client (Firestore)      Firestore (real-time)
Read Receipts             Client (Firestore)      Firestore
Push Notifications        Backend/Cloud Function  FCM
Upload Media              Backend (Cloudinary)    Cloudinary
Moderation                Backend (Admin SDK)     Firestore + MongoDB
```

---

## Key Architecture Decisions

1. **MongoDB = Source of Truth for Users**
   - All user data, auth, relationships in MongoDB
   - Firestore only stores chat-related data

2. **Backend Creates Conversations**
   - Prevents duplicates
   - Enforces blocked user rules
   - Syncs Firestore document

3. **Client Writes Messages Directly**
   - Lowest latency
   - Firestore security rules protect writes
   - No backend bottleneck for messaging

4. **Firebase Custom Token Bridge**
   - Backend issues custom token on login
   - Client signs into Firebase with it
   - Same userId across MongoDB and Firebase

5. **Cloudinary for Media**
   - Already integrated
   - Upload via backend, store URL in message

---

## Files To Create

### Backend
- schema/Conversation.js
- src/conversations/conversations.controller.js
- src/conversations/conversations.route.js
- services/firestore.service.js
- services/notification.service.js

### Frontend (React Native)
- src/services/firebase.js (initialization)
- src/screens/ConversationsScreen.js
- src/screens/ChatScreen.js
- src/components/MessageBubble.js
- src/components/ChatInput.js
- src/hooks/useMessages.js
- src/hooks/useConversations.js

---

## Environment Variables Needed

### Backend (.env)
```
# Already configured
FIREBASE_ADMIN_* (all Firebase Admin SDK vars)

# May need to add
FCM_SERVER_KEY=your_fcm_server_key (optional, admin SDK handles this)
```

### Frontend
```
# Platform config files
ios/ChattersBay/GoogleService-Info.plist
android/app/google-services.json
```

---

## Estimated Scope

- Backend conversation endpoints: 4-6 hours
- Firestore service integration: 2-3 hours
- Frontend Firebase setup: 2-3 hours
- Conversation list screen: 3-4 hours
- Chat screen with messages: 6-8 hours
- Push notifications: 4-6 hours
- Media messages: 3-4 hours
- Testing and polish: 8-10 hours

Total: 32-44 hours of development work

---

## Next Immediate Steps

1. Create Conversation schema in MongoDB
2. Create POST /api/conversations endpoint
3. Create Firestore service to sync conversation documents
4. Test conversation creation flow
5. Set up Firebase packages in React Native
6. Implement signInWithCustomToken after login
7. Build ConversationsScreen with real-time listener
8. Build ChatScreen with message sending
