import { env } from "../../config/env.js";
import { AppError } from "../../utils/AppError.js";

export interface AiChatHistoryMessage {
  role: "user" | "assistant";
  content: string;
}

export interface CallAiCompletionOptions {
  systemPrompt: string;
  userMessage: string;
  imageUrl?: string;
  history?: AiChatHistoryMessage[];
}

export interface AiCompletionResult {
  reply: string;
  needsHumanFollowUp: boolean;
}

export const callAiCompletion = async (
  options: CallAiCompletionOptions
): Promise<AiCompletionResult> => {
  if (!env.OPENROUTER_API_KEY) {
    throw new AppError(
      "AI assistant is temporarily unavailable. Please try again shortly.",
      503
    );
  }

  const hasImage = Boolean(options.imageUrl && options.imageUrl.trim());
  const model = hasImage
    ? env.OPENROUTER_VISION_MODEL
    : env.OPENROUTER_TEXT_MODEL;

  const recentHistory = (options.history || []).slice(-6).map((msg) => ({
    role: msg.role,
    content: msg.content.slice(0, 1200),
  }));

  const userContent = hasImage
    ? [
        { type: "text", text: options.userMessage },
        { type: "image_url", image_url: { url: options.imageUrl!.trim() } },
      ]
    : options.userMessage;

  const messages = [
    { role: "system", content: options.systemPrompt },
    ...recentHistory,
    { role: "user", content: userContent },
  ];

  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://shikhaibd.com",
      "X-Title": "ShikhaiBD AI Assistant",
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.4,
      max_tokens: 900,
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    console.error("[AI Completion Error]:", response.status, errText);
    throw new AppError(
      "AI assistant could not generate a reply right now. Please try again in a moment.",
      502
    );
  }

  const json = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const rawReply = json.choices?.[0]?.message?.content?.trim() || "";

  if (!rawReply) {
    throw new AppError(
      "AI assistant returned an empty response. Please rephrase your question.",
      502
    );
  }

  const needsHumanFollowUp = rawReply.includes("[NEEDS_HUMAN]");
  const cleanedReply = rawReply.replace(/\[NEEDS_HUMAN\]/g, "").trim();

  return {
    reply: cleanedReply,
    needsHumanFollowUp,
  };
};
