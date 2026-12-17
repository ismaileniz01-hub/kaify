import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPicker, type TalkId, type TalkText } from "@/lib/form-coach/talk";
import { createVoice, type Voice } from "@/lib/form-coach/voice";

/** The voice of one screen. `talk` picks a line of a group, speaks it and returns it. */
export function useCoachVoice(lang: string) {
  const voice = useRef<Voice | null>(null);
  const [muted, setMuted] = useState(false);
  const [pick] = useState(() => createPicker());

  useEffect(() => {
    const created = createVoice(lang);
    voice.current = created;
    return () => created.close();
  }, [lang]);

  const toggle = useCallback(() => {
    setMuted((before) => {
      voice.current?.mute(!before);
      return !before;
    });
  }, []);

  const talk = useCallback(
    (id: TalkId, text: TalkText): string | null => {
      const line = pick(id, text[id]);
      if (line) voice.current?.talk(line);
      return line;
    },
    [pick],
  );

  return useMemo(() => ({ voice, muted, toggle, talk }), [muted, toggle, talk]);
}

export type CoachVoice = ReturnType<typeof useCoachVoice>;
