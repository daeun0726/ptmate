"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import Comments from "@/components/Comments";
import { dayToDate, fmtDate, fmtTime, localDay } from "@/lib/format";
import { errText, notify, useComments, useMeals, useMembership } from "@/lib/queries";
import { supabase } from "@/lib/supabase";
import { MEAL_LABEL, type Comment, type Meal, type MealType, type Profile } from "@/lib/types";

type Props = { mid: string; me: Profile; isTrainer: boolean; names: Record<string, string> };

export default function Meals({ mid, me, isTrainer, names }: Props) {
  const { data, isPending } = useMeals(mid);
  const { data: comments = [] } = useComments(mid);
  const m = useMembership(mid);
  const hasPartner = !!(isTrainer ? m.data?.member_id : m.data?.trainer_id);
  const [open, setOpen] = useState(!isTrainer);

  const byDay = new Map<string, Meal[]>();
  data?.meals.forEach((m) => byDay.set(m.eaten_on, [...(byDay.get(m.eaten_on) ?? []), m]));

  return (
    <div className="space-y-6 pt-3">
      {open ? (
        <MealForm mid={mid} me={me} hasPartner={hasPartner} onClose={isTrainer ? () => setOpen(false) : undefined} />
      ) : (
        <button onClick={() => setOpen(true)} className="w-full rounded-2xl border border-dashed border-line py-3 text-sm font-semibold text-mute">
          + 식단 올리기
        </button>
      )}

      {!isPending && byDay.size === 0 && (
        <p className="py-10 text-center text-sm text-mute">
          {isTrainer ? "회원이 식단을 올리면 여기에 보여요." : "먹은 걸 사진으로 올리면 트레이너가 코멘트를 남겨요."}
        </p>
      )}

      {[...byDay.entries()].map(([day, meals]) => (
        <section key={day}>
          <h2 className="mb-2 text-sm font-bold text-mute">
            {day === localDay() ? "오늘" : fmtDate(dayToDate(day))}
          </h2>
          <ul className="space-y-3">
            {meals
              .sort((a, b) => Object.keys(MEAL_LABEL).indexOf(a.meal_type) - Object.keys(MEAL_LABEL).indexOf(b.meal_type))
              .map((m) => (
                <MealCard
                  key={m.id}
                  meal={m}
                  url={m.photo_path ? data!.urls[m.photo_path] : undefined}
                  comments={comments.filter((c) => c.target_type === "meal" && c.target_id === m.id)}
                  hasPartner={hasPartner}
                  me={me}
                  isTrainer={isTrainer}
                  names={names}
                  mid={mid}
                />
              ))}
          </ul>
        </section>
      ))}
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

function MealForm({ mid, me, hasPartner, onClose }: { mid: string; me: Profile; hasPartner: boolean; onClose?: () => void }) {
  const qc = useQueryClient();
  const [type, setType] = useState<MealType>(guessType);
  const [day, setDay] = useState(localDay());
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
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
    const { error } = await supabase.from("meals").insert({
      membership_id: mid,
      author_id: me.id,
      eaten_on: day,
      meal_type: type,
      photo_path,
      note: note.trim() || null,
    });
    setBusy(false);
    if (error) return setErr(errText(error, "저장하지 못했어요."));
    if (hasPartner) notify(mid, `${MEAL_LABEL[type]} 식단을 올렸어요${note.trim() ? `: ${note.trim()}` : ""}`, "meals");
    setFile(null);
    setPreview(null);
    setNote("");
    setType(guessType());
    qc.invalidateQueries({ queryKey: ["meals", mid] });
    onClose?.();
  };

  return (
    <form onSubmit={submit} className="card space-y-3 p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-bold">식단 올리기</h2>
        <input type="date" value={day} max={localDay()} onChange={(e) => setDay(e.target.value)} className="rounded-lg border border-line px-2 py-1 text-sm" />
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {(Object.keys(MEAL_LABEL) as MealType[]).map((t) => (
          <button
            type="button"
            key={t}
            onClick={() => setType(t)}
            className={`h-10 rounded-lg text-sm font-semibold ${type === t ? "bg-ink text-paper" : "bg-paper text-mute"}`}
          >
            {MEAL_LABEL[t]}
          </button>
        ))}
      </div>
      <label className="block cursor-pointer overflow-hidden rounded-xl border border-dashed border-line bg-paper">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="선택한 식단 사진" className="max-h-72 w-full object-cover" />
        ) : (
          <span className="flex h-28 items-center justify-center text-sm text-mute">사진 선택 또는 촬영</span>
        )}
        <input
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            setFile(f);
            setPreview(f ? URL.createObjectURL(f) : null);
          }}
        />
      </label>
      <textarea
        rows={2}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="메모 (예: 닭가슴살 샐러드, 현미밥 반 공기)"
        className="input resize-none"
      />
      <div className="flex gap-2">
        {onClose && (
          <button type="button" onClick={onClose} className="btn flex-1">
            닫기
          </button>
        )}
        <button disabled={busy} className="btn-pri flex-[2]">
          {busy ? "올리는 중…" : "올리기"}
        </button>
      </div>
      {err && <p className="text-sm text-red-600">{err}</p>}
    </form>
  );
}

function MealCard({
  meal,
  url,
  comments,
  me,
  isTrainer,
  names,
  mid,
  hasPartner,
}: {
  meal: Meal;
  url?: string;
  comments: Comment[];
  me: Profile;
  isTrainer: boolean;
  names: Record<string, string>;
  mid: string;
  hasPartner: boolean;
}) {
  const qc = useQueryClient();
  const [askDelete, setAskDelete] = useState(false);

  const setVerdict = async (v: "good" | "fix") => {
    const next = meal.verdict === v ? null : v;
    const { error } = await supabase.from("meals").update({ verdict: next }).eq("id", meal.id);
    if (!error && next) notify(mid, `${MEAL_LABEL[meal.meal_type]} 식단: ${next === "good" ? "잘했어요 👍" : "보완 필요"}`, "meals");
    qc.invalidateQueries({ queryKey: ["meals", mid] });
  };

  const remove = async () => {
    await supabase.from("meals").delete().eq("id", meal.id);
    qc.invalidateQueries({ queryKey: ["meals", mid] });
  };

  return (
    <li className="card overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url && <img src={url} alt={`${MEAL_LABEL[meal.meal_type]} 식단 사진`} className="max-h-80 w-full object-cover" loading="lazy" />}
      <div className="space-y-3 p-4">
        <div className="flex items-center gap-2">
          <span className="rounded-md bg-paper px-2 py-0.5 text-xs font-bold">{MEAL_LABEL[meal.meal_type]}</span>
          <span className="tabular text-xs text-mute">{fmtTime(meal.created_at)} 업로드</span>
          {meal.verdict && (
            <span
              className={`ml-auto rounded-md px-2 py-0.5 text-xs font-bold ${
                meal.verdict === "good" ? "bg-accent-soft text-accent" : "bg-amber-100 text-amber-800"
              }`}
            >
              {meal.verdict === "good" ? "잘했어요" : "보완 필요"}
            </span>
          )}
        </div>
        {meal.note && <p className="whitespace-pre-wrap">{meal.note}</p>}

        {isTrainer && (
          <div className="flex gap-2">
            {(
              [
                ["good", "잘했어요"],
                ["fix", "보완 필요"],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                onClick={() => setVerdict(v)}
                aria-pressed={meal.verdict === v}
                className={`h-9 flex-1 rounded-lg border text-sm font-semibold ${
                  meal.verdict === v ? "border-accent bg-accent text-white" : "border-line"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {hasPartner && (
          <Comments
            mid={mid}
            type="meal"
            targetId={meal.id}
            comments={comments}
            me={me}
            names={names}
            placeholder={isTrainer ? "코멘트 남기기" : "답글"}
            canNotify
          />
        )}

        {meal.author_id === me.id &&
          (askDelete ? (
            <div className="flex gap-3 text-sm">
              <button onClick={remove} className="font-semibold text-red-600">정말 삭제</button>
              <button onClick={() => setAskDelete(false)} className="text-mute">아니요</button>
            </div>
          ) : (
            <button onClick={() => setAskDelete(true)} className="text-sm text-mute">삭제</button>
          ))}
      </div>
    </li>
  );
}
