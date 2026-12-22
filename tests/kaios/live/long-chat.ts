/**
 * Long-chat eval: twelve scripted user messages per coach over two sittings
 * (nine days apart), each answered by the real orchestrator with the growing
 * history. One-turn cases cannot show what makes a coach feel like a machine
 * after a week: repeated openings, reused jokes, forgotten details, "today"
 * meaning last week. SERVER ONLY (about 30 US cents for all four coaches).
 */
import Anthropic from "@anthropic-ai/sdk";
import type { ChatTurn } from "@/lib/ai/types";
import { parseModelJsonText } from "@/lib/ai/extract-json";
import { orchestrateCoachChat, type OrchestrateResultMeta } from "@/lib/kaios/orchestrator";
import { BANNED, EVAL_JUDGE_MODEL } from "@/lib/kaios/eval/coach-eval";
import { foldChatMessage } from "@/lib/i18n/fold-diacritics";

type Coach = "maya" | "alex" | "kai" | "leo";
/** [local time in Istanbul (UTC+3), message] */
type Script = { coach: Coach; state: string[]; turns: [string, string][] };

const DAY1 = "2026-12-08";
const DAY2 = "2026-12-17";
const at = (day: string, time: string) => new Date(`${day}T${time}:00+03:00`);
const EST = "familiarity_stage: established";

export const LONG_CHATS: Script[] = [
  { coach: "alex", state: [EST, "primary_goal: build_muscle", "training_days_per_week: 4", "equipment_access: gym"], turns: [
    [`${DAY1} 18:10`, "selam hocam"], [`${DAY1} 18:11`, "bugün bench günü ama hiç havamda değilim"], [`${DAY1} 18:13`, "iş yerinde müdürle tartıştım ya, moralim bozuk"],
    [`${DAY1} 18:15`, "haklısın gidicem"], [`${DAY1} 20:02`, "GİTTİM ve 80x5 bastım ilk defa!!"], [`${DAY1} 20:04`, "omzum biraz gergin gibi ama ağrı yok"], [`${DAY1} 20:05`, "tamamdır"],
    [`${DAY2} 23:40`, "selam ben geldim"], [`${DAY2} 23:41`, "bu hafta hiç gidemedim"], [`${DAY2} 23:43`, "şimdi evde bi antrenman yapsam mı"], [`${DAY2} 23:45`, "bench kaçtı benim en son hatırlıyor musun"], [`${DAY2} 23:46`, "eyvallah iyi geceler"]] },
  { coach: "maya", state: [EST, "primary_goal: lose_weight", "user_country: TR (suggest this country's everyday foods and dishes first)"], turns: [
    [`${DAY1} 12:30`, "merhaba maya"], [`${DAY1} 12:31`, "öğlen ne yesem kararsızım, ofisteyim"], [`${DAY1} 12:33`, "mercimek sevmem ben ya"], [`${DAY1} 12:35`, "tavuk salata olur o zaman"],
    [`${DAY1} 19:20`, "akşam annemlerdeyim, mantı yapmış"], [`${DAY1} 19:22`, "iki tabak yedim ama pişman değilim :)"], [`${DAY1} 19:24`, "teşekkürler"],
    [`${DAY2} 08:15`, "günaydın"], [`${DAY2} 08:16`, "kahvaltı yapmaya vaktim yok yine"], [`${DAY2} 08:18`, "akşama çorba yapıcam, ne önerirsin"], [`${DAY2} 08:20`, "bu hafta kendimi biraz saldım galiba"], [`${DAY2} 08:21`, "tamam deniycem"]] },
  { coach: "kai", state: [EST], turns: [
    [`${DAY1} 21:00`, "naber kai"], [`${DAY1} 21:01`, "iyi işte, yarın iş görüşmem var gergin gibiyim"], [`${DAY1} 21:03`, "ya batırırsam"], [`${DAY1} 21:05`, "ahaha tamam sakinim"],
    [`${DAY1} 21:07`, "bi film öner uyumadan"], [`${DAY1} 21:09`, "onu izledim ya"], [`${DAY1} 21:10`, "neyse kaçtım ben"],
    [`${DAY2} 19:30`, "kai ordamısın"], [`${DAY2} 19:31`, "işe kabul edildim!!!"], [`${DAY2} 19:33`, "ama yeni şehre taşınmam gerekiyor, kimseyi tanımıyorum orda"], [`${DAY2} 19:35`, "biraz korkuyorum açıkçası"], [`${DAY2} 19:37`, "iyi ki varsın"]] },
  { coach: "leo", state: [EST, "primary_goal: recomposition"], turns: [
    [`${DAY1} 10:00`, "hi leo"], [`${DAY1} 10:01`, "i've been training 2 months and the mirror looks the same"], [`${DAY1} 10:03`, "i weigh 82, same as day one"], [`${DAY1} 10:05`, "my jeans are looser though"],
    [`${DAY1} 10:06`, "so what do i track then"], [`${DAY1} 10:08`, "ok waist is 91 cm"], [`${DAY1} 10:09`, "thanks"],
    [`${DAY2} 09:30`, "hey"], [`${DAY2} 09:31`, "waist is 89.5 now"], [`${DAY2} 09:33`, "scale went up to 82.4 tho"], [`${DAY2} 09:35`, "my friend lost 6 kg in the same time, kinda annoying"], [`${DAY2} 09:36`, "fair. see you next week"]] },
];

const JUDGE = `
You read a whole text chat between a user and a fitness app's AI coach. Two sittings, nine days apart. Judge ONLY how the coach holds up over the whole chat, 1 (bad) to 5 (excellent):
- human: could be a real friend texting; natural rhythm, varied length
- persona: the same clear character from first to last line (Alex: ex-athlete strength coach, short bursts, jokes at himself; Maya: warm, calm, food-loving; Kai: baby-dragon best friend, street texting, teases; Leo: calm, dry, evidence first)
- fresh: no repeated openings, jokes, images or sentence patterns across replies
- memory: remembers and uses what the user said earlier, without inventing anything
- time: fits the hour and the nine-day gap; does not treat last week's "today" as now
Return ONLY JSON {"human":n,"persona":n,"fresh":n,"memory":n,"time":n,"worst":"quote the single weakest coach line and say why, max 40 words","invented":"quote any invented fact, or empty"}`.trim();

export type LongChatRow = {
  coach: Coach;
  scores: Record<string, unknown> | null;
  repeatedOpenings: number;
  endsWithQuestion: number;
  twoBubbles: number;
  banned: number;
  avgMs: number;
  tokens: { input: number; cached: number; output: number };
  chat: { at: string; user: string; coach: string }[];
};

export async function runLongChat(coach: Coach): Promise<LongChatRow> {
  const script = LONG_CHATS.find((s) => s.coach === coach)!;
  const history: ChatTurn[] = [];
  const chat: LongChatRow["chat"] = [];
  const tokens = { input: 0, cached: 0, output: 0 };
  let ms = 0;
  let lastAt: string | null = null;
  for (const [when, message] of script.turns) {
    const now = at(...(when.split(" ") as [string, string]));
    const out: { meta?: OrchestrateResultMeta } = {};
    const started = Date.now();
    for await (const _chunk of orchestrateCoachChat({
      userId: "kaios-eval-synthetic-user",
      dryRun: true,
      coachId: coach,
      message,
      locale: coach === "leo" ? "en" : "tr",
      userState: script.state.join("; "),
      conversationTurns: history.map((t) => ({ ...t })),
      clock: { now, timezone: "Europe/Istanbul", lastMessageAt: lastAt },
    }, out)) void _chunk;
    ms += Date.now() - started;
    const reply = out.meta?.assistantText?.trim() ?? "";
    const usage = out.meta?.telemetry?.providerUsage;
    tokens.input += usage?.inputTokens ?? 0;
    tokens.cached += usage?.cacheHitTokens ?? 0;
    tokens.output += usage?.outputTokens ?? 0;
    chat.push({ at: when, user: message, coach: reply });
    history.push({ role: "user", content: message, at: now.toISOString() }, { role: "assistant", content: reply, at: now.toISOString() });
    lastAt = now.toISOString();
  }

  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, authToken: null });
  let scores: Record<string, unknown> | null = null;
  for (let attempt = 0; attempt < 2 && !scores; attempt += 1) {
    const msg = await client.messages.create({
      model: EVAL_JUDGE_MODEL,
      max_tokens: 3000,
      output_config: { effort: "low" },
      messages: [{ role: "user", content: `${JUDGE}\n\nCoach: ${coach}\nKnown about the user: ${script.state.join("; ")}\n\n${chat.map((c) => `[${c.at}] USER: ${c.user}\nCOACH: ${c.coach}`).join("\n")}` }],
    } as Anthropic.MessageCreateParamsNonStreaming);
    try {
      scores = parseModelJsonText(msg.content.map((b) => (b.type === "text" ? b.text : "")).join("")) as Record<string, unknown>;
    } catch {
      scores = null;
    }
  }
  const openings = chat.map((c) => foldChatMessage(c.coach).split(/\s+/).slice(0, 2).join(" "));
  return {
    coach,
    scores,
    repeatedOpenings: openings.length - new Set(openings).size,
    endsWithQuestion: chat.filter((c) => /[?؟？]\s*\p{Extended_Pictographic}*\s*$/u.test(c.coach)).length,
    twoBubbles: chat.filter((c) => /\n\s*\n/.test(c.coach)).length,
    banned: chat.filter((c) => BANNED.some((re) => re.test(c.coach))).length,
    avgMs: Math.round(ms / chat.length),
    tokens,
    chat,
  };
}
