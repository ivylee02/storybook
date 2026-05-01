import Anthropic from "@anthropic-ai/sdk";

export type DiscussionReplyInput = {
  question: string;
  answer: string;
  segmentText: string;
  childName?: string;
};

export type DiscussionReply = {
  text: string;
  source: "anthropic" | "fallback";
};

export async function createDiscussionReply({
  question,
  answer,
  segmentText,
  childName = "Ivy",
}: DiscussionReplyInput): Promise<DiscussionReply> {
  if (!process.env.ANTHROPIC_API_KEY) {
    return {
      source: "fallback",
      text:
        answer.trim().length < 12
          ? "Nice start. Can you tell me a little more in English?"
          : `Great thinking, ${childName}. I like how you answered that. Let's connect it back to the story: ${question}`,
    };
  }

  const client = new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY,
  });
  const message = await client.messages.create({
    model: "claude-sonnet-4-5",
    max_tokens: 220,
    temperature: 0.6,
    system:
      "You are a warm English reading companion for a 7-year-old child. Reply in simple encouraging English. If the child used Chinese, briefly restate their idea in simple English. Keep the reply under 60 words and ask one gentle follow-up question.",
    messages: [
      {
        role: "user",
        content: [
          `Story segment:\n${segmentText}`,
          `Question:\n${question}`,
          `Child answer:\n${answer}`,
        ].join("\n\n"),
      },
    ],
  });
  const text = message.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("\n")
    .trim();

  return {
    source: "anthropic",
    text: text || "Great answer. Can you tell me one more detail?",
  };
}

