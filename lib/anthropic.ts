import Anthropic from "@anthropic-ai/sdk";

const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";

let client: Anthropic | null = null;
function get(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set");
  if (!client) client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  return client;
}

export async function askText(prompt: string, maxTokens = 4000): Promise<string> {
  const r = await get().messages.create({
    model: MODEL,
    max_tokens: maxTokens,
    messages: [{ role: "user", content: prompt }],
  });
  return r.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
}

/** Asks for JSON and insists on getting it. Throws rather than returning junk. */
export async function askJson<T = any>(prompt: string, maxTokens = 4000): Promise<T> {
  const text = await askText(
    prompt + "\n\nReturn only the JSON object. No prose before or after it, no code fence.",
    maxTokens
  );
  const match = text.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
  if (!match) throw new Error("the model did not return JSON");
  return JSON.parse(match[0]) as T;
}
