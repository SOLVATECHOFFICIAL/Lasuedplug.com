import {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
  useCallback,
  useMemo,
  useRef,
} from 'react';
import {
  User as FirebaseUser,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { useToast } from './ToastContext';
import {
  ACADEMIC_LOCK_MESSAGE,
  areMarketerProfileFieldsLocked,
  BANNED_ACCOUNT_MESSAGE,
  buildNewUserProfile,
  checkProfileCompleteness,
  formatFirebaseAuthError,
  getFieldCooldownStatus,
  getProfilePicLockStatus,
  getUserAvatarUrl,
  isAcademicFieldLocked,
  isAccountSuspended,
  MARKETER_LOCK_MESSAGE,
  NAME_LOCK_MESSAGE,
  PHONE_UPDATE_COOLDOWN_DAYS,
  resolveAccountType,
  SUSPENDED_ACCOUNT_MESSAGE,
} from '../lib/authHelpers';
import { AccountType, UserProfile } from '../types';
import {
  getFastCache,
  invalidateFastCache,
  setFastCache,
} from '../lib/fastCache';
import {
  broadcastCacheSyncEvent,
  invalidatePublicFeedCaches,
} from '../lib/syncCache';
import { primeUserProfilePic } from '../lib/userAvatarCache';

export interface ProfileUpdateFields {
  fullName: string;
  phone?: string;
  accountType?: AccountType;
  department?: string;
  level?: string;
  campus?: string;
  businessName?: string;
  openingHours?: string;
  openingTimeStart?: string;
  openingTimeEnd?: string;
  isOnlineOnly?: boolean;
  shopAddress?: string;
  latitude?: number;
  longitude?: number;
}

export interface SignUpResult {
  status: 'created' | 'unverified_resumed';
  verificationEmailSent: boolean;
}

export interface AuthContextValue {
  user: FirebaseUser | null;
  profile: UserProfile | null;
  status: UserProfile['status'] | null;
  isSuspended: boolean;
  isEmailVerified: boolean;
  loading: boolean;
  isProfileComplete: boolean;
  signUp: (
    email: string,
    password: string,
    fullName?: string,
    accountType?: AccountType,
    campus?: string
  ) => Promise<SignUpResult>;
  signIn: (email: string, password: string) => Promise<{ emailVerified: boolean }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  reloadAuthUser: () => Promise<boolean>;
  updateUserProfile: (updates: ProfileUpdateFields) => Promise<void>;
  updateProfilePicture: (profilePic: string) => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

async function isEmailBannedInFirestore(email: string): Promise<boolean> {
  if (!db || !email.trim()) {
    return false;
  }
  try {
    const normalized = email.trim().toLowerCase();
    const snap = await getDocs(
      query(collection(db, 'users'), where('email', '==', normalized), limit(5))
    );
    return snap.docs.some((docSnap) => {
      const data = docSnap.data() as Partial<UserProfile>;
      return data.isBanned === true;
    });
  } catch (err) {
    console.warn('Failed to verify email ban status:', err);
    return false;
  }
}

async function findUserByEmailInFirestore(
  email: string
): Promise<Partial<UserProfile> | null> {
  if (!db || !email.trim()) {
    return null;
  }
  try {
    const normalized = email.trim().toLowerCase();
    const snap = await getDocs(
      query(collection(db, 'users'), where('email', '==', normalized), limit(5))
    );
    if (snap.empty) return null;
    return snap.docs[0].data() as Partial<UserProfile>;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isEmailVerified, setIsEmailVerified] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const { showToast } = useToast();
  const suspensionToastUidRef = useRef<string | null>(null);

  const isSuspended = useMemo(() => isAccountSuspended(profile), [profile]);
  const status: UserProfile['status'] | null = profile?.status ?? null;

  const isProfileComplete = useMemo(
    () => Boolean(user) && !isSuspended && checkProfileCompleteness(profile),
    [user, profile, isSuspended]
  );

  const handleSuspendedLogout = useCallback(
    async (uid?: string | null) => {
      if (auth) {
        try {
          await firebaseSignOut(auth);
        } catch (err) {
          console.warn('Failed to sign out suspended user:', err);
        }
      }
      setUser(null);
      setProfile(null);
      const key = uid || 'suspended';
      if (suspensionToastUidRef.current !== key) {
        suspensionToastUidRef.current = key;
        showToast(SUSPENDED_ACCOUNT_MESSAGE, 'error');
      }
    },
    [showToast]
  );

  const fetchUserProfile = useCallback(
    async (uid: string, email?: string | null) => {
      if (!db) {
        setProfile(null);
        return null;
      }
      try {
        const snap = await getDoc(doc(db, 'users', uid));
        if (snap.exists()) {
          const data = {
            uid: snap.id,
            ...(snap.data() as Omit<UserProfile, 'uid'>),
          };
          if (isAccountSuspended(data)) {
            await handleSuspendedLogout(uid);
            return null;
          }
          setProfile(data);
          setFastCache(`user_profile:${uid}`, data);
          primeUserProfilePic(uid, getUserAvatarUrl(data));
          return data;
        }
        if (email && (await isEmailBannedInFirestore(email))) {
          await handleSuspendedLogout(uid);
          return null;
        }
        setProfile(null);
        return null;
      } catch (err) {
        console.warn('Failed to load user profile:', err);
        return null;
      }
    },
    [handleSuspendedLogout]
  );

  useEffect(() => {
    if (!auth) {
      setUser(null);
      setProfile(null);
      setLoading(false);
      return;
    }

    let isMounted = true;
    let unsubscribeProfile: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!isMounted) return;
      if (unsubscribeProfile) {
        unsubscribeProfile();
        unsubscribeProfile = null;
      }

      if (!firebaseUser) {
        setUser(null);
        setProfile(null);
        setIsEmailVerified(false);
        setLoading(false);
        return;
      }

      suspensionToastUidRef.current = null;
      setUser(firebaseUser);
      setIsEmailVerified(Boolean(firebaseUser.emailVerified));

      const cachedProfile = getFastCache<UserProfile>(`user_profile:${firebaseUser.uid}`);
      if (cachedProfile && !isAccountSuspended(cachedProfile)) {
        primeUserProfilePic(firebaseUser.uid, getUserAvatarUrl(cachedProfile));
        setProfile(cachedProfile);
        setLoading(false);
      }

      let initialSnapshotHandled = false;
      if (db) {
        const firestoreDb = db;
        unsubscribeProfile = onSnapshot(
          doc(firestoreDb, 'users', firebaseUser.uid),
          (snap) => {
            if (!isMounted) return;
            initialSnapshotHandled = true;
            if (!snap.exists()) {
              if (!snap.metadata.fromCache) {
                invalidateFastCache(`user_profile:${firebaseUser.uid}`);
                setProfile(null);
              }
              setLoading(false);
              return;
            }
            const rawData = snap.data() as Omit<UserProfile, 'uid'>;
            if (firebaseUser.emailVerified && rawData.emailVerified !== true) {
              void setDoc(
                doc(firestoreDb, 'users', firebaseUser.uid),
                { emailVerified: true },
                { merge: true }
              ).catch(() => {});
            }
            const liveProfile = {
              uid: snap.id,
              ...rawData,
              ...(firebaseUser.emailVerified ? { emailVerified: true } : {}),
            };
            if (isAccountSuspended(liveProfile)) {
              invalidateFastCache(`user_profile:${firebaseUser.uid}`);
              void handleSuspendedLogout(firebaseUser.uid);
              return;
            }
            setProfile(liveProfile);
            setFastCache(`user_profile:${firebaseUser.uid}`, liveProfile);
            primeUserProfilePic(firebaseUser.uid, getUserAvatarUrl(liveProfile));
            setLoading(false);
          },
          (err) => {
            console.warn('Profile status listener warning:', err);
          }
        );
      }

      if (!initialSnapshotHandled) {
        const loadedProfile = await fetchUserProfile(firebaseUser.uid, firebaseUser.email);
        if (!isMounted) return;
        if (!auth?.currentUser) {
          setLoading(false);
          return;
        }
        if (loadedProfile && !initialSnapshotHandled) {
          primeUserProfilePic(firebaseUser.uid, getUserAvatarUrl(loadedProfile));
          setProfile(loadedProfile);
          setFastCache(`user_profile:${firebaseUser.uid}`, loadedProfile);
        }
      }

      if (isMounted) {
        setLoading(false);
      }
    });

    return () => {
      isMounted = false;
      unsubscribeAuth();
      if (unsubscribeProfile) {
        unsubscribeProfile();
      }
    };
  }, [fetchUserProfile, handleSuspendedLogout]);

  const signUp = useCallback(
    async (
      email: string,
      password: string,
      fullName?: string,
      accountType: AccountType = 'student',
      campus?: string
    ): Promise<SignUpResult> => {
      if (!auth || !db) {
        throw new Error('Firebase is not configured. Check .env.local.');
      }
      const trimmedEmail = email.trim().toLowerCase();
      const trimmedName = fullName?.trim() || '';
      const trimmedCampus = campus?.trim() || '';

      const emailIsBanned = await isEmailBannedInFirestore(trimmedEmail);
      if (emailIsBanned) {
        showToast(BANNED_ACCOUNT_MESSAGE, 'error');
        throw new Error(BANNED_ACCOUNT_MESSAGE);
      }

      try {
        const credential = await createUserWithEmailAndPassword(
          auth,
          trimmedEmail,
          password
        );
        if (trimmedName) {
          await updateProfile(credential.user, { displayName: trimmedName });
        }
        const newProfile = buildNewUserProfile({
          uid: credential.user.uid,
          email: credential.user.email || trimmedEmail,
          fullName: trimmedName,
          accountType,
          campus: trimmedCampus,
          timestamp: serverTimestamp(),
        });
        await setDoc(doc(db, 'users', credential.user.uid), newProfile);
        setProfile(newProfile);
        setIsEmailVerified(Boolean(credential.user.emailVerified));

        let verificationEmailSent = false;
        try {
          await sendEmailVerification(credential.user);
          verificationEmailSent = true;
        } catch (verifyErr) {
          console.warn('Initial sendEmailVerification failed:', verifyErr);
        }

        return { status: 'created', verificationEmailSent };
      } catch (signupErr) {
        const code =
          signupErr && typeof signupErr === 'object' && 'code' in signupErr
            ? String((signupErr as { code?: unknown }).code || '')
            : '';

        if (code !== 'auth/email-already-in-use') {
          throw signupErr;
        }

        // If user closed the site before verifying and returns to Signup with this email:
        try {
          const existingCred = await signInWithEmailAndPassword(
            auth,
            trimmedEmail,
            password
          );
          try {
            await reload(existingCred.user);
          } catch {
            // Keep current user state if reload fails transiently
          }

          if (!existingCred.user.emailVerified) {
            const userRef = doc(db, 'users', existingCred.user.uid);
            const existingSnap = await getDoc(userRef);
            if (!existingSnap.exists()) {
              const recoveredProfile = buildNewUserProfile({
                uid: existingCred.user.uid,
                email: existingCred.user.email || trimmedEmail,
                fullName: trimmedName || existingCred.user.displayName || '',
                accountType,
                campus: trimmedCampus,
                timestamp: serverTimestamp(),
              });
              await setDoc(userRef, recoveredProfile);
              setProfile(recoveredProfile);
            } else {
              const existingData = existingSnap.data() as Partial<UserProfile>;
              const resumePatch: Record<string, unknown> = {};
              if (trimmedName && !existingData.fullName) {
                resumePatch.fullName = trimmedName;
              }
              if (trimmedCampus && !existingData.campus) {
                resumePatch.campus = trimmedCampus;
              }
              if (Object.keys(resumePatch).length > 0) {
                resumePatch.updatedAt = serverTimestamp();
                await setDoc(userRef, resumePatch, { merge: true });
              }
            }
            setIsEmailVerified(false);
            let verificationEmailSent = false;
            try {
              await sendEmailVerification(existingCred.user);
              verificationEmailSent = true;
            } catch (resendErr) {
              console.warn('Resend verification during signup resume failed:', resendErr);
            }
            return { status: 'unverified_resumed', verificationEmailSent };
          }

          // Already verified — do not leave them silently logged in from the Signup page
          await firebaseSignOut(auth);
          setUser(null);
          setProfile(null);
          setIsEmailVerified(false);
          throw new Error(
            'This email is already registered and verified. Please log in instead.'
          );
        } catch (signInAttemptErr) {
          const attemptCode =
            signInAttemptErr &&
            typeof signInAttemptErr === 'object' &&
            'code' in signInAttemptErr
              ? String((signInAttemptErr as { code?: unknown }).code || '')
              : '';

          if (
            signInAttemptErr instanceof Error &&
            signInAttemptErr.message.includes('already registered and verified')
          ) {
            throw signInAttemptErr;
          }

          if (
            attemptCode === 'auth/wrong-password' ||
            attemptCode === 'auth/invalid-credential'
          ) {
            const existingDoc = await findUserByEmailInFirestore(trimmedEmail);
            if (existingDoc && existingDoc.emailVerified === false) {
              throw Object.assign(
                new Error(
                  'You are not done verifying your email yet. Taking you to the verification screen to activate your account.'
                ),
                { code: 'auth/email-unverified-resume' }
              );
            }
          }

          throw signupErr;
        }
      }
    },
    [showToast]
  );

  const signIn = useCallback(
    async (email: string, password: string): Promise<{ emailVerified: boolean }> => {
      if (!auth) {
        throw new Error('Firebase is not configured. Check .env.local.');
      }
      const normalizedEmail = email.trim().toLowerCase();
      const credential = await signInWithEmailAndPassword(
        auth,
        normalizedEmail,
        password
      );

      try {
        await reload(credential.user);
      } catch {
        // Ignore transient reload error
      }

      const verified = Boolean(credential.user.emailVerified);
      if (verified) {
        try {
          await credential.user.getIdToken(true);
        } catch {
          // Non-blocking token refresh
        }
      }
      setIsEmailVerified(verified);

      if (db) {
        const snap = await getDoc(doc(db, 'users', credential.user.uid));
        const profileData = snap.exists()
          ? ({
              uid: snap.id,
              ...(snap.data() as Omit<UserProfile, 'uid'>),
            } as UserProfile)
          : null;

        const bannedByEmail =
          !profileData && (await isEmailBannedInFirestore(normalizedEmail));

        if (isAccountSuspended(profileData) || bannedByEmail) {
          suspensionToastUidRef.current = credential.user.uid;
          await firebaseSignOut(auth);
          setUser(null);
          setProfile(null);
          setIsEmailVerified(false);
          showToast(SUSPENDED_ACCOUNT_MESSAGE, 'error');
          throw new Error(SUSPENDED_ACCOUNT_MESSAGE);
        }

        if (verified && profileData && profileData.emailVerified !== true) {
          void setDoc(
            doc(db, 'users', credential.user.uid),
            { emailVerified: true, updatedAt: serverTimestamp() },
            { merge: true }
          ).catch(() => {});
        }
      }

      return { emailVerified: verified };
    },
    [showToast]
  );

  const signOut = useCallback(async () => {
    const prevUid = auth?.currentUser?.uid;
    if (prevUid) {
      invalidateFastCache(`user_profile:${prevUid}`);
    }
    if (!auth) {
      setUser(null);
      setProfile(null);
      setIsEmailVerified(false);
      return;
    }
    await firebaseSignOut(auth);
    setUser(null);
    setProfile(null);
    setIsEmailVerified(false);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (user) {
      await fetchUserProfile(user.uid, user.email);
    }
  }, [user, fetchUserProfile]);

  const resendVerificationEmail = useCallback(async () => {
    if (!auth?.currentUser) {
      throw new Error('Please sign in first to resend the verification email.');
    }
    await sendEmailVerification(auth.currentUser);
  }, []);

  const reloadAuthUser = useCallback(async (): Promise<boolean> => {
    if (!auth?.currentUser) {
      setIsEmailVerified(false);
      return false;
    }
    await reload(auth.currentUser);
    const verified = Boolean(auth.currentUser.emailVerified);
    if (verified) {
      try {
        await auth.currentUser.getIdToken(true);
      } catch {
        // Non-blocking token refresh
      }
    }
    setUser(auth.currentUser);
    setIsEmailVerified(verified);
    if (verified && db) {
      await setDoc(
        doc(db, 'users', auth.currentUser.uid),
        { emailVerified: true, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
      setProfile((prev) =>
        prev ? { ...prev, emailVerified: true } : prev
      );
    }
    return verified;
  }, []);

  const updateUserProfile = useCallback(
    async (updates: ProfileUpdateFields) => {
      if (!auth || !db || !user || isAccountSuspended(profile)) {
        throw new Error('You must be signed in with an active account to update your profile.');
      }

      const effectiveAccountType: AccountType = profile
        ? resolveAccountType(profile)
        : updates.accountType || 'student';

      const nextFullName = updates.fullName.trim();
      const nextPhone = (updates.phone || '').trim();
      const nextCampus = (updates.campus || '').trim();
      const nextDepartment = (updates.department || '').trim();
      const nextLevel = (updates.level || '').trim();
      const nextBusinessName = (updates.businessName || '').trim();
      const nextOpeningHours = (updates.openingHours || '').trim();
      const nextOpeningTimeStart = (updates.openingTimeStart || '').trim();
      const nextOpeningTimeEnd = (updates.openingTimeEnd || '').trim();
      const nextIsOnlineOnly = Boolean(updates.isOnlineOnly);
      const nextShopAddress = (updates.shopAddress || '').trim();
      const nextLatitude = updates.latitude;
      const nextLongitude = updates.longitude;

      const existingFullName = (profile?.fullName || '').trim();
      const existingPhone = (profile?.phone || '').trim();
      const existingCampus = (profile?.campus || '').trim();
      const existingDepartment = (profile?.department || '').trim();
      const existingLevel = (profile?.level || '').trim();

      if (
        isAcademicFieldLocked(existingFullName) &&
        nextFullName !== existingFullName
      ) {
        throw new Error(NAME_LOCK_MESSAGE);
      }

      if (
        effectiveAccountType === 'student' &&
        ((isAcademicFieldLocked(existingCampus) && nextCampus !== existingCampus) ||
          (isAcademicFieldLocked(existingDepartment) &&
            nextDepartment !== existingDepartment) ||
          (isAcademicFieldLocked(existingLevel) && nextLevel !== existingLevel))
      ) {
        throw new Error(ACADEMIC_LOCK_MESSAGE);
      }

      const phoneChanged = nextPhone !== existingPhone;
      if (phoneChanged) {
        const phoneCooldown = getFieldCooldownStatus(
          profile?.lastPhoneUpdate,
          PHONE_UPDATE_COOLDOWN_DAYS
        );
        if (phoneCooldown.isLocked) {
          const untilDate = phoneCooldown.nextAvailableDate
            ? phoneCooldown.nextAvailableDate.toLocaleDateString('en-NG', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
              })
            : `${phoneCooldown.remainingDays} day(s)`;
          throw new Error(`Phone locked until ${untilDate}.`);
        }
      }

      const resolvedFullName = isAcademicFieldLocked(existingFullName)
        ? existingFullName
        : nextFullName;
      const nowLocal = new Date();

      const firestoreUpdates: Record<string, unknown> = {
        fullName: resolvedFullName,
        phone: nextPhone,
        accountType: effectiveAccountType,
        updatedAt: serverTimestamp(),
      };

      const localUpdates: Partial<UserProfile> = {
        fullName: resolvedFullName,
        phone: nextPhone,
        accountType: effectiveAccountType,
        updatedAt: nowLocal,
        ...(phoneChanged ? { lastPhoneUpdate: nowLocal } : {}),
      };

      if (effectiveAccountType === 'business') {
        if (!isAcademicFieldLocked(existingCampus) && nextCampus) {
          firestoreUpdates.campus = nextCampus;
          localUpdates.campus = nextCampus;
        }
        const marketerLocked = areMarketerProfileFieldsLocked(profile);
        if (marketerLocked && profile) {
          const existingOnlineOnly = profile.isOnlineOnly === true;
          const existingBusinessName = (profile.businessName || '').trim();
          const existingShopAddress = (profile.shopAddress || '').trim();
          const existingOpeningStart = (profile.openingTimeStart || '').trim();
          const existingOpeningEnd = (profile.openingTimeEnd || '').trim();
          const coordsChanged =
            !existingOnlineOnly &&
            ((typeof profile.latitude === 'number' &&
              nextLatitude !== profile.latitude) ||
              (typeof profile.longitude === 'number' &&
                nextLongitude !== profile.longitude));

          if (
            nextBusinessName !== existingBusinessName ||
            nextIsOnlineOnly !== existingOnlineOnly ||
            (!existingOnlineOnly &&
              (nextShopAddress !== existingShopAddress ||
                (existingOpeningStart && nextOpeningTimeStart !== existingOpeningStart) ||
                (existingOpeningEnd && nextOpeningTimeEnd !== existingOpeningEnd) ||
                coordsChanged))
          ) {
            throw new Error(MARKETER_LOCK_MESSAGE);
          }
        } else {
          firestoreUpdates.businessName = nextBusinessName;
          firestoreUpdates.isOnlineOnly = nextIsOnlineOnly;

          localUpdates.businessName = nextBusinessName;
          localUpdates.isOnlineOnly = nextIsOnlineOnly;

          if (nextIsOnlineOnly) {
            firestoreUpdates.openingHours = '';
            firestoreUpdates.openingTimeStart = '';
            firestoreUpdates.openingTimeEnd = '';
            firestoreUpdates.shopAddress = '';
            firestoreUpdates.latitude = deleteField();
            firestoreUpdates.longitude = deleteField();
            localUpdates.openingHours = '';
            localUpdates.openingTimeStart = '';
            localUpdates.openingTimeEnd = '';
            localUpdates.shopAddress = '';
            localUpdates.latitude = undefined;
            localUpdates.longitude = undefined;
          } else {
            firestoreUpdates.openingHours = nextOpeningHours;
            firestoreUpdates.openingTimeStart = nextOpeningTimeStart;
            firestoreUpdates.openingTimeEnd = nextOpeningTimeEnd;
            firestoreUpdates.shopAddress = nextShopAddress;
            localUpdates.openingHours = nextOpeningHours;
            localUpdates.openingTimeStart = nextOpeningTimeStart;
            localUpdates.openingTimeEnd = nextOpeningTimeEnd;
            localUpdates.shopAddress = nextShopAddress;
            if (
              typeof nextLatitude === 'number' &&
              typeof nextLongitude === 'number'
            ) {
              firestoreUpdates.latitude = nextLatitude;
              firestoreUpdates.longitude = nextLongitude;
              localUpdates.latitude = nextLatitude;
              localUpdates.longitude = nextLongitude;
            }
          }
        }
      } else {
        const resolvedCampus = isAcademicFieldLocked(existingCampus)
          ? existingCampus
          : nextCampus;
        const resolvedDepartment = isAcademicFieldLocked(existingDepartment)
          ? existingDepartment
          : nextDepartment;
        const resolvedLevel = isAcademicFieldLocked(existingLevel)
          ? existingLevel
          : nextLevel;

        firestoreUpdates.campus = resolvedCampus;
        firestoreUpdates.department = resolvedDepartment;
        firestoreUpdates.level = resolvedLevel;

        localUpdates.campus = resolvedCampus;
        localUpdates.department = resolvedDepartment;
        localUpdates.level = resolvedLevel;
      }

      if (phoneChanged) {
        firestoreUpdates.lastPhoneUpdate = serverTimestamp();
      }

      if (resolvedFullName && resolvedFullName !== user.displayName) {
        await updateProfile(user, { displayName: resolvedFullName });
      }

      const userRef = doc(db, 'users', user.uid);
      try {
        if (profile) {
          await setDoc(userRef, firestoreUpdates, { merge: true });
          const nextProfile = {
            ...profile,
            ...localUpdates,
          };
          setProfile(nextProfile);
          setFastCache(`user_profile:${user.uid}`, nextProfile);
          primeUserProfilePic(user.uid, getUserAvatarUrl(nextProfile));
        } else {
          const existingSnap = await getDoc(userRef);
          if (existingSnap.exists()) {
            await setDoc(userRef, firestoreUpdates, { merge: true });
            const existingData = existingSnap.data() as UserProfile;
            const nextProfile: UserProfile = {
              ...existingData,
              ...localUpdates,
            };
            setProfile(nextProfile);
            setFastCache(`user_profile:${user.uid}`, nextProfile);
            primeUserProfilePic(user.uid, getUserAvatarUrl(nextProfile));
          } else {
            const baseProfile = buildNewUserProfile({
              uid: user.uid,
              email: user.email || '',
              fullName: resolvedFullName,
              accountType: effectiveAccountType,
              timestamp: serverTimestamp(),
            });
            const fullDoc: Record<string, unknown> = {
              ...baseProfile,
              ...firestoreUpdates,
            };
            await setDoc(userRef, fullDoc, { merge: true });
            const nextProfile = {
              ...baseProfile,
              ...localUpdates,
              createdAt: nowLocal,
            };
            setProfile(nextProfile);
            setFastCache(`user_profile:${user.uid}`, nextProfile);
            primeUserProfilePic(user.uid, getUserAvatarUrl(nextProfile));
          }
        }
        invalidateFastCache(`user_trust_v2:${user.uid}`);
        invalidateFastCache(`user_trust:${user.uid}`);
        invalidateFastCache(`seller_public_user:${user.uid}`);
      } catch (err) {
        throw new Error(formatFirebaseAuthError(err));
      }
    },
    [user, profile]
  );

  const updateProfilePicture = useCallback(
    async (profilePicBase64: string) => {
      if (!auth || !db || !user || isAccountSuspended(profile)) {
        throw new Error(
          'You must be signed in with an active account to update your profile picture.'
        );
      }

      const lockStatus = getProfilePicLockStatus(profile?.profilePicUpdatedAt);
      if (lockStatus.isLocked && lockStatus.lockMessage) {
        throw new Error(lockStatus.lockMessage);
      }

      const cleaned = profilePicBase64.trim();
      if (!cleaned) {
        throw new Error('Please choose a valid image file.');
      }
      if (cleaned.length > 150_000) {
        throw new Error(
          'Profile picture is too large after compression. Please select a smaller image.'
        );
      }

      const nowLocal = new Date();
      const userRef = doc(db, 'users', user.uid);
      const firestoreUpdates: Record<string, unknown> = {
        profilePic: cleaned,
        profilePicUpdatedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        if (profile) {
          await setDoc(userRef, firestoreUpdates, { merge: true });
          const nextProfile: UserProfile = {
            ...profile,
            profilePic: cleaned,
            profilePicUpdatedAt: nowLocal,
            updatedAt: nowLocal,
          };
          setProfile(nextProfile);
          setFastCache(`user_profile:${user.uid}`, nextProfile);
        } else {
          const existingSnap = await getDoc(userRef);
          if (existingSnap.exists()) {
            await setDoc(userRef, firestoreUpdates, { merge: true });
            const existingData = existingSnap.data() as UserProfile;
            const nextProfile: UserProfile = {
              ...existingData,
              profilePic: cleaned,
              profilePicUpdatedAt: nowLocal,
              updatedAt: nowLocal,
            };
            setProfile(nextProfile);
            setFastCache(`user_profile:${user.uid}`, nextProfile);
          } else {
            const baseProfile = buildNewUserProfile({
              uid: user.uid,
              email: user.email || '',
              fullName: user.displayName || '',
              accountType: 'student',
              timestamp: serverTimestamp(),
            });
            await setDoc(
              userRef,
              {
                ...baseProfile,
                ...firestoreUpdates,
              },
              { merge: true }
            );
            const nextProfile: UserProfile = {
              ...baseProfile,
              profilePic: cleaned,
              profilePicUpdatedAt: nowLocal,
              createdAt: nowLocal,
              updatedAt: nowLocal,
            };
            setProfile(nextProfile);
            setFastCache(`user_profile:${user.uid}`, nextProfile);
          }
        }
        primeUserProfilePic(user.uid, cleaned);
        invalidateFastCache(`user_trust_v2:${user.uid}`);
        invalidateFastCache(`user_trust:${user.uid}`);
        invalidateFastCache(`seller_public_user:${user.uid}`);
        invalidatePublicFeedCaches({ sellerId: user.uid });
        broadcastCacheSyncEvent({
          type: 'avatar-updated',
          uid: user.uid,
          url: cleaned,
        });

        // Best-effort propagate updated profile picture across the user's existing listings/stores
        const firestoreDb = db;
        void (async () => {
          try {
            const snapshotTargets = [
              { collectionName: 'products', ownerField: 'sellerId', snapshotKey: 'sellerSnapshot' },
              { collectionName: 'accommodations', ownerField: 'ownerId', snapshotKey: 'ownerSnapshot' },
              { collectionName: 'roommate_requests', ownerField: 'userId', snapshotKey: 'userSnapshot' },
              { collectionName: 'stores', ownerField: 'ownerId', snapshotKey: 'ownerSnapshot' },
            ] as const;

            const refsToUpdate: Array<{
              ref: ReturnType<typeof doc>;
              field: string;
            }> = [];

            await Promise.all(
              snapshotTargets.map(async (target) => {
                try {
                  const snap = await getDocs(
                    query(
                      collection(firestoreDb, target.collectionName),
                      where(target.ownerField, '==', user.uid)
                    )
                  );
                  snap.docs.forEach((docSnap) => {
                    refsToUpdate.push({
                      ref: docSnap.ref,
                      field: `${target.snapshotKey}.profilePic`,
                    });
                  });
                } catch {
                  // Ignore single-collection permission or offline issues
                }
              })
            );

            for (let i = 0; i < refsToUpdate.length; i += 400) {
              const batch = writeBatch(firestoreDb);
              refsToUpdate.slice(i, i + 400).forEach(({ ref, field }) => {
                batch.update(ref, { [field]: cleaned });
              });
              await batch.commit();
            }
          } catch {
            // Non-blocking best-effort snapshot sync
          }
        })();
      } catch (err) {
        throw new Error(formatFirebaseAuthError(err));
      }
    },
    [user, profile]
  );

  const contextValue = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      status,
      isSuspended,
      isEmailVerified,
      loading,
      isProfileComplete,
      signUp,
      signIn,
      signOut,
      refreshProfile,
      resendVerificationEmail,
      reloadAuthUser,
      updateUserProfile,
      updateProfilePicture,
    }),
    [
      user,
      profile,
      status,
      isSuspended,
      isEmailVerified,
      loading,
      isProfileComplete,
      signUp,
      signIn,
      signOut,
      refreshProfile,
      resendVerificationEmail,
      reloadAuthUser,
      updateUserProfile,
      updateProfilePicture,
    ]
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
