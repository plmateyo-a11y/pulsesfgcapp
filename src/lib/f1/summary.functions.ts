import { createServerFn } from "@tanstack/react-start";
import { generateResponse, GatewayError, PaymentRequiredError, RateLimitError } from "@lovable.dev/ai-gateway";

export const summarizeRace = createServerFn({ method: "POST" })
  .validator((input: { facts: string }) => {
    if (typeof input?.facts !== "string" || !input.facts.trim() || input.facts.length > 20000) throw new Error("Invalid race data");
    return input;
  })
  .handler(async ({ data }) => {
    try {
      const res = await generateResponse({
        model: "openai/gpt-5.6-luna",
        instructions:
          "You are a Formula 1 journalist. Write a short race report (110-160 words, 2 short paragraphs, plain text, no headings or markdown). Cover the winner, the key battles and position gains/losses, notable retirements, and how the championship points changed. Use only the facts provided; never invent details.",
        input: data.facts,
      });
      const text = res.output
        .flatMap((o) => (o.type === "message" ? o.content : []))
        .map((c) => (c.type === "output_text" ? c.text : ""))
        .join("\n")
        .trim();
      if (!text) return { summary: null, error: "The AI returned no text. Please try again." };
      return { summary: text, error: null };
    } catch (e) {
      console.error("summarizeRace failed", e);
      if (e instanceof PaymentRequiredError) return { summary: null, error: "AI credits have run out. Add credits to your workspace and try again." };
      if (e instanceof RateLimitError) return { summary: null, error: "Too many requests right now. Please wait a moment and try again." };
      if (e instanceof GatewayError) return { summary: null, error: "The AI couldn't write the summary right now. Please try again." };
      return { summary: null, error: "Something went wrong while writing the summary." };
    }
  });
