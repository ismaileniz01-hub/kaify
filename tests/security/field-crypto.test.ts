import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

import {
  decryptExportRow,
  decryptField,
  decryptKeyFacts,
  decryptMemoryRow,
  decryptMessageRow,
  decryptMessageRows,
  encryptField,
  encryptKeyFacts,
  encryptMessageContent,
  isEncryptedValue,
  isFieldEncryptionEnabled,
  resetFieldCryptoCacheForTests,
} from "@/lib/security/field-crypto";

const keyA = randomBytes(32).toString("base64");
const keyB = randomBytes(32).toString("base64");

describe("field encryption (AES-256-GCM)", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    vi.stubEnv("DATA_ENCRYPTION_KEYS_PREVIOUS", "");
    resetFieldCryptoCacheForTests();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    resetFieldCryptoCacheForTests();
  });

  it("stores plaintext unchanged while no key is configured", () => {
    vi.stubEnv("DATA_ENCRYPTION_KEY", "");
    expect(isFieldEncryptionEnabled()).toBe(false);
    expect(encryptMessageContent("dizim ağrıyor")).toBe("dizim ağrıyor");
    expect(decryptField("dizim ağrıyor", "chat_messages.content")).toBe("dizim ağrıyor");
  });

  it("round-trips text and never stores the plaintext", () => {
    vi.stubEnv("DATA_ENCRYPTION_KEY", `k1:${keyA}`);
    const plain = "Dizim ağrıyor, bugün squat yapmasam olur mu? 🦵";
    const stored = encryptField(plain, "chat_messages.content");
    expect(stored).not.toContain("Dizim");
    expect(isEncryptedValue(stored)).toBe(true);
    expect(stored.startsWith("kfe1:k1:")).toBe(true);
    expect(decryptField(stored, "chat_messages.content")).toBe(plain);
  });

  it("uses a fresh IV each time", () => {
    vi.stubEnv("DATA_ENCRYPTION_KEY", keyA);
    const a = encryptField("aynı", "chat_messages.content");
    const b = encryptField("aynı", "chat_messages.content");
    expect(a).not.toBe(b);
  });

  it("keeps null, undefined and empty values as they are", () => {
    vi.stubEnv("DATA_ENCRYPTION_KEY", keyA);
    expect(encryptField(null, "profiles.health_conditions")).toBeNull();
    expect(encryptField(undefined, "profiles.health_conditions")).toBeUndefined();
    expect(encryptField("", "profiles.health_conditions")).toBe("");
  });

  it("does not encrypt twice", () => {
    vi.stubEnv("DATA_ENCRYPTION_KEY", keyA);
    const once = encryptField("x", "chat_messages.content");
    expect(encryptField(once, "chat_messages.content")).toBe(once);
  });

  it("binds the value to its column", () => {
    vi.stubEnv("DATA_ENCRYPTION_KEY", keyA);
    const stored = encryptField("hipertansiyon", "profiles.health_conditions");
    expect(decryptField(stored, "chat_messages.content")).toBeNull();
  });

  it("returns null (never ciphertext) for a tampered value", () => {
    vi.stubEnv("DATA_ENCRYPTION_KEY", keyA);
    const stored = encryptField("gizli", "chat_messages.content");
    const tampered = `${stored.slice(0, -2)}${stored.endsWith("AA") ? "BB" : "AA"}`;
    expect(decryptField(tampered, "chat_messages.content")).toBeNull();
  });

  it("returns null when the key is gone", () => {
    vi.stubEnv("DATA_ENCRYPTION_KEY", `k1:${keyA}`);
    const stored = encryptField("gizli", "chat_messages.content");
    vi.stubEnv("DATA_ENCRYPTION_KEY", "");
    resetFieldCryptoCacheForTests();
    expect(decryptField(stored, "chat_messages.content")).toBeNull();
  });

  it("reads old values after rotation through DATA_ENCRYPTION_KEYS_PREVIOUS", () => {
    vi.stubEnv("DATA_ENCRYPTION_KEY", `k1:${keyA}`);
    const old = encryptField("eski mesaj", "chat_messages.content");
    vi.stubEnv("DATA_ENCRYPTION_KEY", `k2:${keyB}`);
    vi.stubEnv("DATA_ENCRYPTION_KEYS_PREVIOUS", `k1:${keyA}`);
    resetFieldCryptoCacheForTests();
    expect(decryptField(old, "chat_messages.content")).toBe("eski mesaj");
    expect(encryptField("yeni", "chat_messages.content").startsWith("kfe1:k2:")).toBe(true);
  });

  it("ignores a malformed key instead of encrypting with it", () => {
    vi.stubEnv("DATA_ENCRYPTION_KEY", "too-short");
    expect(isFieldEncryptionEnabled()).toBe(false);
    expect(encryptField("x", "chat_messages.content")).toBe("x");
  });

  it("treats text that only looks like the prefix as plaintext", () => {
    vi.stubEnv("DATA_ENCRYPTION_KEY", keyA);
    expect(decryptField("kfe1: merhaba", "chat_messages.content")).toBe("kfe1: merhaba");
  });

  it("decrypts message rows and leaves plaintext rows alone", () => {
    vi.stubEnv("DATA_ENCRYPTION_KEY", keyA);
    const rows = [
      { id: "1", content: encryptMessageContent("şifreli") },
      { id: "2", content: "eski düz metin" },
      { id: "3", content: null },
    ];
    expect(decryptMessageRows(rows).map((r) => r.content)).toEqual([
      "şifreli",
      "eski düz metin",
      null,
    ]);
    const withoutContent: { id: string; content?: string | null } = { id: "4" };
    expect(decryptMessageRow(withoutContent)).toEqual({ id: "4" });
  });

  it("encrypts key_facts values but keeps the keys", () => {
    vi.stubEnv("DATA_ENCRYPTION_KEY", keyA);
    const stored = encryptKeyFacts({ allergy: "fıstık" });
    expect(Object.keys(stored)).toEqual(["allergy"]);
    expect(stored.allergy).not.toBe("fıstık");
    expect(decryptKeyFacts(stored)).toEqual({ allergy: "fıstık" });
    const row = decryptMemoryRow({
      summary: encryptField("allergy: fıstık", "coaching_memory.summary"),
      key_facts: stored,
    });
    expect(row).toEqual({ summary: "allergy: fıstık", key_facts: { allergy: "fıstık" } });
  });

  it("gives the user readable values in a data export", () => {
    vi.stubEnv("DATA_ENCRYPTION_KEY", keyA);
    const row = decryptExportRow("profiles", {
      id: "u1",
      health_conditions: encryptField("astım", "profiles.health_conditions"),
    });
    expect(row).toEqual({ id: "u1", health_conditions: "astım" });
    expect(decryptExportRow("gem_ledger", { amount: 5 })).toEqual({ amount: 5 });
  });
});
