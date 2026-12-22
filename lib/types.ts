export type Role = "student" | "mentor" | "operator" | "master";
export type User = {
  id: string; email: string; role: Role; is_volunteer: boolean; active: boolean; name: string; nickname: string; usn: string; phone: string;
  course: string; semester: string; typed_email: string; agent_used: string; avatar: string; seat: string; edited_fields: string[];
  profile_completed: boolean; profile_completed_at: Date | null; must_change_password: boolean; inactive_in_sheet: boolean; created_at: Date; mentor_id: string | null;
};
export type FieldType = "short_text" | "long_text" | "url" | "image" | "checklist" | "choice";
export type TaskField = { id: string; type: FieldType; label: string; help?: string; required: boolean; options?: string[]; link?: "github" | "live" | "any" };
export type Weights = { participation: number; mission: number; creativity: number; speed: number };
export type TaskStatus = "draft" | "queued" | "live" | "closed" | "retracted";
export type Task = {
  id: string; mission_number: number | null; title: string; story: string; instructions: string; checklist: string[]; beginner_help: string[];
  starter_prompt: string; fields: TaskField[]; image: string; has_theme_wheel: boolean; max_points: number; weights: Weights; floor_percent: number;
  auto_approve: boolean; status: TaskStatus; queue_order: number; released_at: Date | string | null; duration_seconds: number;
  paused_at: Date | string | null; paused_seconds: number; closed_at: Date | string | null; finalized_at: Date | string | null;
};
export type Answers = Record<string, string | string[]>;
