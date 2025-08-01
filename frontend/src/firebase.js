import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import firebaseConfig from './firebaseConfig';

// Initialize Firebase with the real configuration
const app = initializeApp(firebaseConfig);

// Initialize Firebase Auth only for now (disable Firestore temporarily)
const auth = getAuth(app);

console.log('🚀 Connected to Firebase Auth Services');

export { auth };
export default app;
