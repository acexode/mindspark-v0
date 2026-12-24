/** What a parent can and can't see, in the same words wherever either side is told. */
export const PARENT_SEES = ["The days they study, and which lessons", "How each subject is going, and what needs more practice", "Exam readiness, and marks in class tests once they close", "The progress report"] as const;

export const PARENT_NEVER_SEES = "Chats with the tutor, homework, study notes, boards and interview practice stay private. No parent can open them.";

/** What a university student may choose to share, one at a time. */
export const SHARE_CHOICES = [
  { key: "studyDays", label: "Study days", hint: "Which days you studied" },
  { key: "results", label: "Results and GPA", hint: "The grades you've typed in" },
  { key: "report", label: "Progress report", hint: "How each course is going, and your report to print" },
] as const;

/** Left out of the file a parent downloads. */
export const LEFT_OUT_OF_DOWNLOAD = "tutor chats, homework, study notes, boards, interview practice, and what they wrote for Teach Me Back";
