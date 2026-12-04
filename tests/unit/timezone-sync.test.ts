import { afterEach, describe, expect, it, vi } from "vitest";
import { deviceTimezone, timezoneToSync } from "@/lib/timezone-sync";

describe("timezone sync (K-007)", () => {
  afterEach(() => vi.restoreAllMocks());

  it("saves the device zone over the never-written UTC default", () => {
    expect(timezoneToSync("UTC", "Europe/Istanbul")).toBe("Europe/Istanbul");
    expect(timezoneToSync(null, "Europe/Istanbul")).toBe("Europe/Istanbul");
    expect(timezoneToSync("", "Europe/Istanbul")).toBe("Europe/Istanbul");
  });

  it("does nothing when the profile already matches or the device is unknown", () => {
    expect(timezoneToSync("Europe/Istanbul", "Europe/Istanbul")).toBeNull();
    expect(timezoneToSync("UTC", "UTC")).toBeNull();
    expect(timezoneToSync("UTC", null)).toBeNull();
  });

  it("follows a traveller to the new zone", () => {
    expect(timezoneToSync("Europe/Istanbul", "America/Los_Angeles")).toBe("America/Los_Angeles");
  });

  it("reads a valid IANA zone from the runtime and rejects junk", () => {
    expect(deviceTimezone()).toMatch(/^[A-Za-z_]+(\/[A-Za-z_+-]+)*$|^UTC$/);
    vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({
      timeZone: "Not/AZone",
    } as Intl.ResolvedDateTimeFormatOptions);
    expect(deviceTimezone()).toBeNull();
  });
});
