/**
 * Design-preview sample conversations (local only, see ./install.ts). The
 * wording is placeholder copy for laying out the chat screens; it is not
 * shown anywhere a real account is signed in.
 */
import type { ChatMessageDTO } from "@/lib/types/domain.types";
import type { InboxCoachDTO } from "@/lib/services/messages.service";

type Line = [sender: "user" | "coach", minutesAgo: number, content: string];

function at(minutesAgo: number): string {
  return new Date(Date.now() - minutesAgo * 60_000).toISOString();
}

function thread(coachId: string, lines: Line[]): ChatMessageDTO[] {
  return lines.map(([sender, minutesAgo, content], i) => ({
    id: `${coachId}-${i}`,
    coachId,
    threadType: "direct",
    sender,
    messageType: "text",
    content,
    payload: null,
    createdAt: at(minutesAgo),
  }));
}

export const PREVIEW_CHATS: Record<string, ChatMessageDTO[]> = {
  alex: thread("alex", [
    ["coach", 190, "Bugün bacak günü. 4 set squat, 3 set Romanian deadlift, sonra 10 dakika yürüyüş."],
    ["user", 185, "Squat'ta dizim biraz içe kaçıyor, ne yapmalıyım?"],
    ["coach", 184, "Ağırlığı %10 düşür, inerken dizlerini ayak parmaklarının yönüne it. Bir set boyunca yavaş in: 3 saniye."],
    ["user", 60, "Bitti, son set zordu ama temiz gitti."],
    ["coach", 58, "Güzel. 4 antrenmanla haftalık hedefin tamam. Yarın hafif mobilite yeterli."],
  ]),
  maya: thread("maya", [
    ["user", 240, "Öğlen tavuklu salata yedim, yanında bir dilim ekmek."],
    ["coach", 238, "Kaydettim: yaklaşık 520 kcal, 38 g protein. Akşam için 40 g protein daha iyi olur."],
    ["user", 30, "Akşam ne yesem?"],
    ["coach", 29, "Fırında somon, bulgur ve yoğurt. Su hedefinin %70'indesin, iki bardak daha."],
  ]),
  leo: thread("leo", [
    ["coach", 2880, "Geçen haftaki taramana göre duruşun dengeli; omuzlar hafif önde."],
    ["user", 2870, "Bunu nasıl düzeltirim?"],
    ["coach", 2869, "Günde iki kez 30 saniye kapı eşiği göğüs esnetmesi ve face pull ekle. İki hafta sonra yeniden tarayalım."],
  ]),
  kai: thread("kai", [
    ["coach", 15, "23 gün oldu! Serini korumak için bugün kontrolü yaptın, harika."],
    ["user", 12, "Bugün biraz yorgunum."],
    ["coach", 11, "O zaman kısa bir yürüyüş ve erken uyku. Yarın Alex'le planına devam edersin."],
  ]),
};

export const PREVIEW_INBOX: { inbox: InboxCoachDTO[] } = {
  inbox: (["alex", "maya", "leo", "kai"] as const).map((coachId) => {
    const last = PREVIEW_CHATS[coachId][PREVIEW_CHATS[coachId].length - 1];
    return {
      coachId,
      name: coachId.charAt(0).toUpperCase() + coachId.slice(1),
      role: `contact.${coachId}.role`,
      avatarUrl: coachId === "kai" ? "/kai-mascot-v2.png" : `/avatars/${coachId}.webp`,
      preview: last.content ?? "",
      time: "",
      createdAt: last.createdAt,
      unreadCount: coachId === "maya" ? 1 : 0,
    };
  }),
};
