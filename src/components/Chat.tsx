"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ArrowUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { fmtDate, fmtTime } from "@/lib/format";
import { notify, useMessages } from "@/lib/queries";
import { supabase } from "@/lib/supabase";
import type { Message, Profile } from "@/lib/types";

export default function Chat({ mid, me, names }: { mid: string; me: Profile; names: Record<string, string> }) {
  const qc = useQueryClient();
  const { data = [], isPending } = useMessages(mid);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [data.length]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setSending(true);
    const temp: Message = { id: `tmp-${Date.now()}`, membership_id: mid, sender_id: me.id, body, kind: "text", created_at: new Date().toISOString() };
    qc.setQueryData<Message[]>(["messages", mid], (prev = []) => [...prev, temp]);
    setText("");
    const { error } = await supabase.from("messages").insert({ membership_id: mid, sender_id: me.id, body });
    setSending(false);
    if (error) setText(body);
    else notify(mid, body, "chat");
    qc.invalidateQueries({ queryKey: ["messages", mid] });
  };

  return (
    <div className="pt-2">
      {!isPending && data.length === 0 && (
        <p className="py-16 text-center text-[14px] text-mute">아직 대화가 없어요. 일정을 제안하거나 확정하면 여기에도 기록이 남아요.</p>
      )}
      <ul className="space-y-1.5 pb-20">
        {data.map((m, i) => {
          const prev = data[i - 1];
          const day = fmtDate(m.created_at);
          const showDay = i === 0 || day !== fmtDate(prev.created_at);
          const mine = m.sender_id === me.id;
          const grouped = !showDay && prev && prev.sender_id === m.sender_id && prev.kind === "text" && m.kind === "text";
          return (
            <li key={m.id} className={grouped ? "" : "pt-2"}>
              {showDay && (
                <div className="my-4 flex justify-center">
                  <span className="rounded-full bg-paper px-3 py-1 text-[12px] font-medium text-mute">{day}</span>
                </div>
              )}
              {m.kind === "system" ? (
                <p className="mx-auto max-w-[85%] text-center text-[12px] leading-relaxed text-mute">
                  <b className="font-semibold text-[#52525b]">{names[m.sender_id] ?? ""}</b> · {m.body}
                </p>
              ) : (
                <div className={`flex items-end gap-1.5 ${mine ? "flex-row-reverse" : ""}`}>
                  <div
                    className={`max-w-[75%] rounded-[18px] px-3.5 py-2 text-[15px] leading-snug break-words whitespace-pre-wrap ${
                      mine ? "bg-ink text-white" : "bg-paper"
                    } ${m.id.startsWith("tmp-") ? "opacity-60" : ""}`}
                  >
                    {m.body}
                  </div>
                  <span className="tabular shrink-0 pb-0.5 text-[11px] text-[#a1a1aa]">{fmtTime(m.created_at)}</span>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <div ref={bottom} />
      <form onSubmit={send} className="fixed inset-x-0 bottom-[calc(58px+env(safe-area-inset-bottom))] z-20 border-t border-line bg-white">
        <div className="mx-auto flex max-w-md items-end gap-2 px-4 py-2">
          <textarea
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder="메시지 보내기"
            aria-label="메시지"
            className="max-h-32 min-h-10 flex-1 resize-none rounded-[20px] bg-paper px-4 py-2.5 text-[15px] leading-5 outline-none placeholder:text-[#a1a1aa]"
          />
          <button disabled={sending || !text.trim()} aria-label="전송"
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-ink text-white disabled:bg-[#d4d4d8]">
            <ArrowUp className="size-5" strokeWidth={2.5} />
          </button>
        </div>
      </form>
    </div>
  );
}
