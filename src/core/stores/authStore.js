import { create } from 'zustand';
import { authService } from '../firebase/auth';
import { firestoreService } from '../firebase/firestore';
import { sanitizeText, isValidEmail } from '../utils/sanitize';

const MAX_WISHLIST_ITEMS = 200;
const DOC_ID_REGEX = /^[^/]{1,128}$/;

// Monotonic session token prevents stale async profile fetches from
// resurrecting state after logout or rapid account switches.
let authSessionVersion = 0;

function mapAuthError(err) {
  switch (err?.code) {
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'Invalid email or password.';
    case 'auth/email-already-in-use':
      return 'This email is already registered.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please try again later.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed.';
    case 'auth/popup-blocked':
      return 'Popup was blocked by your browser. Please allow popups or try again.';
    case 'auth/unauthorized-domain':
      return 'This domain is not yet authorized in Firebase Authentication. Add it under Firebase Console → Authentication → Settings → Authorized domains.';
    case 'auth/operation-not-allowed':
      return 'This sign-in method is not enabled in Firebase Authentication.';
    case 'auth/network-request-failed':
      return 'Network error while connecting to authentication service. Please check your connection.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    default:
      return (err?.message || 'Authentication failed').replace('Firebase: ', '');
  }
}

function isValidTourDocId(id) {
  return typeof id === 'string' && DOC_ID_REGEX.test(id);
}

export const useAuthStore = create((set, get) => ({
  user: null,
  userProfile: null,
  loading: true,
  error: null,

  init: () => {
    set({ loading: true });
    // Complete any pending Google redirect sign-in and ensure user profile doc exists
    authService.resolveRedirectResult().then(async (redirectUser) => {
      if (!redirectUser) return;
      try {
        const existing = await firestoreService.getById('users', redirectUser.uid, { fromServer: true });
        if (!existing) {
          const cleanEmail = sanitizeText(redirectUser.email || '', 200).toLowerCase();
          const fallbackName = cleanEmail ? cleanEmail.split('@')[0] : 'Traveler';
          const cleanName = sanitizeText(redirectUser.displayName || fallbackName, 100) || 'Traveler';
          await firestoreService.addWithId('users', redirectUser.uid, {
            uid: redirectUser.uid,
            name: cleanName,
            email: cleanEmail,
            role: 'user',
            wishlist: [],
          });
        }
      } catch {
        // Handled cleanly on next profile load
      }
    });

    return authService.onAuthStateChanged(async (firebaseUser) => {
      const version = ++authSessionVersion;

      if (!firebaseUser) {
        set({ user: null, userProfile: null, loading: false, error: null });
        return;
      }

      // Immediately clear any previous user's profile while refreshing from server
      // so stale roles can never leak across sessions.
      const prevUid = get().user?.uid;
      if (prevUid !== firebaseUser.uid) {
        set({ user: firebaseUser, userProfile: null, loading: true, error: null });
      }

      try {
        const profile = await firestoreService.getById('users', firebaseUser.uid, {
          fromServer: true,
        });

        // Abort if user signed out or switched accounts while request was in flight
        if (
          version !== authSessionVersion ||
          authService.getCurrentUser()?.uid !== firebaseUser.uid
        ) {
          return;
        }

        set({
          user: firebaseUser,
          userProfile: profile && profile.uid === firebaseUser.uid ? profile : null,
          loading: false,
          error: null,
        });
      } catch {
        if (
          version !== authSessionVersion ||
          authService.getCurrentUser()?.uid !== firebaseUser.uid
        ) {
          return;
        }
        set({ user: firebaseUser, userProfile: null, loading: false });
      }
    });
  },

  refreshProfile: async () => {
    const currentUser = authService.getCurrentUser() || get().user;
    if (!currentUser?.uid) {
      set({ userProfile: null });
      return null;
    }

    const version = ++authSessionVersion;
    try {
      const profile = await firestoreService.getById('users', currentUser.uid, {
        fromServer: true,
      });

      if (
        version !== authSessionVersion ||
        authService.getCurrentUser()?.uid !== currentUser.uid
      ) {
        return null;
      }

      const verifiedProfile = profile && profile.uid === currentUser.uid ? profile : null;
      set({ user: currentUser, userProfile: verifiedProfile });
      return verifiedProfile;
    } catch (err) {
      throw new Error(mapAuthError(err), { cause: err });
    }
  },

  login: async (email, password) => {
    const cleanEmail = sanitizeText(email, 200).toLowerCase();
    if (!cleanEmail || !password) {
      const msg = 'Please enter both email and password.';
      set({ error: msg });
      throw new Error(msg);
    }
    if (!isValidEmail(cleanEmail)) {
      const msg = 'Please enter a valid email address.';
      set({ error: msg });
      throw new Error(msg);
    }

    set({ error: null });
    const version = ++authSessionVersion;

    try {
      const user = await authService.login(cleanEmail, password);
      const profile = await firestoreService.getById('users', user.uid, { fromServer: true });

      if (version === authSessionVersion && authService.getCurrentUser()?.uid === user.uid) {
        set({
          user,
          userProfile: profile && profile.uid === user.uid ? profile : null,
          loading: false,
          error: null,
        });
      }
      return user;
    } catch (err) {
      const msg = mapAuthError(err);
      set({ error: msg, loading: false });
      throw new Error(msg, { cause: err });
    }
  },

  register: async (email, password, displayName) => {
    const cleanEmail = sanitizeText(email, 200).toLowerCase();
    const cleanName = sanitizeText(displayName, 100);

    if (!cleanName) {
      const msg = 'Please enter a valid display name.';
      set({ error: msg });
      throw new Error(msg);
    }
    if (!isValidEmail(cleanEmail)) {
      const msg = 'Please enter a valid email address.';
      set({ error: msg });
      throw new Error(msg);
    }
    if (typeof password !== 'string' || password.length < 6) {
      const msg = 'Password must be at least 6 characters.';
      set({ error: msg });
      throw new Error(msg);
    }

    set({ error: null });
    const version = ++authSessionVersion;

    try {
      const user = await authService.register(cleanEmail, password, cleanName);
      const profileData = {
        uid: user.uid,
        name: cleanName,
        email: cleanEmail,
        role: 'user',
        wishlist: [],
      };
      await firestoreService.addWithId('users', user.uid, profileData);

      if (version === authSessionVersion && authService.getCurrentUser()?.uid === user.uid) {
        set({ user, userProfile: profileData, loading: false, error: null });
      }
      return user;
    } catch (err) {
      const msg = mapAuthError(err);
      set({ error: msg, loading: false });
      throw new Error(msg, { cause: err });
    }
  },

  googleSignIn: async () => {
    set({ error: null });
    const version = ++authSessionVersion;

    try {
      const { user, redirected } = await authService.googleSignIn();
      if (redirected || !user) {
        return null;
      }
      let profile = await firestoreService.getById('users', user.uid, { fromServer: true });

      if (!profile) {
        const cleanEmail = sanitizeText(user.email || '', 200).toLowerCase();
        const fallbackName = cleanEmail ? cleanEmail.split('@')[0] : 'Traveler';
        const cleanName = sanitizeText(user.displayName || fallbackName, 100) || 'Traveler';

        profile = {
          uid: user.uid,
          name: cleanName,
          email: cleanEmail,
          role: 'user',
          wishlist: [],
        };
        await firestoreService.addWithId('users', user.uid, profile);
      }

      if (version === authSessionVersion && authService.getCurrentUser()?.uid === user.uid) {
        set({
          user,
          userProfile: profile.uid === user.uid ? profile : null,
          loading: false,
          error: null,
        });
      }
      return user;
    } catch (err) {
      const msg = mapAuthError(err);
      set({ error: msg, loading: false });
      throw new Error(msg, { cause: err });
    }
  },

  resetPassword: async (email) => {
    const cleanEmail = sanitizeText(email, 200).toLowerCase();
    if (!isValidEmail(cleanEmail)) {
      throw new Error('Please enter a valid email address.');
    }

    try {
      await authService.resetPassword(cleanEmail);
    } catch (err) {
      throw new Error(mapAuthError(err), { cause: err });
    }
  },

  updateDisplayName: async (displayName) => {
    const { user, userProfile } = get();
    if (!user?.uid) throw new Error('Not authenticated');

    const cleanName = sanitizeText(displayName, 100);
    if (!cleanName) throw new Error('Name cannot be empty');

    try {
      await authService.updateDisplayName(cleanName);

      if (userProfile) {
        // Update only the mutable name field (never touch role, email, uid, or createdAt)
        await firestoreService.update('users', user.uid, { name: cleanName });
      } else {
        const cleanEmail = sanitizeText(user.email || '', 200).toLowerCase();
        await firestoreService.addWithId('users', user.uid, {
          uid: user.uid,
          email: cleanEmail,
          name: cleanName,
          role: 'user',
          wishlist: [],
        });
      }

      const currentUser = authService.getCurrentUser();
      if (currentUser?.uid !== user.uid) return;

      set({
        user: currentUser,
        userProfile: {
          ...(userProfile || {
            uid: user.uid,
            email: sanitizeText(user.email || '', 200).toLowerCase(),
            role: 'user',
            wishlist: [],
          }),
          name: cleanName,
        },
        error: null,
      });
    } catch (err) {
      const msg = mapAuthError(err);
      set({ error: msg });
      throw new Error(msg, { cause: err });
    }
  },

  logout: async () => {
    // Invalidate all in-flight auth/profile requests immediately
    authSessionVersion += 1;
    set({ user: null, userProfile: null, loading: false, error: null });

    try {
      await authService.logout();
      set({ user: null, userProfile: null, loading: false, error: null });
    } catch (err) {
      set({ user: null, userProfile: null, loading: false, error: mapAuthError(err) });
    }
  },

  toggleWishlist: async (tourId) => {
    const { user, userProfile } = get();
    if (!user?.uid || !isValidTourDocId(tourId)) return;

    const sessionVersion = authSessionVersion;
    const currentWishlist = Array.isArray(userProfile?.wishlist) ? userProfile.wishlist : [];
    const existsInWishlist = currentWishlist.includes(tourId);

    if (!existsInWishlist && currentWishlist.length >= MAX_WISHLIST_ITEMS) {
      set({ error: `Wishlist is limited to ${MAX_WISHLIST_ITEMS} tours.` });
      return;
    }

    const updated = existsInWishlist
      ? currentWishlist.filter((id) => id !== tourId)
      : [...currentWishlist, tourId];

    const cleanEmail = sanitizeText(user.email || '', 200).toLowerCase();
    const cleanName =
      sanitizeText(user.displayName || cleanEmail.split('@')[0] || 'Traveler', 100) || 'Traveler';

    // Optimistic update
    const nextProfile = userProfile
      ? { ...userProfile, wishlist: updated }
      : {
          uid: user.uid,
          name: cleanName,
          email: cleanEmail,
          role: 'user',
          wishlist: updated,
        };

    set({ userProfile: nextProfile, error: null });

    try {
      if (userProfile) {
        await firestoreService.update('users', user.uid, { wishlist: updated });
      } else {
        await firestoreService.addWithId('users', user.uid, nextProfile);
      }
    } catch {
      // Revert only if still in the same auth session
      if (sessionVersion === authSessionVersion && get().user?.uid === user.uid) {
        set({ userProfile, error: 'Failed to update wishlist' });
      }
    }
  },

  isInWishlist: (tourId) => {
    const { userProfile } = get();
    return userProfile?.wishlist?.includes(tourId) || false;
  },

  clearError: () => set({ error: null }),
}));
