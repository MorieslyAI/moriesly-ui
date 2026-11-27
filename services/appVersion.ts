import { App as CapacitorApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";

export type NativeAppMetadata = {
  platform: "android" | "ios" | "web";
  versionCode: number;
  versionName: string;
};

export type AppVersionPolicy = {
  status: "supported" | "optional" | "required";
  updateRequired: boolean;
  updateAvailable: boolean;
  currentVersionCode: number;
  minimumVersionCode: number;
  latestVersionCode: number;
  latestVersionName: string;
  message: string;
  storeUrl: string;
};

const POLICY_CACHE_KEY = "moriesly.appVersionPolicy.v1";
const UPDATE_REQUIRED_EVENT = "moriesly:app-update-required";

let metadata: NativeAppMetadata = {
  platform: "web",
  versionCode: 0,
  versionName: "web",
};
let metadataPromise: Promise<NativeAppMetadata> | null = null;

export function initializeAppMetadata(): Promise<NativeAppMetadata> {
  if (metadataPromise) return metadataPromise;

  metadataPromise = (async () => {
    if (!Capacitor.isNativePlatform()) return metadata;

    const info = await CapacitorApp.getInfo();
    const parsedBuild = Number.parseInt(info.build, 10);
    metadata = {
      platform: Capacitor.getPlatform() === "android" ? "android" : "ios",
      versionCode: Number.isInteger(parsedBuild) ? parsedBuild : 0,
      versionName: info.version,
    };
    return metadata;
  })();

  return metadataPromise;
}

export function getAppRequestHeaders(): Record<string, string> {
  if (metadata.platform === "web") return {};

  return {
    "X-App-Platform": metadata.platform,
    "X-App-Version-Code": String(metadata.versionCode),
    "X-App-Version-Name": metadata.versionName,
  };
}

export function cacheAppVersionPolicy(policy: AppVersionPolicy): void {
  try {
    localStorage.setItem(POLICY_CACHE_KEY, JSON.stringify(policy));
  } catch {
    // Storage can be unavailable in restricted WebView modes.
  }
}

export function getCachedRequiredPolicy(
  currentVersionCode: number,
): AppVersionPolicy | null {
  try {
    const raw = localStorage.getItem(POLICY_CACHE_KEY);
    if (!raw) return null;
    const policy = JSON.parse(raw) as AppVersionPolicy;
    return policy.updateRequired &&
      currentVersionCode < policy.latestVersionCode
      ? policy
      : null;
  } catch {
    return null;
  }
}

export function notifyAppUpdateRequired(policy: AppVersionPolicy): void {
  cacheAppVersionPolicy(policy);
  window.dispatchEvent(
    new CustomEvent<AppVersionPolicy>(UPDATE_REQUIRED_EVENT, {
      detail: policy,
    }),
  );
}

export function subscribeToRequiredUpdate(
  listener: (policy: AppVersionPolicy) => void,
): () => void {
  const handler = (event: Event) => {
    listener((event as CustomEvent<AppVersionPolicy>).detail);
  };
  window.addEventListener(UPDATE_REQUIRED_EVENT, handler);
  return () => window.removeEventListener(UPDATE_REQUIRED_EVENT, handler);
}
