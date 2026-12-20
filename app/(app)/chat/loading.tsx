import { ChatBubbleSkeleton } from "@/components/chat/ChatBubbleSkeleton";

export default function ChatLoading() {
  return (
    <div className="phone-shell flex flex-col">
      <ChatBubbleSkeleton withHeader />
    </div>
  );
}
