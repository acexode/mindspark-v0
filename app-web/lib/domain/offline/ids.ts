/** Where a question belongs, read from its id ("sec.subject.topic.subtopic.q001"): a device has no content index to ask. */
export const subtopicOf = (questionId: string): string => questionId.slice(0, questionId.lastIndexOf("."));
export const topicOf = (questionId: string): string => questionId.split(".").slice(0, 3).join(".");
