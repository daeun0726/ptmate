export type Role = "trainer" | "member";

export type Profile = { id: string; name: string; role: Role };

export type Membership = {
  id: string;
  trainer_id: string | null;
  member_id: string | null;
  created_by: string;
  member_label: string;
  trainer_label: string;
  total_sessions: number;
  used_before: number;
  late_cancel_hours: number;
  late_cancel_charge: boolean;
  invite_code: string;
  created_at: string;
};

export type SessionStatus = "proposed" | "confirmed" | "declined" | "cancel_requested" | "cancelled";

export type PtSession = {
  id: string;
  membership_id: string;
  starts_at: string;
  duration_min: number;
  status: SessionStatus;
  proposed_by: string;
  note: string | null;
  cancel_requested_by: string | null;
  cancel_reason: string | null;
  late_cancel: boolean;
  charged: boolean;
  created_at: string;
};

export type Slot = {
  id: string;
  trainer_id: string;
  starts_at: string;
  duration_min: number;
  session_id: string | null;
};

export type Message = {
  id: string;
  membership_id: string;
  sender_id: string;
  body: string;
  kind: "text" | "system";
  created_at: string;
};

export type MealType = "breakfast" | "lunch" | "dinner" | "snack";

export type Meal = {
  id: string;
  membership_id: string;
  author_id: string;
  eaten_on: string;
  meal_type: MealType;
  photo_path: string | null;
  note: string | null;
  verdict: "good" | "fix" | null;
  created_at: string;
};

export type SetEntry = { w: number | null; r: number | null };
export type ExerciseEntry = { name: string; sets: SetEntry[] };

export type Workout = {
  id: string;
  membership_id: string;
  author_id: string;
  done_on: string;
  kind: "pt" | "self";
  exercises: ExerciseEntry[];
  memo: string | null;
  created_at: string;
};

export type Homework = {
  id: string;
  membership_id: string;
  created_by: string;
  name: string;
  target: string;
  done: boolean;
  done_at: string | null;
  created_at: string;
};

export type Comment = {
  id: string;
  membership_id: string;
  target_type: "meal" | "workout";
  target_id: string;
  author_id: string;
  body: string;
  created_at: string;
};

export const MEAL_LABEL: Record<MealType, string> = {
  breakfast: "아침",
  lunch: "점심",
  dinner: "저녁",
  snack: "간식",
};
