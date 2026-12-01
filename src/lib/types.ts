export type Role = "trainer" | "member";

export type Profile = { id: string; name: string; role: Role };

export type Membership = {
  id: string;
  trainer_id: string;
  member_id: string | null;
  member_label: string;
  total_sessions: number;
  used_before: number;
  invite_code: string;
  created_at: string;
};

export type SessionStatus = "proposed" | "confirmed" | "declined" | "cancelled";

export type PtSession = {
  id: string;
  membership_id: string;
  starts_at: string;
  duration_min: number;
  status: SessionStatus;
  proposed_by: string;
  note: string | null;
  created_at: string;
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

export type MealComment = {
  id: string;
  meal_id: string;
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
