import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  onAuthStateChanged,
  onIdTokenChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut as fbSignOut,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  updateProfile,
  sendEmailVerification,
  reload,
  reauthenticateWithPopup,
  reauthenticateWithCredential,
  EmailAuthProvider,
  User as FirebaseUser,
} from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import {
  AuthUser,
  StaffRole,
  UserProfile,
  AccountStatus,
  AuditLog,
  PortalAccountType,
  PatientAccount,
} from '../types/clinic';
import { DEMO_USERS } from '../data/mockData';
import {
  syncUserProfileOnLogin,
  getStaffProfile,
  syncPatientAccountOnLogin,
  getPatientAccountFromFirestore,
  sanitizePublicRequestedRole,
  appendAuditLogInFirestore,
  PRIMARY_ADMIN_EMAIL,
  isVerifiedPrimaryAdminUser,
} from '../lib/firestore';
import { createAuditLogRecord } from '../lib/auditLogger';
import { purgeNonShellCachesOnLogout } from '../lib/connectivity';

export function isDemoSandboxEnabled(): boolean {
  return false;
}

export type SessionStatus = 'active' | 'expired' | 'reauth_required' | 'signed_out';
const PORTAL_INTENT_KEY = 'smartcare_portal_intent';

interface AuthContextType {
  currentUser: AuthUser | null;
  staffProfile: UserProfile | null;
  patientAccount: PatientAccount | null;
  accountType: PortalAccountType;
  firebaseUser: FirebaseUser | null;
  isAuthenticated: boolean;
  isAuthorized: boolean;
  isPending: boolean;
  isSuspended: boolean;
  isPatientSession: boolean;
  isPatientEmailVerified: boolean;
  isPatientActiveLinked: boolean;
  isDemoPatient: boolean;
  isDemoStaff: boolean;
  isDemoMode: boolean;
  isAuthLoading: boolean;
  authError: string | null;
  sessionStatus: SessionStatus;
  lastSensitiveReauthAt: number | null;
  pendingAuthAuditEvents: AuditLog[];
  consumeAuthAuditEvents: () => AuditLog[];
  loginWithGoogle: (requestedRole?: StaffRole) => Promise<boolean>;
  loginWithEmail: (email: string, pass: string) => Promise<boolean>;
  registerStaffRequest: (
    email: string,
    pass: string,
    displayName: string,
    requestedRole: StaffRole
  ) => Promise<boolean>;
  loginPatientWithEmail: (email: string, pass: string) => Promise<boolean>;
  registerPatientAccount: (
    email: string,
    pass: string,
    displayName: string
  ) => Promise<boolean>;
  loginPatientWithGoogle: () => Promise<boolean>;
  resendPatientVerificationEmail: () => Promise<void>;
  checkPatientEmailVerification: () => Promise<boolean>;
  sendPasswordReset: (email: string) => Promise<void>;
  loginAsDemo: (email: string, role?: StaffRole) => Promise<boolean>;
  loginAsDemoPatient: () => Promise<boolean>;
  logout: () => Promise<void>;
  switchUser: (userId: string) => boolean;
  refreshProfile: () => Promise<void>;
  refreshPatientAccount: () => Promise<void>;
  setRememberMePreference: (remember: boolean) => Promise<void>;
  reauthenticateSession: (password?: string) => Promise<boolean>;
  markSessionExpired: (reason?: string) => void;
  isFirebaseConfigured: boolean;
  demoUsers: AuthUser[];
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [staffProfile, setStaffProfile] = useState<UserProfile | null>(null);
  const [patientAccount, setPatientAccount] = useState<PatientAccount | null>(null);
  const [accountType, setAccountType] = useState<PortalAccountType>('staff');
  const [isDemoPatient, setIsDemoPatient] = useState<boolean>(false);
  const [isDemoStaff, setIsDemoStaff] = useState<boolean>(false);
  const isDemoPatientRef = useRef<boolean>(false);
  const isDemoStaffRef = useRef<boolean>(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [sessionStatus, setSessionStatus] = useState<SessionStatus>('signed_out');
  const [lastSensitiveReauthAt, setLastSensitiveReauthAt] = useState<number | null>(null);
  const [pendingAuthAuditEvents, setPendingAuthAuditEvents] = useState<AuditLog[]>([]);
  const auditQueueRef = useRef<AuditLog[]>([]);
  const isFirebaseConfigured = true;

  const setPortalIntent = (intent: PortalAccountType) => {
    try {
      localStorage.setItem(PORTAL_INTENT_KEY, intent);
    } catch {
      // ignore storage errors
    }
  };

  const getPortalIntent = (): PortalAccountType => {
    try {
      const val = localStorage.getItem(PORTAL_INTENT_KEY);
      return val === 'patient' ? 'patient' : 'staff';
    } catch {
      return 'staff';
    }
  };

  const enqueueAuthAudit = useCallback(
    (
      event: Parameters<typeof createAuditLogRecord>[0],
      persistToFirestore: boolean = false
    ) => {
      const record = createAuditLogRecord(event);
      auditQueueRef.current = [record, ...auditQueueRef.current].slice(0, 50);
      setPendingAuthAuditEvents(auditQueueRef.current);
      if (persistToFirestore && auth.currentUser) {
        appendAuditLogInFirestore(record).catch(() => {
          // Non-blocking audit persistence
        });
      }
    },
    []
  );

  const consumeAuthAuditEvents = useCallback((): AuditLog[] => {
    const items = [...auditQueueRef.current];
    if (items.length > 0) {
      auditQueueRef.current = [];
      setPendingAuthAuditEvents([]);
    }
    return items;
  }, []);

  const loadPatientPortalAccount = useCallback(
    async (fbUser: FirebaseUser, displayNameOverride?: string) => {
      setPortalIntent('patient');
      setAccountType('patient');
      isDemoPatientRef.current = false;
      isDemoStaffRef.current = false;
      setIsDemoPatient(false);
      setIsDemoStaff(false);
      setCurrentUser(null);
      setStaffProfile(null);
      try {
        const acct = await syncPatientAccountOnLogin(fbUser, displayNameOverride);
        setPatientAccount(acct);
        setSessionStatus('active');
        return acct;
      } catch (err) {
        setPatientAccount(null);
        setSessionStatus('signed_out');
        throw err;
      }
    },
    []
  );

  const loadProfile = useCallback(async (fbUser: FirebaseUser, requestedRole?: StaffRole) => {
    try {
      setPortalIntent('staff');
      setAccountType('staff');
      isDemoPatientRef.current = false;
      isDemoStaffRef.current = false;
      setIsDemoPatient(false);
      setIsDemoStaff(false);
      setPatientAccount(null);
      const profile = await syncUserProfileOnLogin(
        fbUser,
        sanitizePublicRequestedRole(requestedRole)
      );
      setStaffProfile(profile);

      const activeUser: AuthUser = {
        id: fbUser.uid,
        name: profile.name || fbUser.displayName || 'Staff User',
        email: profile.email || fbUser.email || '',
        role: profile.role,
        status: profile.status,
        avatarUrl: fbUser.photoURL || profile.photoURL,
        department: profile.department,
        clinicId: profile.clinicId,
        branchId: profile.branchId || 'branch-main',
        branchIds: profile.branchIds || (profile.branchId ? [profile.branchId] : ['branch-main']),
        labAuthorized: profile.labAuthorized,
        clinicalAuditorAuthorized: profile.clinicalAuditorAuthorized,
        itAuthorized: profile.itAuthorized,
        privacyAuthorized: profile.privacyAuthorized,
        recoveryAuthorized: profile.recoveryAuthorized,
        safetyOfficerAuthorized: profile.safetyOfficerAuthorized,
        occupationalHealthAuthorized: profile.occupationalHealthAuthorized,
        auditScopeBranchIds: profile.auditScopeBranchIds,
      };

      setCurrentUser(activeUser);
      setSessionStatus(profile.status === 'active' ? 'active' : 'signed_out');
      return profile;
    } catch (err) {
      console.warn('Failed to load staff profile:', err);
      const isPrimary = isVerifiedPrimaryAdminUser(fbUser);
      const fallback: AuthUser = {
        id: fbUser.uid,
        name: fbUser.displayName || fbUser.email?.split('@')[0] || 'Clinic Staff',
        email: fbUser.email || '',
        role: isPrimary ? 'Admin' : sanitizePublicRequestedRole(requestedRole),
        status: isPrimary ? 'active' : 'pending',
        avatarUrl: fbUser.photoURL || undefined,
        department: 'Pending Verification',
        clinicId: 'smartcare-clinic-eabc0',
      };
      setCurrentUser(fallback);
      return null;
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (fbUser) {
        isDemoPatientRef.current = false;
        isDemoStaffRef.current = false;
        setIsDemoPatient(false);
        setIsDemoStaff(false);
        const intent = getPortalIntent();
        const [existingPatientAcct, existingStaffAcct] = await Promise.all([
          getPatientAccountFromFirestore(fbUser.uid).catch(() => null),
          getStaffProfile(fbUser.uid).catch(() => null),
        ]);

        try {
          if (
            intent === 'patient' ||
            (existingPatientAcct && !existingStaffAcct && !isVerifiedPrimaryAdminUser(fbUser))
          ) {
            await loadPatientPortalAccount(fbUser);
          } else {
            await loadProfile(fbUser);
          }
        } catch (authLoadErr: any) {
          console.warn('Failed to synchronize authenticated session profile:', authLoadErr);
          setAuthError('Unable to verify your account status right now. Please sign in again.');
        }
      } else if (!isDemoStaffRef.current && !isDemoPatientRef.current) {
        setCurrentUser(null);
        setStaffProfile(null);
        setPatientAccount(null);
        setAccountType('staff');
        setLastSensitiveReauthAt(null);
        setSessionStatus('signed_out');
      }
      setIsAuthLoading(false);
    });

    const unsubscribeToken = onIdTokenChanged(auth, async (fbUser) => {
      if (fbUser) {
        try {
          await fbUser.getIdToken(false);
        } catch (err: any) {
          if (err?.code === 'auth/user-token-expired' || err?.code === 'auth/user-disabled') {
            setSessionStatus('expired');
            setAuthError('Your authentication session expired or was disabled. Please sign in again.');
          }
        }
      }
    });

    return () => {
      unsubscribe();
      unsubscribeToken();
    };
  }, [loadProfile, loadPatientPortalAccount]);

  const refreshProfile = async () => {
    if (firebaseUser) {
      setIsAuthLoading(true);
      if (accountType === 'patient') {
        await loadPatientPortalAccount(firebaseUser);
      } else {
        await loadProfile(firebaseUser);
      }
      setIsAuthLoading(false);
    }
  };

  const refreshPatientAccount = async () => {
    if (firebaseUser) {
      await reload(firebaseUser).catch(() => {});
      setFirebaseUser({ ...firebaseUser } as FirebaseUser);
      const acct = await getPatientAccountFromFirestore(firebaseUser.uid);
      if (acct) setPatientAccount(acct);
    }
  };

  const setRememberMePreference = async (remember: boolean) => {
    try {
      await setPersistence(
        auth,
        remember ? browserLocalPersistence : browserSessionPersistence
      );
    } catch (err) {
      console.warn('Error setting auth persistence:', err);
    }
  };

  const loginWithGoogle = async (requestedRole: StaffRole = 'Receptionist'): Promise<boolean> => {
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (result.user) {
        const profile = await loadProfile(result.user, sanitizePublicRequestedRole(requestedRole));
        enqueueAuthAudit(
          {
            actorUid: result.user.uid,
            userName: profile?.name || result.user.displayName || result.user.email || 'Google Staff',
            userRole: profile?.role || 'Receptionist',
            action: 'LOGIN_SUCCESS',
            module: 'Authentication',
            targetId: result.user.uid,
            result: profile?.status === 'active' ? 'Success' : 'Denied',
            reason:
              profile?.status === 'active'
                ? 'Google OAuth sign-in verified'
                : `Signed in with status '${profile?.status || 'pending'}' — pending authorization`,
            metadata: { provider: 'google.com', accountStatus: profile?.status || 'pending' },
            details: `Google sign-in for ${result.user.email} (status: ${profile?.status || 'pending'}).`,
          },
          profile?.status === 'active'
        );
        return true;
      }
      return false;
    } catch (error: any) {
      let msg = 'Google authentication encountered an error. Please try again.';
      if (error?.code === 'auth/popup-closed-by-user') {
        msg = 'Google sign-in popup was closed before completion.';
      } else if (error?.code === 'auth/cancelled-popup-request') {
        msg = 'Only one popup request allowed at a time.';
      } else if (error?.code === 'auth/unauthorized-domain') {
        msg = 'This domain is not authorized in Firebase Console -> Auth -> Settings -> Authorized Domains.';
      } else if (error?.message) {
        msg = error.message;
      }
      setAuthError(msg);
      enqueueAuthAudit({
        actorUid: 'anonymous',
        userName: 'Unauthenticated User',
        userRole: 'Receptionist',
        action: 'LOGIN_FAILED',
        module: 'Authentication',
        result: 'Failure',
        reason: error?.code || 'google_auth_failed',
        metadata: { provider: 'google.com' },
        details: `Failed Google sign-in attempt (${error?.code || 'cancelled'}).`,
      });
      throw new Error(msg);
    }
  };

  const loginWithEmail = async (email: string, pass: string): Promise<boolean> => {
    setAuthError(null);
    const trimmedEmail = email.trim().toLowerCase();
    try {
      const cred = await signInWithEmailAndPassword(auth, trimmedEmail, pass);
      if (cred.user) {
        const profile = await loadProfile(cred.user);
        enqueueAuthAudit(
          {
            actorUid: cred.user.uid,
            userName: profile?.name || trimmedEmail,
            userRole: profile?.role || 'Receptionist',
            action: 'LOGIN_SUCCESS',
            module: 'Authentication',
            targetId: cred.user.uid,
            result: profile?.status === 'active' ? 'Success' : 'Denied',
            reason:
              profile?.status === 'active'
                ? 'Email/password sign-in verified'
                : `Account status '${profile?.status || 'pending'}' restricts clinic workspace`,
            metadata: { provider: 'password', accountStatus: profile?.status || 'pending' },
            details: `Email sign-in for ${trimmedEmail} (status: ${profile?.status || 'pending'}).`,
          },
          profile?.status === 'active'
        );
        return true;
      }
      return false;
    } catch (error: any) {
      let msg = 'Authentication failed. Please verify email and password.';
      if (
        error?.code === 'auth/user-not-found' ||
        error?.code === 'auth/wrong-password' ||
        error?.code === 'auth/invalid-credential'
      ) {
        msg = 'Invalid email or password. Please check your credentials or request staff access.';
      } else if (error?.code === 'auth/invalid-email') {
        msg = 'The email address is invalid.';
      } else if (error?.code === 'auth/user-disabled') {
        msg = 'This staff account has been disabled by clinic administrator.';
      } else if (error?.code === 'auth/too-many-requests') {
        msg = 'Too many failed login attempts. Please reset password or try again later.';
      } else if (error?.message) {
        msg = error.message;
      }
      setAuthError(msg);
      enqueueAuthAudit({
        actorUid: 'anonymous',
        userName: trimmedEmail || 'Unknown Email',
        userRole: 'Receptionist',
        action: 'LOGIN_FAILED',
        module: 'Authentication',
        result: 'Failure',
        reason: error?.code || 'invalid_credentials',
        metadata: { provider: 'password', attemptedEmail: trimmedEmail },
        details: `Failed email login attempt for ${trimmedEmail} (${error?.code || 'auth_error'}).`,
      });
      throw new Error(msg);
    }
  };

  const registerStaffRequest = async (
    email: string,
    pass: string,
    displayName: string,
    requestedRole: StaffRole
  ): Promise<boolean> => {
    setAuthError(null);
    const safeRole = sanitizePublicRequestedRole(requestedRole);
    const trimmedEmail = email.trim().toLowerCase();
    try {
      const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, pass);
      if (cred.user) {
        try {
          await updateProfile(cred.user, { displayName: displayName.trim() });
        } catch (profileErr) {
          console.warn('Could not update display name:', profileErr);
        }
        const profile = await loadProfile(cred.user, safeRole);
        enqueueAuthAudit(
          {
            actorUid: cred.user.uid,
            userName: displayName.trim(),
            userRole: profile?.role || safeRole,
            action: 'STAFF_ACCESS_REQUESTED',
            module: 'Authentication',
            targetId: cred.user.uid,
            result: 'Success',
            reason: 'Public staff onboarding request created with pending status',
            metadata: { requestedRole: safeRole, status: 'pending' },
            details: `New staff access request submitted for ${trimmedEmail} (requested: ${safeRole}, status: pending).`,
          },
          false
        );
        return true;
      }
      return false;
    } catch (error: any) {
      let msg = 'Failed to submit staff access request.';
      if (error?.code === 'auth/email-already-in-use') {
        msg = 'An account with this email already exists. Please sign in or reset your password.';
      } else if (error?.code === 'auth/weak-password') {
        msg = 'Password is too weak. Must be at least 6 characters.';
      } else if (error?.code === 'auth/invalid-email') {
        msg = 'Invalid email format.';
      } else if (error?.message) {
        msg = error.message;
      }
      setAuthError(msg);
      throw new Error(msg);
    }
  };

  const sendPasswordReset = async (email: string): Promise<void> => {
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      enqueueAuthAudit({
        actorUid: 'anonymous',
        userName: email.trim().toLowerCase(),
        userRole: 'Receptionist',
        action: 'PASSWORD_RESET_REQUESTED',
        module: 'Authentication',
        result: 'Success',
        details: `Password reset email triggered for ${email.trim().toLowerCase()}.`,
      });
    } catch (error: any) {
      let msg = 'Unable to send password reset email.';
      if (error?.code === 'auth/user-not-found') {
        msg = 'No clinic staff account found with this email address.';
      } else if (error?.code === 'auth/invalid-email') {
        msg = 'Invalid email address entered.';
      } else if (error?.message) {
        msg = error.message;
      }
      throw new Error(msg);
    }
  };

  // =========================================================================
  // PATIENT PORTAL AUTHENTICATION METHODS (Strictly Isolated From Staff Roles)
  // =========================================================================

  const registerPatientAccount = async (
    email: string,
    pass: string,
    displayName: string
  ): Promise<boolean> => {
    setAuthError(null);
    const trimmedEmail = email.trim().toLowerCase();
    const cleanName = displayName.trim();
    if (!cleanName || !trimmedEmail) {
      throw new Error('Please enter your full name and valid email address.');
    }

    try {
      setPortalIntent('patient');
      const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, pass);
      if (cred.user) {
        try {
          await updateProfile(cred.user, { displayName: cleanName });
        } catch {
          // ignore displayName failure
        }
        try {
          await sendEmailVerification(cred.user);
        } catch (verErr) {
          console.warn('Verification email dispatch notice:', verErr);
        }
        await loadPatientPortalAccount(cred.user, cleanName);
        enqueueAuthAudit(
          {
            actorUid: cred.user.uid,
            userName: cleanName,
            userRole: 'Receptionist',
            action: 'PATIENT_ACCOUNT_REGISTERED',
            module: 'PatientPortal',
            targetId: cred.user.uid,
            result: 'Success',
            reason: 'Patient portal account registered; email verification & staff link pending',
            details: `Registered patient portal login for ${trimmedEmail}.`,
          },
          false
        );
        return true;
      }
      return false;
    } catch (error: any) {
      let msg = 'Unable to create patient portal account.';
      if (error?.code === 'auth/email-already-in-use') {
        msg = 'An account with this email already exists. Please sign in or reset your password.';
      } else if (error?.code === 'auth/weak-password') {
        msg = 'Password must be at least 6 characters long.';
      } else if (error?.code === 'auth/invalid-email') {
        msg = 'Please enter a valid email address.';
      } else if (error?.message) {
        msg = error.message;
      }
      setAuthError(msg);
      throw new Error(msg);
    }
  };

  const loginPatientWithEmail = async (email: string, pass: string): Promise<boolean> => {
    setAuthError(null);
    const trimmedEmail = email.trim().toLowerCase();
    try {
      setPortalIntent('patient');
      const cred = await signInWithEmailAndPassword(auth, trimmedEmail, pass);
      if (cred.user) {
        // Guard: prevent staff accounts from mistakenly logging in as patients unless they don't have a staff doc
        const staffDoc = await getStaffProfile(cred.user.uid).catch(() => null);
        if (staffDoc) {
          await fbSignOut(auth);
          setPortalIntent('staff');
          throw new Error(
            'This email belongs to a clinic staff account. Please sign in via the Clinic Staff Terminal tab.'
          );
        }
        await loadPatientPortalAccount(cred.user);
        return true;
      }
      return false;
    } catch (error: any) {
      let msg = error?.message || 'Unable to sign in to patient portal.';
      if (
        error?.code === 'auth/user-not-found' ||
        error?.code === 'auth/wrong-password' ||
        error?.code === 'auth/invalid-credential'
      ) {
        msg = 'Invalid email or password. Please verify your credentials or create a patient account.';
      }
      setAuthError(msg);
      throw new Error(msg);
    }
  };

  const loginPatientWithGoogle = async (): Promise<boolean> => {
    setAuthError(null);
    try {
      setPortalIntent('patient');
      const result = await signInWithPopup(auth, googleProvider);
      if (result.user) {
        const staffDoc = await getStaffProfile(result.user.uid).catch(() => null);
        if (staffDoc) {
          await fbSignOut(auth);
          setPortalIntent('staff');
          throw new Error(
            'This Google account is registered as clinic staff. Please use the Clinic Staff Terminal tab.'
          );
        }
        await loadPatientPortalAccount(result.user);
        return true;
      }
      return false;
    } catch (error: any) {
      let msg = error?.message || 'Google sign-in failed or was cancelled.';
      if (error?.code === 'auth/popup-closed-by-user') {
        msg = 'Google sign-in popup was closed before completion.';
      }
      setAuthError(msg);
      throw new Error(msg);
    }
  };

  const resendPatientVerificationEmail = async (): Promise<void> => {
    if (!auth.currentUser) {
      throw new Error('No active patient session found.');
    }
    await sendEmailVerification(auth.currentUser);
  };

  const checkPatientEmailVerification = async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    await reload(auth.currentUser);
    const updatedUser = auth.currentUser;
    setFirebaseUser(updatedUser);
    if (updatedUser.emailVerified) {
      await loadPatientPortalAccount(updatedUser);
      return true;
    }
    return false;
  };

  const loginAsDemoPatient = async (): Promise<boolean> => {
    if (!isDemoSandboxEnabled()) {
      throw new Error('Local demo sandbox is disabled in this environment.');
    }
    isDemoPatientRef.current = true;
    isDemoStaffRef.current = false;
    if (auth.currentUser) {
      await fbSignOut(auth);
      setFirebaseUser(null);
    }
    setPortalIntent('patient');
    setAccountType('patient');
    setIsDemoPatient(true);
    setIsDemoStaff(false);
    setCurrentUser(null);
    setStaffProfile(null);
    setPatientAccount({
      uid: 'demo-patient-pat-1',
      email: 'aarav.mehta@example.com',
      name: 'Aarav Mehta',
      status: 'active',
      linkedPatientDocId: 'pat-1',
      linkedPatientId: 'SC-2026-1041',
      approvedByName: 'Dr. Rajesh Sharma',
      approvedAt: '2026-03-01T09:00:00.000Z',
      createdAt: '2026-03-01T08:45:00.000Z',
      lastLogin: new Date().toISOString(),
    });
    setSessionStatus('active');
    setAuthError(null);
    return true;
  };

  const loginAsDemo = async (email: string, role?: StaffRole): Promise<boolean> => {
    if (!isDemoSandboxEnabled()) {
      throw new Error('Local demo sandbox is disabled in this environment.');
    }
    // Live Firebase users cannot bypass into demo accounts without signing out first
    isDemoStaffRef.current = true;
    isDemoPatientRef.current = false;
    if (auth.currentUser) {
      await fbSignOut(auth);
      setFirebaseUser(null);
    }

    setPortalIntent('staff');
    setAccountType('staff');
    setIsDemoStaff(true);
    setIsDemoPatient(false);
    setPatientAccount(null);

    const foundUser: AuthUser =
      DEMO_USERS.find(
        (u) => u.email.toLowerCase() === email.toLowerCase() || (role && u.role === role)
      ) || {
        id: `user-${Date.now()}`,
        name: email.split('@')[0].replace('.', ' ').replace(/^./, (str) => str.toUpperCase()),
        email,
        role: role || 'Doctor',
        status: 'active' as AccountStatus,
        department: 'Clinical OPD',
        clinicId: 'smartcare-clinic-eabc0',
      };

    setCurrentUser(foundUser);
    setStaffProfile({
      uid: foundUser.id,
      name: foundUser.name,
      email: foundUser.email,
      role: foundUser.role,
      status: foundUser.status,
      department: foundUser.department,
      clinicId: foundUser.clinicId,
      branchId: foundUser.branchId || 'branch-main',
      branchIds: foundUser.branchIds || (foundUser.branchId ? [foundUser.branchId] : ['branch-main']),
      labAuthorized: foundUser.labAuthorized,
      clinicalAuditorAuthorized: foundUser.clinicalAuditorAuthorized,
      itAuthorized: foundUser.itAuthorized,
      privacyAuthorized: foundUser.privacyAuthorized,
      recoveryAuthorized: foundUser.recoveryAuthorized,
      safetyOfficerAuthorized: foundUser.safetyOfficerAuthorized,
      occupationalHealthAuthorized: foundUser.occupationalHealthAuthorized,
      auditScopeBranchIds: foundUser.auditScopeBranchIds,
      createdAt: new Date().toISOString(),
    });
    setSessionStatus('active');
    setAuthError(null);
    enqueueAuthAudit({
      actorUid: foundUser.id,
      userName: foundUser.name,
      userRole: foundUser.role,
      action: 'LOGIN_SUCCESS',
      module: 'Authentication',
      targetId: foundUser.id,
      result: 'Success',
      reason: 'Demo terminal session activated',
      metadata: { mode: 'demo_preview' },
      details: `Signed into preview terminal as ${foundUser.name} (${foundUser.role}).`,
    });
    return true;
  };

  const logout = async () => {
    if (currentUser) {
      enqueueAuthAudit(
        {
          actorUid: currentUser.id,
          userName: currentUser.name,
          userRole: currentUser.role,
          action: 'LOGOUT',
          module: 'Authentication',
          targetId: currentUser.id,
          result: 'Success',
          details: `${currentUser.name} (${currentUser.role}) signed out of clinic session.`,
        },
        Boolean(auth.currentUser) && currentUser.status === 'active'
      );
    }
    isDemoStaffRef.current = false;
    isDemoPatientRef.current = false;
    try {
      if (auth.currentUser) {
        await fbSignOut(auth);
      }
    } catch (e) {
      console.warn('Sign out error:', e);
    }
    try {
      localStorage.removeItem(PORTAL_INTENT_KEY);
    } catch {
      // ignore storage errors
    }
    void purgeNonShellCachesOnLogout();
    setCurrentUser(null);
    setStaffProfile(null);
    setPatientAccount(null);
    setIsDemoStaff(false);
    setIsDemoPatient(false);
    setAccountType('staff');
    setFirebaseUser(null);
    setLastSensitiveReauthAt(null);
    setSessionStatus('signed_out');
  };

  /**
   * Demo terminal switcher — disabled when a real Firebase user is signed in
   * to prevent client-side privilege escalation.
   */
  const switchUser = (userId: string): boolean => {
    if (firebaseUser || auth.currentUser || !isDemoStaffRef.current) {
      enqueueAuthAudit(
        {
          actorUid: currentUser?.id || 'firebase-user',
          userName: currentUser?.name || 'Authenticated Staff',
          userRole: currentUser?.role || 'Receptionist',
          action: 'ROLE_SWITCH_BLOCKED',
          module: 'Security',
          targetId: userId,
          result: 'Denied',
          reason: 'Demo role switching is disabled during live Firebase Authentication',
          details: 'Blocked attempt to switch demo profile while live Firebase session is active.',
        },
        Boolean(auth.currentUser)
      );
      return false;
    }

    const user = DEMO_USERS.find((u) => u.id === userId);
    if (!user) return false;

    setCurrentUser(user);
    setStaffProfile({
      uid: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
      department: user.department,
      clinicId: user.clinicId,
      branchId: user.branchId || 'branch-main',
      branchIds: user.branchIds || (user.branchId ? [user.branchId] : ['branch-main']),
      labAuthorized: user.labAuthorized,
      clinicalAuditorAuthorized: user.clinicalAuditorAuthorized,
      itAuthorized: user.itAuthorized,
      privacyAuthorized: user.privacyAuthorized,
      recoveryAuthorized: user.recoveryAuthorized,
      safetyOfficerAuthorized: user.safetyOfficerAuthorized,
      occupationalHealthAuthorized: user.occupationalHealthAuthorized,
      auditScopeBranchIds: user.auditScopeBranchIds,
      createdAt: new Date().toISOString(),
    });
    setSessionStatus('active');
    enqueueAuthAudit({
      actorUid: user.id,
      userName: user.name,
      userRole: user.role,
      action: 'DEMO_TERMINAL_SWITCH',
      module: 'Authentication',
      targetId: user.id,
      result: 'Success',
      details: `Preview terminal switched to ${user.name} (${user.role}).`,
    });
    return true;
  };

  /**
   * Re-authenticates an active user before sensitive role/permission/security changes.
   */
  const reauthenticateSession = async (password?: string): Promise<boolean> => {
    if (!firebaseUser) {
      // Demo preview session: mark sensitive verification timestamp cleanly
      setLastSensitiveReauthAt(Date.now());
      setSessionStatus('active');
      return true;
    }

    const providerId = firebaseUser.providerData[0]?.providerId;
    try {
      if (providerId === 'google.com') {
        await reauthenticateWithPopup(firebaseUser, googleProvider);
      } else if (firebaseUser.email && password) {
        const cred = EmailAuthProvider.credential(firebaseUser.email, password);
        await reauthenticateWithCredential(firebaseUser, cred);
      } else {
        throw new Error('Please enter your account password to confirm reauthentication.');
      }

      setLastSensitiveReauthAt(Date.now());
      setSessionStatus('active');
      enqueueAuthAudit(
        {
          actorUid: firebaseUser.uid,
          userName: currentUser?.name || firebaseUser.email || 'Staff User',
          userRole: currentUser?.role || 'Admin',
          action: 'SENSITIVE_REAUTH_VERIFIED',
          module: 'Security',
          targetId: firebaseUser.uid,
          result: 'Success',
          details: 'Re-authenticated active Firebase session for sensitive security operation.',
        },
        currentUser?.status === 'active'
      );
      return true;
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/user-token-expired' || code === 'auth/requires-recent-login') {
        setSessionStatus('expired');
      }
      enqueueAuthAudit(
        {
          actorUid: firebaseUser.uid,
          userName: currentUser?.name || firebaseUser.email || 'Staff User',
          userRole: currentUser?.role || 'Admin',
          action: 'SENSITIVE_REAUTH_FAILED',
          module: 'Security',
          targetId: firebaseUser.uid,
          result: 'Failure',
          reason: code || 'reauth_failed',
          details: 'Reauthentication verification failed before sensitive security change.',
        },
        currentUser?.status === 'active'
      );
      throw new Error(err?.message || 'Reauthentication failed. Please sign in again.');
    }
  };

  const markSessionExpired = useCallback((reason?: string) => {
    setSessionStatus('expired');
    if (reason) {
      setAuthError(reason);
    }
  }, []);

  const isDemoMode = isDemoStaff || isDemoPatient;
  const isPatientSession = accountType === 'patient' && (!!patientAccount || isDemoPatient);
  const isAuthenticated = !!currentUser || !!firebaseUser || isPatientSession;
  const isAuthorized = accountType === 'staff' && currentUser?.status === 'active';
  const isPending = accountType === 'staff' && !!currentUser && currentUser.status === 'pending';
  const isSuspended =
    accountType === 'staff' &&
    !!currentUser &&
    (currentUser.status === 'suspended' || currentUser.status === 'rejected');

  const isPatientEmailVerified = isDemoPatient
    ? true
    : Boolean(firebaseUser?.emailVerified);
  const isPatientActiveLinked =
    isPatientSession &&
    isPatientEmailVerified &&
    patientAccount?.status === 'active' &&
    Boolean(patientAccount?.linkedPatientDocId);

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        staffProfile,
        patientAccount,
        accountType,
        firebaseUser,
        isAuthenticated,
        isAuthorized,
        isPending,
        isSuspended,
        isPatientSession,
        isPatientEmailVerified,
        isPatientActiveLinked,
        isDemoPatient,
        isDemoStaff,
        isDemoMode,
        isAuthLoading,
        authError,
        sessionStatus,
        lastSensitiveReauthAt,
        pendingAuthAuditEvents,
        consumeAuthAuditEvents,
        loginWithGoogle,
        loginWithEmail,
        registerStaffRequest,
        loginPatientWithEmail,
        registerPatientAccount,
        loginPatientWithGoogle,
        resendPatientVerificationEmail,
        checkPatientEmailVerification,
        sendPasswordReset,
        loginAsDemo,
        loginAsDemoPatient,
        logout,
        switchUser,
        refreshProfile,
        refreshPatientAccount,
        setRememberMePreference,
        reauthenticateSession,
        markSessionExpired,
        isFirebaseConfigured,
        demoUsers: DEMO_USERS,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
