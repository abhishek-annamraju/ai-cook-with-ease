import { describe, expect, it } from "vitest";
import { openRouterSlug } from "./openrouter";

describe("OpenRouter model names", () => {
  it("maps the models the app uses", () => {
    expect(openRouterSlug("anthropic", "claude-haiku-5-5", {})).toBe("anthropic/claude-haiku-5.5");
    expect(openRouterSlug("anthropic", "claude-opus-5-5", {})).toBe("anthropic/claude-opus-5.5");
    expect(openRouterSlug("openai", "gpt-5.4-nano", {})).toBe("openai/gpt-5.4-nano");
    expect(openRouterSlug("openai", "meta-llama/llama-3.3-70b-instruct", {})).toBe("meta-llama/llama-3.3-70b-instruct");
  });
  it("lets the deployment override a name without a code change", () => {
    expect(openRouterSlug("anthropic", "claude-haiku-5-5", { "claude-haiku-5-5": "anthropic/claude-haiku-4.5" })).toBe("anthropic/claude-haiku-4.5");
  });
});
