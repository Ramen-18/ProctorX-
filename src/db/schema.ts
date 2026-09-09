import {
  boolean,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  loginId: varchar("login_id", { length: 64 }).notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name").notNull(),
  role: varchar("role", { length: 16 }).notNull(), // 'admin' | 'student'
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const exams = pgTable("exams", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description").default("").notNull(),
  durationMinutes: integer("duration_minutes").notNull().default(60),
  isActive: boolean("is_active").notNull().default(true),
  maxViolations: integer("max_violations").notNull().default(6),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const questions = pgTable("questions", {
  id: serial("id").primaryKey(),
  examId: integer("exam_id")
    .notNull()
    .references(() => exams.id, { onDelete: "cascade" }),
  orderIndex: integer("order_index").notNull().default(0),
  subject: varchar("subject", { length: 64 }).notNull().default("General"),
  text: text("text").notNull(),
  options: jsonb("options").$type<string[]>().notNull(),
  correctIndex: integer("correct_index").notNull(),
  marks: real("marks").notNull().default(4),
  negativeMarks: real("negative_marks").notNull().default(1),
});

export type AnswerState = {
  selected: number | null;
  marked: boolean;
  visited: boolean;
};

export const attempts = pgTable("attempts", {
  id: serial("id").primaryKey(),
  examId: integer("exam_id")
    .notNull()
    .references(() => exams.id, { onDelete: "cascade" }),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  startedAt: timestamp("started_at").defaultNow().notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  submittedAt: timestamp("submitted_at"),
  status: varchar("status", { length: 24 }).notNull().default("in_progress"), // in_progress | submitted | terminated
  score: real("score"),
  totalMarks: real("total_marks"),
  correctCount: integer("correct_count"),
  wrongCount: integer("wrong_count"),
  answers: jsonb("answers").$type<Record<string, AnswerState>>().notNull().default({}),
});

export const violations = pgTable("violations", {
  id: serial("id").primaryKey(),
  attemptId: integer("attempt_id")
    .notNull()
    .references(() => attempts.id, { onDelete: "cascade" }),
  type: varchar("type", { length: 48 }).notNull(), // face_lost | fullscreen_exit | tab_switch | window_blur | copy_paste | devtools | multi_face
  detail: text("detail").default("").notNull(),
  reason: text("reason"),
  snapshot: text("snapshot"), // base64 webcam evidence
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
