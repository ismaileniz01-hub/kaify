/**
 * Narrow domain tool router.
 * Tools are backend-authorized; the model never supplies privileged userId.
 * On failure, return ok:false — coaches must not claim tool success.
 */

export type ToolName =
  | "searchExercises"
  | "getNutritionState"
  | "getPhysiqueHistory"
  | "saveMealMacros"
  | "recordHydration"
  | "validateExerciseIds";

export type ToolRequest = {
  name: ToolName;
  args: Record<string, unknown>;
};

export type ToolResult =
  | { ok: true; data: unknown }
  | { ok: false; code: string; message: string };

import { searchExercises, assertExerciseIdsExist } from "@/lib/kaios/exercises";
import {
  createPendingAnalyticsCard,
  createPendingAnalyticsConfirmation,
} from "@/lib/services/analytics-confirmation.service";
import { confirmationCardFromPending } from "@/lib/analytics/confirmation-payload";
import { getTodayNutritionSnapshot } from "@/lib/services/analytics.service";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { extractPhysiqueFromLeoPayload } from "@/lib/kaios/context/physique-summary";

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/**
 * Execute a tool with server-bound user identity (never trust args.userId).
 */
export async function executeTool(
  userId: string,
  req: ToolRequest,
): Promise<ToolResult> {
  // Strip any client-supplied ownership fields.
  const args = { ...req.args };
  delete args.userId;
  delete args.user_id;

  try {
    switch (req.name) {
      case "searchExercises": {
        const q = typeof args.q === "string" ? args.q : undefined;
        const muscle =
          typeof args.muscle === "string" ? args.muscle : undefined;
        const equipment =
          typeof args.equipment === "string" ? args.equipment : undefined;
        const items = searchExercises({ q, muscle, equipment, limit: 8 });
        return { ok: true, data: { items } };
      }

      case "validateExerciseIds": {
        const ids = Array.isArray(args.ids)
          ? args.ids.filter((x): x is string => typeof x === "string")
          : [];
        return validateProgramExerciseIds(ids);
      }

      case "getNutritionState": {
        const snap = await getTodayNutritionSnapshot(userId);
        return {
          ok: true,
          data: {
            calories: snap.caloriesConsumed,
            calorieGoal: snap.calorieGoal,
            proteinG: snap.proteinG,
            proteinGoal: snap.proteinGoalG,
            carbsG: snap.carbsG,
            carbsGoal: snap.carbsGoalG,
            fatG: snap.fatG,
            fatGoal: snap.fatGoalG,
            waterLiters: snap.waterLiters,
          },
        };
      }

      case "getPhysiqueHistory": {
        const admin = createAdminSupabaseClient();
        const { data, error } = await admin
          .from("chat_messages")
          .select("id, payload, created_at, message_type")
          .eq("user_id", userId)
          .eq("coach_id", "leo")
          .eq("sender", "coach")
          .in("message_type", ["score", "analysis"])
          .order("created_at", { ascending: false })
          .limit(5);
        if (error) {
          return {
            ok: false,
            code: "PHYSIQUE_HISTORY_UNAVAILABLE",
            message: "Physique history could not be loaded.",
          };
        }
        const items = data ?? [];
        const latest = items
          .map((row) => extractPhysiqueFromLeoPayload(row.payload))
          .find((summary) => summary !== null);
        return {
          ok: true,
          data: {
            items,
            compact: latest?.compact ?? "",
            lagging: latest?.lagging ?? [],
            priority: latest?.priority ?? null,
            overall: latest?.overall ?? null,
          },
        };
      }

      case "saveMealMacros": {
        // Never silent-write: create pending confirmation (Maya save safety).
        const calories = num(args.calories);
        const protein = num(args.protein);
        const carbs = num(args.carbs ?? args.carbohydrates);
        const fat = num(args.fat);
        if (
          calories == null ||
          protein == null ||
          carbs == null ||
          fat == null
        ) {
          return {
            ok: false,
            code: "INVALID_MACROS",
            message: "calories, protein, carbs, fat are required numbers.",
          };
        }
        const summary = `${Math.round(calories)} kcal · P${Math.round(protein)} C${Math.round(carbs)} F${Math.round(fat)}`;
        const payload = { summary, meal: { calories, protein, carbs, fat } };
        const { pendingId, status } = await createPendingAnalyticsCard({
          userId,
          coachId: "maya",
          source: "chat",
          payload,
        });
        const alreadySaved = status === "confirmed";
        return {
          ok: true,
          data: {
            pendingId,
            requiresConfirmation: !alreadySaved,
            saved: alreadySaved,
            message: summary,
            card: confirmationCardFromPending(pendingId, payload, undefined, status),
          },
        };
      }

      case "recordHydration": {
        const liters = num(args.liters ?? args.waterLiters);
        if (liters == null || liters < 0) {
          return {
            ok: false,
            code: "INVALID_HYDRATION",
            message: "liters must be a non-negative number.",
          };
        }
        const summary = `${liters}L water`;
        const payload = { summary, delta: { waterLiters: liters } };
        const pendingId = await createPendingAnalyticsConfirmation({
          userId,
          coachId: "maya",
          source: "chat",
          payload,
        });
        return {
          ok: true,
          data: {
            pendingId,
            requiresConfirmation: true,
            saved: false,
            waterLiters: liters,
            message: summary,
            card: confirmationCardFromPending(pendingId, payload),
          },
        };
      }

      default:
        return {
          ok: false,
          code: "UNKNOWN_TOOL",
          message: `Unknown tool`,
        };
    }
  } catch (error) {
    return {
      ok: false,
      code: "TOOL_EXECUTION_FAILED",
      message:
        error instanceof Error ? error.message : "Tool execution failed.",
    };
  }
}

export function validateProgramExerciseIds(ids: string[]): ToolResult {
  const { invalid } = assertExerciseIdsExist(ids);
  if (invalid.length > 0) {
    return {
      ok: false,
      code: "INVALID_EXERCISE_IDS",
      message: `Unknown exercise ids: ${invalid.join(", ")}`,
    };
  }
  return { ok: true, data: { valid: true, count: ids.length } };
}
