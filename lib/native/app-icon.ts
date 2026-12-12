import { isAppIconId, type AppIconId } from "@/lib/app-icons";
import { getNativePlatform, type NativePlatform } from "@/lib/native/platform";

/**
 * The AppIcon plugin lives in the native projects (AppIconPlugin.swift and
 * AppIconPlugin.java), not in npm. An older store build does not have it, so
 * every call is guarded: no plugin means "not supported", never an error.
 */
interface AppIconPlugin {
  isSupported(): Promise<{ value: boolean }>;
  getCurrent(): Promise<{ value: string }>;
  setIcon(options: { name: AppIconId }): Promise<{ value: string; pending?: boolean }>;
}

let plugin: AppIconPlugin | null = null;
async function native(): Promise<AppIconPlugin> {
  if (!plugin) {
    const { registerPlugin } = await import("@capacitor/core");
    plugin = registerPlugin<AppIconPlugin>("AppIcon");
  }
  return plugin;
}

export type AppIconSupport = { supported: boolean; platform: NativePlatform };

/** Whether this device can switch the home-screen icon. */
export async function appIconSupport(): Promise<AppIconSupport> {
  const platform = await getNativePlatform().catch((): NativePlatform => "web");
  if (platform === "web") return { supported: false, platform };
  try {
    const { value } = await (await native()).isSupported();
    return { supported: value === true, platform };
  } catch {
    return { supported: false, platform };
  }
}

/** The icon this device shows (or will show, on Android, once the app is left). */
export async function currentAppIcon(): Promise<AppIconId | null> {
  try {
    const { value } = await (await native()).getCurrent();
    return isAppIconId(value) ? value : "classic";
  } catch {
    return null;
  }
}

/**
 * Switches the icon. iOS changes it at once (and shows its own notice);
 * Android changes it when the app goes to the background.
 */
export async function setAppIcon(id: AppIconId): Promise<{ pending: boolean }> {
  const result = await (await native()).setIcon({ name: id });
  return { pending: result.pending === true };
}
