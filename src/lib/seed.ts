import { db } from "@/db";
import { users, exams, questions } from "@/db/schema";
import { hashPassword } from "@/lib/auth";

let seeded = false;

const sampleQuestions: {
  subject: string;
  text: string;
  options: string[];
  correctIndex: number;
}[] = [
  {
    subject: "Physics",
    text: "A particle moves in a circle of radius 5 cm with constant speed and time period 0.2π s. The acceleration of the particle is:",
    options: ["25 m/s²", "36 m/s²", "5 m/s²", "15 m/s²"],
    correctIndex: 2,
  },
  {
    subject: "Physics",
    text: "The dimensional formula of Planck's constant is:",
    options: ["[ML²T⁻¹]", "[ML²T⁻²]", "[MLT⁻¹]", "[ML²T⁻³]"],
    correctIndex: 0,
  },
  {
    subject: "Physics",
    text: "A body is projected at an angle of 45° with the horizontal. The ratio of maximum height to the range is:",
    options: ["1:1", "1:2", "1:4", "2:1"],
    correctIndex: 2,
  },
  {
    subject: "Physics",
    text: "The equivalent resistance between two points of three 6 Ω resistors connected in parallel is:",
    options: ["18 Ω", "6 Ω", "3 Ω", "2 Ω"],
    correctIndex: 3,
  },
  {
    subject: "Chemistry",
    text: "The IUPAC name of CH₃—CH(CH₃)—CH₂—CHO is:",
    options: ["2-methylbutanal", "3-methylbutanal", "Pentanal", "2-methylpropanal"],
    correctIndex: 1,
  },
  {
    subject: "Chemistry",
    text: "Which of the following has the highest first ionisation enthalpy?",
    options: ["Na", "Mg", "Al", "Si"],
    correctIndex: 3,
  },
  {
    subject: "Chemistry",
    text: "The hybridisation of the central atom in SF₆ is:",
    options: ["sp³", "sp³d", "sp³d²", "dsp²"],
    correctIndex: 2,
  },
  {
    subject: "Chemistry",
    text: "The pH of a 0.001 M HCl solution is:",
    options: ["1", "2", "3", "11"],
    correctIndex: 2,
  },
  {
    subject: "Mathematics",
    text: "If the roots of x² − kx + 16 = 0 are equal, then the value of k is:",
    options: ["±4", "±8", "±16", "±2"],
    correctIndex: 1,
  },
  {
    subject: "Mathematics",
    text: "The value of lim(x→0) (sin 5x)/(3x) is:",
    options: ["0", "1", "5/3", "3/5"],
    correctIndex: 2,
  },
  {
    subject: "Mathematics",
    text: "The number of ways to arrange the letters of the word 'EXAM' is:",
    options: ["12", "24", "16", "20"],
    correctIndex: 1,
  },
  {
    subject: "Mathematics",
    text: "If A is a 3×3 matrix with |A| = 5, then |2A| equals:",
    options: ["10", "20", "40", "80"],
    correctIndex: 2,
  },
];

export async function ensureSeed() {
  if (seeded) return;
  const existing = await db.select({ id: users.id }).from(users).limit(1);
  if (existing.length > 0) {
    seeded = true;
    return;
  }

  await db.insert(users).values([
    {
      loginId: "ADMIN001",
      passwordHash: hashPassword("admin@123"),
      name: "Exam Administrator",
      role: "admin",
    },
    {
      loginId: "STU240001",
      passwordHash: hashPassword("student@123"),
      name: "Rahul Sharma",
      role: "student",
    },
  ]);

  const [exam] = await db
    .insert(exams)
    .values({
      title: "JEE Main Mock Test — Paper 1 (PCM)",
      description:
        "Full-syllabus mock test for JEE Main. Each question carries +4 marks for a correct answer and −1 for an incorrect answer.",
      durationMinutes: 30,
      isActive: true,
      maxViolations: 6,
    })
    .returning();

  await db.insert(questions).values(
    sampleQuestions.map((q, i) => ({
      examId: exam.id,
      orderIndex: i,
      subject: q.subject,
      text: q.text,
      options: q.options,
      correctIndex: q.correctIndex,
      marks: 4,
      negativeMarks: 1,
    }))
  );

  seeded = true;
}
