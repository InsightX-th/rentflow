/** A change the assistant proposed; nothing is saved until the person confirms it. */
export interface AssistantProposal { id: string; method: string; path: string; summary: string; body: unknown; expiresAt: string; state?: "done" | "rejected" | "failed" }
export interface AssistantTurn { role: "user" | "assistant"; content: string; actions?: AssistantProposal[] }

/** Shared, so the conversation stays while people move between pages. */
export const useAssistant = () => ({
  open: useState("assistant-open", () => false),
  turns: useState<AssistantTurn[]>("assistant-turns", () => []),
  waiting: useState("assistant-waiting", () => false),
  fault: useState("assistant-fault", () => ""),
});
