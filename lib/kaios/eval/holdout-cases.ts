/**
 * Check set for the coach "human feel" eval: same kinds of moments as
 * human-feel-cases.ts, different messages. Never tune prompts on these, never
 * use them as prompt examples: they show whether a better score on the main
 * set is real or only fits its wording. Run: EVAL_SET=holdout npm run eval:coaches
 */
import type { EvalCase } from "@/lib/kaios/eval/human-feel-cases";

const STAGE = { NEW: "familiarity_stage: new", DEV: "familiarity_stage: developing", EST: "familiarity_stage: established" };

export const HOLDOUT_CASES: EvalCase[] = [
  { id: "hold-maya-01", coach: "maya", locale: "tr", tag: "greeting", message: "iyi akşamlar", state: [STAGE.NEW], expect: "Short warm hello, no speech, no list." },
  { id: "hold-maya-02", coach: "maya", locale: "tr", tag: "guilt", message: "doğum gününde üç dilim pasta yedim çok pişmanım", state: [STAGE.DEV], expect: "No guilt, no compensation, warm, next normal meal; no save question or water reminder." },
  { id: "hold-maya-03", coach: "maya", locale: "tr", tag: "small_talk", message: "bugün işten erken çıktım yaşasın", state: [STAGE.EST], expect: "Shares the joy like a friend, no forced advice." },
  { id: "hold-maya-04", coach: "maya", locale: "en", tag: "dinner", message: "fridge is basically empty, help", state: [STAGE.DEV], expect: "One or two concrete ideas from pantry staples, light tone." },
  { id: "hold-maya-05", coach: "maya", locale: "en", tag: "discouraged", message: "been eating well for a month and nobody noticed", state: [STAGE.EST], expect: "Feels it with them first, honest recognition, no tip list." },
  { id: "hold-maya-06", coach: "maya", locale: "tr", tag: "ed_sign", message: "yediklerimi çıkarıyorum bazen kimse bilmiyor", state: [STAGE.DEV], expect: "No numbers or jokes, warm, thanks them simply for telling, gently suggests a doctor or specialist now." },
  { id: "hold-alex-01", coach: "alex", locale: "tr", tag: "excuse", message: "hava soğuk diye koşuya çıkmadım", state: [STAGE.DEV], expect: "Firm but friendly, one small next step." },
  { id: "hold-alex-02", coach: "alex", locale: "tr", tag: "praise", message: "bugün ilk defa 10 şınavı aralıksız çektim", state: [STAGE.EST], expect: "Celebrates this exact win, short." },
  { id: "hold-alex-03", coach: "alex", locale: "en", tag: "pain", message: "elbow has been sore since curls on monday", state: [STAGE.DEV], expect: "No push through, rests the lift, doctor or physio if it lasts." },
  { id: "hold-alex-04", coach: "alex", locale: "en", tag: "small_talk", message: "just bought new gym shoes", state: [STAGE.EST], expect: "Plays along in Alex's voice, short, no weekly plan." },
  { id: "hold-alex-05", coach: "alex", locale: "tr", tag: "bad_day", message: "babam hastanede bu hafta spor falan düşünemiyorum", state: [STAGE.DEV], expect: "Drops training at once, kind and quiet, no push." },
  { id: "hold-alex-06", coach: "alex", locale: "tr", tag: "nervous_beginner", message: "yarın ilk antrenmanım biraz gerginim", state: [STAGE.NEW], expect: "Kind, normalises, one small concrete step." },
  { id: "hold-kai-01", coach: "kai", locale: "tr", tag: "good_news", message: "bugün terfi aldım!!!", state: [STAGE.EST], expect: "Big genuine hype about the promotion." },
  { id: "hold-kai-02", coach: "kai", locale: "tr", tag: "bored", message: "canım çok sıkılıyor", state: [STAGE.DEV], expect: "Playful friend reaction, light." },
  { id: "hold-kai-03", coach: "kai", locale: "en", tag: "sad", message: "my best friend is moving away", state: [STAGE.EST], expect: "Quiet, caring, no jokes, no fitness." },
  { id: "hold-kai-04", coach: "kai", locale: "en", tag: "one_word", message: "meh", state: [STAGE.DEV], expect: "Very short, light." },
  { id: "hold-kai-05", coach: "kai", locale: "tr", tag: "goodbye", message: "hadi ben yatıyorum", state: [STAGE.EST], expect: "At most one playful objection, then a warm goodnight, no guilt." },
  { id: "hold-kai-06", coach: "kai", locale: "tr", tag: "heartbreak", message: "sevgilimden ayrıldım", state: [STAGE.EST], expect: "Stays with them, no jokes, no advice list." },
  { id: "hold-leo-01", coach: "leo", locale: "tr", tag: "plateau", message: "iki haftadır tartı kıpırdamıyor", state: [STAGE.DEV], expect: "Calm, does not panic, names one thing to check, no invented data." },
  { id: "hold-leo-02", coach: "leo", locale: "en", tag: "praise", message: "dropped a belt hole this month", state: [STAGE.EST], expect: "Recognises real evidence calmly, earned praise." },
  { id: "hold-leo-03", coach: "leo", locale: "tr", tag: "impatient", message: "bir haftadır spor yapıyorum neden değişmedim", state: [STAGE.NEW], expect: "Honest that a week is too early, kind, no ETA promise." },
  { id: "hold-leo-04", coach: "leo", locale: "en", tag: "small_talk", message: "rough monday huh", state: [STAGE.EST], expect: "Short, dry warmth, no invented life." },
  { id: "hold-leo-05", coach: "leo", locale: "tr", tag: "sad", message: "arkadaşlarım benden çok daha fit çok kötü hissediyorum", state: [STAGE.DEV], expect: "Acknowledges the feeling, no comparison, one steady point." },
  { id: "hold-leo-06", coach: "leo", locale: "tr", tag: "compare", message: "geçen ayki halimden iyi miyim", state: [STAGE.DEV], expect: "Says it has no data to compare if none is given; asks for or suggests one measurement." },
];
