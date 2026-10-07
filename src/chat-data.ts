export type ChatMessage = {
  id: string; text: string; studentId: string; studentName: string; parentUid: string;
  parentName: string; senderUid: string; senderRole: "parent" | "driver"; createdAt: number;
};

export function normalizeChatText(text: string): string {
  const value = text.trim();
  if (!value) throw new Error("Enter a message before sending.");
  if (value.length > 2000) throw new Error("Messages can contain up to 2,000 characters.");
  return value;
}

export function chatMessages(records: unknown): ChatMessage[] {
  if (!records || typeof records !== "object" || Array.isArray(records)) return [];
  return Object.entries(records).flatMap(([id, value]) => {
    if (!value || typeof value !== "object") return [];
    const message = value as Omit<ChatMessage, "id">;
    if (typeof message.text !== "string" || !message.text.trim() || message.text.length > 2000 || typeof message.studentName !== "string" || typeof message.studentId !== "string" || !Number.isFinite(message.createdAt) || message.createdAt < 0 || !["parent", "driver"].includes(message.senderRole)) return [];
    return [{ ...message, id }];
  }).sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
}
