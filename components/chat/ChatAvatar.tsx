import type { ReactNode } from "react";
import Image from "next/image";
import { User } from "lucide-react";
import { chatUserInitials, isChatUserPhoto } from "@/lib/chat/chat-avatar";

/**
 * Fixed slot so bubbles stay aligned whether or not the avatar shows: 32px
 * for the user, 40px for the coach so their pose still reads.
 */
export function ChatAvatarSlot({ children, coach = false }: { children?: ReactNode; coach?: boolean }) {
  return (
    <div className={`flex shrink-0 self-end ${coach ? "h-10 w-10" : "h-8 w-8"}`} aria-hidden>
      {children}
    </div>
  );
}

/**
 * Coach art is a full-length character sprite in a pose (thinking with a
 * "…" cloud while a reply is prepared, presenting once it lands). It is
 * framed in a round, coach-lit portrait cropped to the upper body so the pose
 * still reads; a new pose pops in.
 */
export function CoachChatAvatar({ src }: { src: string }) {
  return (
    <div className="contact-avatar chat-coach-face h-10 w-10">
      <Image
        key={src}
        src={src}
        alt=""
        width={80}
        height={80}
        unoptimized
        className="chat-coach-face__img"
      />
    </div>
  );
}

/** Real profile photo, else initials — never the brand logo. */
export function UserChatAvatar({
  src,
  name,
}: {
  src: string | null | undefined;
  name: string | null | undefined;
}) {
  if (isChatUserPhoto(src)) {
    return (
      <div className="h-8 w-8 overflow-hidden rounded-full ring-1 ring-white/15">
        <Image
          src={src}
          alt=""
          width={32}
          height={32}
          unoptimized
          className="h-full w-full object-cover"
        />
      </div>
    );
  }
  const initials = chatUserInitials(name);
  return (
    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-[11px] font-bold tracking-wide text-white ring-1 ring-white/15">
      {initials || <User className="h-4 w-4 text-zinc-300" />}
    </div>
  );
}
