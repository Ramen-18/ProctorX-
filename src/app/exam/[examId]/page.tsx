import ExamRoom from "@/components/ExamRoom";

export default async function ExamPage({ params }: { params: Promise<{ examId: string }> }) {
  const { examId } = await params;
  return <ExamRoom examId={Number(examId)} />;
}
