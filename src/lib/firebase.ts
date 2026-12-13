import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { isLikelyNetworkError, reportConnectivityFailure, reportConnectivitySuccess } from './connectivity';
import { validateClientEnvironmentConfig, validateFirebaseAppletConfig } from './envConfig';

const firebaseConfigValidation = validateFirebaseAppletConfig(firebaseConfig);
if (!firebaseConfigValidation.valid) {
  throw new Error(
    `Invalid Firebase client configuration: ${firebaseConfigValidation.errors.join(' ')}`
  );
}

export const clientEnvironmentValidation = validateClientEnvironmentConfig(
  undefined,
  firebaseConfig
);

if (clientEnvironmentValidation.errors.length > 0) {
  console.warn(
    '[SmartCare Config Validation]',
    clientEnvironmentValidation.errors.join(' | ')
  );
}

const app = initializeApp(firebaseConfig);

/* CRITICAL: The app will break without specifying firestoreDatabaseId */
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export async function testConnection(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    reportConnectivityFailure(new Error('the client is offline'));
    return false;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    reportConnectivitySuccess();
    return true;
  } catch (error) {
    if (isLikelyNetworkError(error)) {
      console.warn('Firebase Firestore: client is offline or network restricted.');
      reportConnectivityFailure(error);
      return false;
    }
    // Permission/missing-doc responses still prove the Firestore backend responded over HTTPS
    reportConnectivitySuccess();
    return true;
  }
}
