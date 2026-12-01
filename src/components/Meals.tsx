"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Camera, MoreHorizontal, Plus, Utensils } from "lucide-react";
import { useState } from "react";
import Comments from "@/components/Comments";
import { Badge, Button, Divider, Empty, ErrorText, Fab, Field, inputCls, Section, Segmented, Sheet } from "@/components/ui";
import { dayToDate, fmtDate, fmtTime, localDay } from "@/lib/format";
import { errText, notify, useComments, useMeals, useMembership } from "@/lib/queries";
import { supabase } from "@/lib/supabase";
import { MEAL_LABEL, type Comment, type Meal, type MealType, type Profile } from "@/lib/types";

type Props = { mid: string; me: Profile; isTrainer: boolean; names: Record<string, string> };
const ORDER = Object.keys(MEAL_LABEL);

export default function Meals({ mid, me, isTrainer, names }: Props) {
  const { data, isPending } = useMeals(mid);
  const { data: comments = [] } = useComments(mid);
  const m = useMembership(mid);
  const hasPartner = !!(isTrainer ? m.data?.member_id : m.data?.trainer_id);
  const [open, setOpen] = useState(false);

  const byDay = new Map<string, Meal[]>();
  data?.meals.forEach((x) => byDay.set(x.eaten_on, [...(byDay.get(x.eaten_on) ?? []), x]));
  const days = [...byDay.entries()];

  return (
    <div>
      {!isPending && days.length === 0 && (
        <Empty
          icon={<Utensils className="size-9" strokeWidth={1.5} />}
          title="아직 올린 식단이 없어요"
          sub={isTrainer ? "회원이 식단을 올리면 여기에 보여요." : "먹은 걸 사진으로 올리면 트레이너가 평가와 코멘트를 남겨요."}
        />
      )}

      {days.map(([day, meals], di) => (
        <div key={day}>
          {di > 0 && <Divider />}
          <Section title={day === localDay() ? "오늘" : fmtDate(dayToDate(day))}>
            <div className="space-y-6">
              {[...meals]
                .sort((a, b) => ORDER.indexOf(a.meal_type) - ORDER.indexOf(b.meal_type))
                .map((x) => (
                  <MealPost
                    key={x.id}
                    meal={x}
                    url={x.photo_path ? data!.urls[x.photo_path] : undefined}
                    comments={comments.filter((c) => c.target_type === "meal" && c.target_id === x.id)}
                    me={me}
                    isTrainer={isTrainer}
                    names={names}
                    mid={mid}
                    hasPartner={hasPartner}
                  />
                ))}
            </div>
          </Section>
        </div>
      ))}

      <Fab onClick={() => setOpen(true)} icon={<Plus className="size-5" />} label="식단 올리기" />
      {open && <MealForm mid={mid} me={me} hasPartner={hasPartner} onClose={() => setOpen(false)} />}
    </div>
  );
}

/** 휴대폰 사진은 크기가 커서 업로드 전에 긴 변 1280px JPEG로 줄인다 */
async function shrink(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise((res) => c.toBlob((b) => res(b ?? file), "image/jpeg", 0.82));
  } catch {
    return file;
  }
}

function guessType(): MealType {
  const h = new Date().getHours();
  return h < 10 ? "breakfast" : h < 15 ? "lunch" : h < 21 ? "dinner" : "snack";
}

function MealForm({ mid, me, hasPartner, onClose }: { mid: string; me: Profile; hasPartner: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [type, setType] = useState<MealType>(guessType);
  const [day, setDay] = useState(localDay());
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const submit = async () => {
    if (!file && !note.trim()) return setErr("사진이나 메모 중 하나는 있어야 해요.");
    setBusy(true);
    setErr("");
    let photo_path: string | null = null;
    if (file) {
      const blob = await shrink(file);
      photo_path = `${mid}/${crypto.randomUUID()}.jpg`;
      const { error } = await supabase.storage.from("meals").upload(photo_path, blob, { contentType: "image/jpeg" });
      if (error) {
        setBusy(false);
        return setErr("사진을 올리지 못했어요.");
      }
    }
    const { error } = await supabase
      .from("meals")
      .insert({ membership_id: mid, author_id: me.id, eaten_on: day, meal_type: type, photo_path, note: note.trim() || null });
    setBusy(false);
    if (error) return setErr(errText(error, "저장하지 못했어요."));
    if (hasPartner) notify(mid, `${MEAL_LABEL[type]} 식단을 올렸어요${note.trim() ? `: ${note.trim()}` : ""}`, "meals");
    qc.invalidateQueries({ queryKey: ["meals", mid] });
    onClose();
  };

  return (
    <Sheet title="식단 올리기" onClose={onClose} full footer={<Button block disabled={busy} onClick={submit}>{busy ? "올리는 중…" : "올리기"}</Button>}>
      <div className="space-y-5">
        <label className="block cursor-pointer overflow-hidden rounded-xl bg-paper">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="선택한 식단 사진" className="aspect-square w-full object-cover" />
          ) : (
            <span className="flex aspect-[4/3] flex-col items-center justify-center gap-2 text-mute">
              <Camera className="size-8" strokeWidth={1.5} />
              <span className="text-[14px] font-medium">사진 선택 또는 촬영</span>
            </span>
          )}
          <input type="file" accept="image/*" className="hidden" onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            setFile(f);
            setPreview(f ? URL.createObjectURL(f) : null);
          }} />
        </label>
        <Segmented options={(ORDER as MealType[]).map((t) => [t, MEAL_LABEL[t]])} value={type} onChange={setType} />
        <Field label="날짜"><input type="date" value={day} max={localDay()} onChange={(e) => setDay(e.target.value)} className={inputCls} /></Field>
        <Field label="메모">
          <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000}
            placeholder="예: 닭가슴살 샐러드, 현미밥 반 공기"
            className="w-full resize-none rounded-lg border border-transparent bg-paper p-3.5 text-base outline-none placeholder:text-[#a1a1aa] focus:border-ink focus:bg-white" />
        </Field>
        <ErrorText>{err}</ErrorText>
      </div>
    </Sheet>
  );
}

function MealPost({ meal, url, comments, me, isTrainer, names, mid, hasPartner }: {
  meal: Meal; url?: string; comments: Comment[]; me: Profile; isTrainer: boolean; names: Record<string, string>; mid: string; hasPartner: boolean;
}) {
  const qc = useQueryClient();
  const [menu, setMenu] = useState(false);

  const setVerdict = async (v: "good" | "fix") => {
    const next = meal.verdict === v ? null : v;
    const { error } = await supabase.from("meals").update({ verdict: next }).eq("id", meal.id);
    if (!error && next) notify(mid, `${MEAL_LABEL[meal.meal_type]} 식단: ${next === "good" ? "잘했어요" : "보완 필요"}`, "meals");
    qc.invalidateQueries({ queryKey: ["meals", mid] });
  };

  return (
    <article>
      <div className="mb-2.5 flex items-center gap-2">
        <span className="text-[15px] font-bold">{MEAL_LABEL[meal.meal_type]}</span>
        <span className="tabular text-[13px] text-mute">{fmtTime(meal.created_at)}</span>
        {meal.verdict && <Badge tone={meal.verdict === "good" ? "solid" : "outline"}>{meal.verdict === "good" ? "잘했어요" : "보완 필요"}</Badge>}
        {meal.author_id === me.id && (
          <button onClick={() => setMenu(true)} aria-label="더보기" className="-mr-2 ml-auto flex size-8 items-center justify-center rounded-md text-mute active:bg-paper">
            <MoreHorizontal className="size-5" />
          </button>
        )}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url && <img src={url} alt={`${MEAL_LABEL[meal.meal_type]} 식단 사진`} className="aspect-[4/3] w-full rounded-lg bg-paper object-cover" loading="lazy" />}
      {meal.note && <p className="mt-2.5 text-[15px] leading-relaxed whitespace-pre-wrap">{meal.note}</p>}

      {isTrainer && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button size="sm" variant={meal.verdict === "good" ? "primary" : "outline"} aria-pressed={meal.verdict === "good"} onClick={() => setVerdict("good")}>잘했어요</Button>
          <Button size="sm" variant={meal.verdict === "fix" ? "primary" : "outline"} aria-pressed={meal.verdict === "fix"} onClick={() => setVerdict("fix")}>보완 필요</Button>
        </div>
      )}
      {hasPartner && (
        <div className="mt-3">
          <Comments mid={mid} type="meal" targetId={meal.id} comments={comments} me={me} names={names} placeholder={isTrainer ? "코멘트 남기기" : "답글 남기기"} canNotify />
        </div>
      )}
      {menu && (
        <Sheet title="식단" onClose={() => setMenu(false)}>
          <Button block variant="danger" onClick={async () => {
            await supabase.from("meals").delete().eq("id", meal.id);
            qc.invalidateQueries({ queryKey: ["meals", mid] });
            setMenu(false);
          }}>삭제</Button>
        </Sheet>
      )}
    </article>
  );
}
