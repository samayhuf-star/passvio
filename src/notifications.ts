import { getOneSignalAppId } from './config';

type OneSignalApi = typeof import('react-native-onesignal');

let ready = false;
let startup: Promise<boolean> | null = null;

async function loadOneSignal(): Promise<OneSignalApi | null> {
  try {
    return await import('react-native-onesignal');
  } catch {
    return null;
  }
}

/** Initialize OneSignal once. No-ops when the App ID is missing, PENDING, or the native module is unavailable. */
export function initNotifications(): Promise<boolean> {
  if (ready) return Promise.resolve(true);
  if (startup) return startup;
  startup = (async () => {
    const appId = getOneSignalAppId();
    if (!appId) return false;
    const mod = await loadOneSignal();
    if (!mod) return false;
    try {
      if (__DEV__) mod.OneSignal.Debug.setLogLevel(mod.LogLevel.Verbose);
      mod.OneSignal.initialize(appId);
      ready = true;
      return true;
    } catch {
      return false;
    }
  })();
  return startup;
}

/** Shows the system push prompt. Returns false without throwing when OneSignal is not configured. */
export async function requestPushPermission(): Promise<boolean> {
  if (!await initNotifications()) return false;
  const mod = await loadOneSignal();
  if (!mod) return false;
  try {
    return await mod.OneSignal.Notifications.requestPermission(true);
  } catch {
    return false;
  }
}
