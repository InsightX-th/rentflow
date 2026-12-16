export interface AssistantTurn { role: "user" | "assistant"; content: string }

/** Shared, so the conversation stays while people move between pages. */
export const useAssistant = () => ({
  open: useState("assistant-open", () => false),
  turns: useState<AssistantTurn[]>("assistant-turns", () => []),
  waiting: useState("assistant-waiting", () => false),
  fault: useState("assistant-fault", () => ""),
});
