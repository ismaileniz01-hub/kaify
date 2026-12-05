/**
 * K-032: photo analysis spends a paid daily photo allowance and was at 0%
 * coverage. These run analyzePhoto with a fake database and a scripted
 * vision model and pin when the allowance is spent and when it is refunded.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Insert = { table: string; row: Record<string, unknown> };
const h = vi.hoisted(() => ({
  inserts: [] as Insert[],
  seq: 0,
  failInsertFor: null as string | null,
}));

function builder(table: string): Record<string, unknown> {
  let pending: Record<string, unknown> | null = null;
  const self: Record<string, unknown> = {};
  for (const name of ["select", "eq", "neq", "in", "is", "gte", "lte", "order", "limit", "not", "or"]) {
    self[name] = () => self;
  }
  self.insert = (row: Record<string, unknown>) => {
    pending = row;
    return self;
  };
  const single = async () => {
    if (!pending) return { data: null, error: null };
    if (h.failInsertFor && pending.sender === h.failInsertFor) {
      return { data: null, error: { message: "insert failed" } };
    }
    h.inserts.push({ table, row: pending });
    return { data: { id: `row-${++h.seq}` }, error: null };
  };
  self.single = single;
  self.maybeSingle = single;
  self.then = (resolve: (value: unknown) => unknown) => resolve({ data: [], error: null });
  return self;
}

vi.mock("@/lib/supabase/admin", () => ({
  createAdminSupabaseClient: () => ({ from: (table: string) => builder(table) }),
}));
vi.mock("@/lib/services/coach.service", () => ({
  getCoachOrThrow: vi.fn(async (id: string) => ({ id, supports_vision: id === "leo" || id === "maya" })),
}));
vi.mock("@/lib/security/image", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/security/image")>()),
  prepareVisionImage: vi.fn(async () => ({ base64: "aGVsbG8=", mimeType: "image/jpeg" })),
}));
vi.mock("@/lib/ai/quota-guard", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/ai/quota-guard")>()),
  reserveQuota: vi.fn(async () => ({ allowed: true, warning_trigger: null })),
  refundQuota: vi.fn(async () => undefined),
}));
vi.mock("@/lib/ai/model-router", () => ({
  ModelRouter: { analyzeImagePipeline: vi.fn() },
}));
vi.mock("@/lib/kaios/events", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/kaios/events")>()),
  emitKaiosEventBestEffort: vi.fn(async () => undefined),
}));
vi.mock("@/lib/kaios/context/coach-snapshot", () => ({
  loadCrossCoachSnapshot: vi.fn(async () => ""),
}));

const { analyzePhoto } = await import("@/lib/services/analysis.service");
const quota = await import("@/lib/ai/quota-guard");
const { ModelRouter } = await import("@/lib/ai/model-router");
const events = await import("@/lib/kaios/events");

const USER = "22222222-2222-4222-8222-222222222222";
const leoResult = {
  summary: "Solid base. Shoulders lead; bring up the back.",
  analysis: { scores: { chest: 70, back: 55, shoulders: 78 }, overall_score: 68 },
  drift: [],
  quality: { usable: true },
  usage: { total_tokens: 900 },
  geminiCalls: 1,
  deepseekCalls: 1,
};

function params(coachId = "leo") {
  return { userId: USER, coachId, imageBase64: "aGVsbG8=", mimeType: "image/jpeg" as const, explicitLocale: "en" };
}

beforeEach(() => {
  h.inserts = [];
  h.seq = 0;
  h.failInsertFor = null;
  vi.mocked(quota.reserveQuota).mockClear();
  vi.mocked(quota.refundQuota).mockClear();
  vi.mocked(ModelRouter.analyzeImagePipeline).mockReset();
  vi.mocked(events.emitKaiosEventBestEffort).mockClear();
});

describe("analyzePhoto (K-032)", () => {
  it("spends one Leo photo, stores the photo and the score, and emits the physique event", async () => {
    vi.mocked(ModelRouter.analyzeImagePipeline).mockResolvedValue(leoResult as never);

    const result = await analyzePhoto(params());

    expect(quota.reserveQuota).toHaveBeenCalledWith({ userId: USER, resource: "leo_photo", amount: 1 });
    expect(quota.refundQuota).not.toHaveBeenCalled();
    expect(h.inserts.map((i) => [i.row.sender, i.row.message_type])).toEqual([
      ["user", "photo_analysis"],
      ["coach", "score"],
    ]);
    expect(h.inserts[1]!.row.reply_to_message_id).toBe(result.userMessageId);
    expect(result.reused).toBe(false);
    expect(events.emitKaiosEventBestEffort).toHaveBeenCalledWith(
      expect.objectContaining({ type: "physique_scored", userId: USER }),
    );
  });

  it("refuses a coach without vision before spending anything", async () => {
    await expect(analyzePhoto(params("alex"))).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(quota.reserveQuota).not.toHaveBeenCalled();
    expect(ModelRouter.analyzeImagePipeline).not.toHaveBeenCalled();
  });

  it("refunds the photo when the vision model fails and stores nothing", async () => {
    vi.mocked(ModelRouter.analyzeImagePipeline).mockRejectedValue(new Error("upstream timeout"));

    await expect(analyzePhoto(params())).rejects.toBeTruthy();

    expect(quota.reserveQuota).toHaveBeenCalledTimes(1);
    expect(quota.refundQuota).toHaveBeenCalledWith({ userId: USER, resource: "leo_photo", amount: 1 });
    expect(h.inserts).toEqual([]);
  });

  it.each(["user", "coach"])("refunds the photo when saving the %s row fails", async (sender) => {
    vi.mocked(ModelRouter.analyzeImagePipeline).mockResolvedValue(leoResult as never);
    h.failInsertFor = sender;

    await expect(analyzePhoto(params())).rejects.toMatchObject({ code: "INTERNAL_ERROR" });

    expect(quota.refundQuota).toHaveBeenCalledTimes(1);
    expect(quota.refundQuota).toHaveBeenCalledWith({ userId: USER, resource: "leo_photo", amount: 1 });
  });
});
