/**
 * Design-preview sample conversations (local only, see ./install.ts), in
 * English and Turkish. One made-up person's evening, told to four coaches: the
 * same facts come back in every thread. The app pictures on the site are taken
 * from these screens, so the coaches here say only what the real ones do.
 */
import { TEAM_DECISION_INTENT, teamDecisionText, type TeamDecision } from "@/lib/team/decision";
import type { ChatMessageDTO } from "@/lib/types/domain.types";
import type { InboxCoachDTO } from "@/lib/services/messages.service";

export type PreviewLang = "en" | "tr";
type CoachId = "alex" | "maya" | "leo" | "kai";
type Card = Pick<ChatMessageDTO, "messageType" | "payload">;
type Line = [sender: "user" | "coach", minutesAgo: number, content: string, card?: Card];
type TeamLine = [from: CoachId | "user", minutesAgo: number, content: string | TeamDecision];

function at(minutesAgo: number): string {
  return new Date(Date.now() - minutesAgo * 60_000).toISOString();
}

const DAY = 1_440;

type Exercise = [name: string, sets: number, reps: string];
const week = (days: [day: string, focus: string, exercises: Exercise[]][]): Card => ({
  messageType: "workout_plan",
  payload: {
    ui: {
      days: days.map(([day, focus, exercises]) => ({
        day,
        focus,
        exercises: exercises.map(([name, sets, reps]) => ({ name, sets: String(sets), reps })),
      })),
    },
  },
});

const meal = (calories: number, protein: number, carbs: number, fat: number): Card => ({
  messageType: "analysis",
  payload: {
    data: { calories, protein, carbs, fat },
    confirmation: { pendingId: "preview-meal", summary: "", kind: "meal", calories, protein, carbs, fat },
  },
});

const scan = (overall_score: number, scores: Record<string, number>): Card => ({
  messageType: "score",
  payload: { analysis: { overall_score, scores } },
});

const BEFORE = scan(63, { back: 67, shoulders: 67, upperLegs: 65, biceps: 63, core: 60, chest: 56 });
const NOW = scan(66, { back: 71, shoulders: 68, upperLegs: 68, biceps: 65, core: 62, chest: 58 });

const LINES: Record<PreviewLang, Record<CoachId, Line[]>> = {
  en: {
    alex: [
      ["user", 74, "My knee hurts when I squat. Old thing, it comes back sometimes."],
      ["coach", 73, "Then we stop squatting today. Does it hurt on the stairs too?"],
      ["user", 71, "No, only when I go deep."],
      [
        "coach",
        70,
        "Good to know. Here is your week without squats. If it swells or still hurts in a few days, let a doctor or physio see it.",
        week([
          ["Monday", "Push", [["Bench Press", 3, "8"], ["Overhead Press", 3, "8"], ["Triceps Pushdown", 3, "12"]]],
          ["Wednesday", "Pull", [["Lat Pulldown", 3, "10"], ["Seated Cable Row", 3, "10"], ["Hammer Curl", 3, "12"]]],
          ["Friday", "Legs", [["Glute Bridge", 3, "12"], ["Romanian Deadlift", 3, "10"], ["Leg Curl", 3, "12"]]],
        ]),
      ],
    ],
    maya: [
      ["user", 52, "I had two slices of pizza for lunch."],
      ["coach", 51, "Pizza counts like any other lunch. This is my estimate, shall I add it to today?", meal(570, 24, 72, 20)],
      ["user", 49, "Yes. What should I eat tonight?"],
      [
        "coach",
        48,
        "You have about 555 kcal and 34 g of protein left. Grilled chicken, bulgur and yoghurt gets you there. No peanuts anywhere, I remember.",
      ],
    ],
    leo: [
      ["coach", 14 * DAY + 30, "First scan done. This is your starting point.", BEFORE],
      ["user", 33, "Two weeks later. Same light, same spot."],
      ["coach", 32, "Up three points. Your back moved most. Chest is behind, and Alex already sees that.", NOW],
    ],
    kai: [
      ["coach", 26, "You told me your exam was today. How did it go?"],
      ["user", 24, "Good I think! But I'm completely empty."],
      ["coach", 23, "Then you did what today was for. You checked in this morning, so your streak is safe."],
      ["user", 22, "Should I still train?"],
      ["coach", 21, "Not tonight. Eat something real, sleep early. Alex moves the workout to tomorrow if you tell him."],
    ],
  },
  tr: {
    alex: [
      ["user", 74, "Squat yaparken dizim ağrıyor. Eski bir şey, arada geri geliyor."],
      ["coach", 73, "O zaman bugün squat yok. Merdivende de ağrıyor mu?"],
      ["user", 71, "Hayır, sadece derine inince."],
      [
        "coach",
        70,
        "Bunu bilmem iyi oldu. İşte squat'sız haftan. Şişerse ya da birkaç güne geçmezse bir doktor veya fizyoterapist görsün.",
        week([
          ["Pazartesi", "Push", [["Bench Press", 3, "8"], ["Overhead Press", 3, "8"], ["Triceps Pushdown", 3, "12"]]],
          ["Çarşamba", "Pull", [["Lat Pulldown", 3, "10"], ["Seated Cable Row", 3, "10"], ["Hammer Curl", 3, "12"]]],
          ["Cuma", "Bacak", [["Glute Bridge", 3, "12"], ["Romanian Deadlift", 3, "10"], ["Leg Curl", 3, "12"]]],
        ]),
      ],
    ],
    maya: [
      ["user", 52, "Öğlen iki dilim pizza yedim."],
      ["coach", 51, "Pizza da herhangi bir öğün gibi sayılır. Bu benim tahminim, bugüne ekleyeyim mi?", meal(570, 24, 72, 20)],
      ["user", 49, "Ekle. Akşam ne yesem?"],
      [
        "coach",
        48,
        "Bugün yaklaşık 555 kcal ve 34 g protein hakkın kaldı. Izgara tavuk, bulgur ve yoğurt tam oturur. Hiçbirinde fıstık yok, aklımda.",
      ],
    ],
    leo: [
      ["coach", 14 * DAY + 30, "İlk tarama tamam. Başlangıç noktan bu.", BEFORE],
      ["user", 33, "İki hafta sonra. Aynı ışık, aynı yer."],
      ["coach", 32, "Üç puan yukarıdasın. En çok sırtın gelişmiş. Göğüs geride, Alex de bunu görüyor.", NOW],
    ],
    kai: [
      ["coach", 26, "Sınavın bugündü. Nasıl geçti?"],
      ["user", 24, "İyi geçti galiba! Ama tamamen bittim."],
      ["coach", 23, "Demek bugünün işini yaptın. Sabah girişini de yapmıştın, serin güvende."],
      ["user", 22, "Yine de antrenman yapsam mı?"],
      ["coach", 21, "Bu akşam değil. Düzgün bir şey ye, erken uyu. Alex'e söylersen antrenmanı yarına alır."],
    ],
  },
};

const TEAM: Record<PreviewLang, TeamLine[]> = {
  en: [
    ["kai", 19, "Hi Deniz. All four of us looked at your last seven days: four workouts, food on six days, and a knee you told Alex about. How did the week feel to you?"],
    ["user", 15, "Good, but Wednesday was too much. I was tired and skipped dinner."],
    ["alex", 14, "Then Wednesday becomes your light day. Legs move to Friday, still without squats."],
    ["maya", 14, "Protein was low on exactly that day. Give me one easy dinner on Wednesday and it is solved."],
    ["leo", 13, "Your next photo is due in twelve days. One tired evening changes nothing I can see."],
    ["kai", 13, "Then we agree. Here is what counts until Sunday."],
    [
      "kai",
      13,
      {
        summary: "This week we protect your knee and your energy.",
        priorities: [
          "Light workout on Wednesday, legs on Friday without squats",
          "A quick dinner with 30 g of protein on Wednesday",
          "In bed before midnight on Tuesday",
        ],
      },
    ],
  ],
  tr: [
    ["kai", 19, "Selam Deniz. Dördümüz son yedi gününe baktık: dört antrenman, altı gün yemek kaydı ve Alex'e anlattığın bir diz. Hafta sana nasıl geldi?"],
    ["user", 15, "İyiydi ama çarşamba fazla geldi. Yorgundum, akşam yemeğini de atladım."],
    ["alex", 14, "O zaman çarşamba hafif günün olsun. Bacak cumaya geçiyor, yine squat yok."],
    ["maya", 14, "Protein tam o gün düşmüş. Çarşambaya tek bir kolay akşam yemeği koyalım, iş çözülür."],
    ["leo", 13, "Sıradaki fotoğrafın on iki gün sonra. Yorgun bir akşam benim gördüğüm hiçbir şeyi değiştirmez."],
    ["kai", 13, "O zaman anlaştık. Pazara kadar önemli olan şunlar."],
    [
      "kai",
      13,
      {
        summary: "Bu hafta dizini ve enerjini koruyoruz.",
        priorities: [
          "Çarşamba hafif antrenman, cuma squat'sız bacak",
          "Çarşamba akşamı 30 g proteinli kolay bir yemek",
          "Salı gecesi 12'den önce yatakta",
        ],
      },
    ],
  ],
};

export function previewChats(lang: PreviewLang): Record<CoachId, ChatMessageDTO[]> {
  const rows = (coachId: CoachId) =>
    LINES[lang][coachId].map(([sender, minutesAgo, content, card], i): ChatMessageDTO => ({
      id: `${coachId}-${i}`,
      coachId,
      threadType: "direct",
      sender,
      messageType: card?.messageType ?? "text",
      content,
      payload: card?.payload ?? null,
      createdAt: at(minutesAgo),
    }));
  return { alex: rows("alex"), maya: rows("maya"), leo: rows("leo"), kai: rows("kai") };
}

/** `state` lets the screen be looked at before, during and after a meeting. */
export function previewTeam(lang: PreviewLang, state: string | null): { messages: ChatMessageDTO[] } {
  const lines = TEAM[lang].slice(0, state === "empty" ? 0 : state === "open" ? 1 : undefined);
  return {
    messages: lines.map(([from, minutesAgo, content], i) => ({
      id: `team-${i}`,
      coachId: from === "user" ? null : from,
      threadType: "team",
      sender: from === "user" ? "user" : "coach",
      messageType: "text",
      content: typeof content === "string" ? content : teamDecisionText(content),
      payload: typeof content === "string" ? null : { intent: TEAM_DECISION_INTENT },
      createdAt: at(minutesAgo),
    })),
  };
}

export function previewInbox(lang: PreviewLang): { inbox: InboxCoachDTO[] } {
  const chats = previewChats(lang);
  return {
    inbox: (["alex", "maya", "leo", "kai"] as const).map((coachId) => {
      const last = chats[coachId].at(-1)!;
      return {
        coachId,
        name: coachId.charAt(0).toUpperCase() + coachId.slice(1),
        role: `contact.${coachId}.role`,
        avatarUrl: coachId === "kai" ? "/kai-mascot-v2.png" : `/avatars/${coachId}.webp`,
        preview: last.content ?? "",
        time: "",
        createdAt: last.createdAt,
        unreadCount: coachId === "kai" ? 1 : 0,
      };
    }),
  };
}
