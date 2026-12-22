import { BadGatewayException, GatewayTimeoutException, type HttpException, UnprocessableEntityException } from "@nestjs/common";

/**
 * Client for any server with the OpenAI chat API: Ollama, LM Studio, llama.cpp, vLLM…
 * The address, key and headers come from the owner's settings.
 */
export interface Connection { baseUrl: string; apiKey: string; headers: { name: string; value: string }[] }
export interface ModelSettings { id: string; name: string; contextWindow: number | null; maxOutput: number | null; effort: string }
export interface ToolCall { id: string; type: "function"; function: { name: string; arguments: string } }
export type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };
export interface ToolSpec { type: "function"; function: { name: string; description: string; parameters: object } }

const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const list = (value: unknown) => Array.isArray(value) ? value.filter(isRecord) : [];

/** "http://127.0.0.1:11434" and "http://127.0.0.1:11434/v1" both work. */
const endpoint = (base: string, path: string) => {
  const url = new URL(base);
  if (url.pathname === "/") url.pathname = "/v1";
  return `${url.href.replace(/\/+$/, "")}/${path}`;
};

/** `unreachable` replaces the usual errors when only the connection is being checked. */
const call = async ({ baseUrl, apiKey, headers }: Connection, path: string, timeout: number, body?: object, unreachable?: () => HttpException) => {
  try {
    return await fetch(endpoint(baseUrl, path), {
      method: body ? "POST" : "GET", signal: AbortSignal.timeout(timeout), redirect: "error",
      headers: {
        "content-type": "application/json", ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
        ...Object.fromEntries(headers.map(({ name, value }) => [name, value])),
      },
      body: body && JSON.stringify(body),
    });
  } catch (error) {
    if (unreachable) throw unreachable();
    if (error instanceof Error && error.name === "TimeoutError") throw new GatewayTimeoutException("AI ใช้เวลานานเกินไป ลองใช้ model ที่เล็กลง หรือถามให้สั้นลง");
    throw new BadGatewayException("ติดต่อ AI ไม่ได้ ตรวจว่าโปรแกรม AI เปิดอยู่และที่อยู่ถูกต้อง");
  }
};

const read = async (response: Response): Promise<Record<string, unknown>> => {
  const body: unknown = await response.json().catch(() => null);
  if (!isRecord(body)) throw new BadGatewayException("ที่อยู่นี้ตอบกลับมาไม่ใช่รูปแบบของ AI ที่รองรับ");
  return body;
};

const refused = (status: number) => [401, 403].includes(status) ? new BadGatewayException("AI ไม่รับคีย์นี้ ตรวจคีย์ API อีกครั้ง") : null;

export const listModels = async (connection: Connection): Promise<string[]> => {
  // A 4xx, because Cloudflare may swap the body of a 502/504 and the reason would be lost.
  const response = await call(connection, "models", 8_000, undefined, () => new UnprocessableEntityException(
    `เซิร์ฟเวอร์ RentFlow ติดต่อ ${new URL(connection.baseUrl).origin} ไม่ได้ ตรวจว่าโปรแกรม AI เปิดอยู่ รับการเชื่อมต่อจากเครื่องอื่น (ไม่ใช่แค่ 127.0.0.1) และไฟร์วอลล์อนุญาต`,
  ));
  if (!response.ok) throw refused(response.status) ?? new BadGatewayException(`AI ตอบกลับด้วยรหัส ${response.status}`);
  return list((await read(response)).data).flatMap((model) => typeof model.id === "string" ? [model.id] : []).sort();
};

const toolCalls = (value: unknown): ToolCall[] => list(value).flatMap((item, index) => {
  if (!isRecord(item.function) || typeof item.function.name !== "string") return [];
  const { name, arguments: input } = item.function;
  return [{
    id: typeof item.id === "string" && item.id ? item.id : `call_${index}`, type: "function" as const,
    function: { name, arguments: typeof input === "string" ? input : JSON.stringify(input ?? {}) },
  }];
});

/** One answer from the model. `unsupported` means the model cannot use tools at all. */
export const complete = async (connection: Connection, model: ModelSettings, messages: ChatMessage[], tools: ToolSpec[], timeout: number) => {
  const response = await call(connection, "chat/completions", timeout, {
    model: model.id, messages, stream: false, ...(tools.length ? { tools } : {}),
    ...(model.maxOutput ? { max_tokens: model.maxOutput } : {}), ...(model.effort ? { reasoning_effort: model.effort } : {}),
  });
  if (!response.ok) {
    if (tools.length && [400, 422, 500, 501].includes(response.status)) return { unsupported: true as const };
    if (response.status === 404) throw new BadGatewayException(`ไม่พบ model "${model.id}" ใน AI ที่ตั้งไว้`);
    throw refused(response.status) ?? new BadGatewayException(`AI ตอบกลับด้วยรหัส ${response.status}`);
  }
  const [choice] = list((await read(response)).choices);
  const message = isRecord(choice?.message) ? choice.message : {};
  // Reasoning models print their thoughts first; people asked for the answer.
  const text = typeof message.content === "string" ? message.content.replace(/<think>[\s\S]*?(?:<\/think>|$)/g, "").trim() : "";
  return { unsupported: false as const, text, calls: toolCalls(message.tool_calls) };
};
