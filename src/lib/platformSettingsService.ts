import { doc, onSnapshot, serverTimestamp, setDoc, Unsubscribe } from 'firebase/firestore';
import { db } from './firebase';
import {
  DEFAULT_PLATFORM_SETTINGS,
  GLOBAL_SETTINGS_DOC_ID,
  normalizePlatformSettings,
  PLATFORM_SETTINGS_COLLECTION,
  PlatformSettings,
} from './platformSettingsHelpers';

export function subscribeToPlatformSettings(
  onUpdate: (settings: PlatformSettings) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  if (!db) {
    onUpdate({ ...DEFAULT_PLATFORM_SETTINGS });
    return () => {};
  }

  const ref = doc(db, PLATFORM_SETTINGS_COLLECTION, GLOBAL_SETTINGS_DOC_ID);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate({ ...DEFAULT_PLATFORM_SETTINGS });
        return;
      }
      const data = snap.data() as Partial<PlatformSettings>;
      onUpdate(normalizePlatformSettings(data));
    },
    (err) => {
      if (onError) {
        onError(err);
      }
      onUpdate({ ...DEFAULT_PLATFORM_SETTINGS });
    }
  );
}

export async function updateMaintenanceMode(
  enabled: boolean,
  updatedBy?: string | null
): Promise<void> {
  if (!db) {
    throw new Error('Service is temporarily unavailable. Please try again later.');
  }

  const ref = doc(db, PLATFORM_SETTINGS_COLLECTION, GLOBAL_SETTINGS_DOC_ID);
  await setDoc(
    ref,
    {
      maintenanceMode: enabled,
      updatedAt: serverTimestamp(),
      updatedBy: updatedBy || '',
    },
    { merge: true }
  );
}

export async function updateHomeInfiniteLoop(
  enabled: boolean,
  updatedBy?: string | null
): Promise<void> {
  if (!db) {
    throw new Error('Service is temporarily unavailable. Please try again later.');
  }

  const ref = doc(db, PLATFORM_SETTINGS_COLLECTION, GLOBAL_SETTINGS_DOC_ID);
  await setDoc(
    ref,
    {
      homeInfiniteLoop: enabled,
      updatedAt: serverTimestamp(),
      updatedBy: updatedBy || '',
    },
    { merge: true }
  );
}

export async function updatePromoSettings(
  input: {
    promoWhatsappNumber: string;
    promoRate3Days: number;
    promoRate7Days: number;
    promoRate14Days: number;
  },
  updatedBy?: string | null
): Promise<void> {
  if (!db) {
    throw new Error('Service is temporarily unavailable. Please try again later.');
  }

  const ref = doc(db, PLATFORM_SETTINGS_COLLECTION, GLOBAL_SETTINGS_DOC_ID);
  await setDoc(
    ref,
    {
      promoWhatsappNumber: input.promoWhatsappNumber.trim(),
      promoRate3Days: Math.max(0, Math.round(input.promoRate3Days)),
      promoRate7Days: Math.max(0, Math.round(input.promoRate7Days)),
      promoRate14Days: Math.max(0, Math.round(input.promoRate14Days)),
      updatedAt: serverTimestamp(),
      updatedBy: updatedBy || '',
    },
    { merge: true }
  );
}
