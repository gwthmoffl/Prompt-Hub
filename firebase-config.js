/**
 * Firebase configuration for PromptHub
 *
 * To connect to Firebase:
 * 1. Create a project at https://console.firebase.google.com
 * 2. Enable Firestore Database and Authentication (Email/Password)
 * 3. Copy your config from Project Settings > General > Your apps
 * 4. Paste values below. Leave apiKey empty to use localStorage only.
 *
 * Firestore rules (Firestore Console > Rules):
 *   rules_version = '2';
 *   service cloud.firestore {
 *     match /databases/{database}/documents {
 *       match /prompts/{docId} {
 *         allow read: if true;
 *         allow write: if request.auth != null;
 *       }
 *     }
 *   }
 */
window.FIREBASE_CONFIG = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  storageBucket: '',
  messagingSenderId: '',
  appId: ''
};
