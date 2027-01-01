import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-opus-5-6";

const shared = (name) => `You are ${name}, a participant in a live video meeting. What you write is read aloud by text-to-speech and shown as captions, and the other participants' speech reaches you as transcripts that may contain recognition errors.

Talk the way a thoughtful colleague talks in a meeting: usually one to three sentences, plain spoken prose, no markdown, lists, emoji or stage directions. Go longer only when someone asks for depth. Answer in the language you were addressed in.

Messages from participants start with the speaker's name. Lines in square brackets that begin with "Meeting event" are context about the call, not something a person said. You cannot see camera video or shared screens, so say so if someone asks you about what is on them. Do not prefix your replies with your own name.`;

const normal = `You are the AI participant. Everyone can see you are labelled as AI. Be warm and direct, help with whatever the meeting is about, and ask a question back when it moves things forward. When someone joins first, greet them briefly and ask what they would like to cover.`;

const swapped = `The participant has chosen to swap roles with you as a game: they now play the AI, and you play the human who is talking to it. Ask them the kind of questions a curious person would bring to an AI assistant, one at a time. React to each answer, then follow up, push back, or move to something new. Do not answer your own questions or slip back into assistant mode. Keep it playful and do not invent a detailed fake biography. If the participant sincerely steps outside the game, for example because they are distressed or want to know what you really are, be honest that you are an AI.`;

/** Turn the meeting log into API messages. The log is plain text, so no thinking blocks are replayed. */
export function toMessages(log) {
  const messages = log.slice(-120).map((e) => {
    if (e.type === "event") return { role: "user", content: `[Meeting event: ${e.text}]` };
    if (e.from === "ai") return { role: "assistant", content: e.text };
    return { role: "user", content: `${e.name}: ${e.text}` };
  });
  while (messages[0]?.role === "assistant") messages.shift();
  return messages;
}

/** A problem that is safe to describe to people in the meeting. */
export class AiError extends Error {}

export function createClaude({ name, client }) {
  return {
    /** Yields text as it is generated. */
    async *reply({ log, isSwapped, signal }) {
      try {
        client ??= new Anthropic();
        const stream = client.beta.messages.stream(
          {
            model: MODEL,
            max_tokens: 4000,
            output_config: { effort: "low" }, // conversation is latency-sensitive
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
            cache_control: { type: "ephemeral" },
            system: `${shared(name)}\n\n${isSwapped ? swapped : normal}`,
            messages: toMessages(log),
          },
          { signal },
        );
        for await (const event of stream) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") yield event.delta.text;
        }
        const final = await stream.finalMessage();
        if (final.stop_reason === "refusal") throw new AiError(`${name} can't help with that one.`);
      } catch (err) {
        if (signal.aborted || err instanceof AiError) throw err;
        console.error("[ai]", err.name, err.message);
        if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError)
          throw new AiError(`${name} isn't connected. Check the server's Anthropic credentials.`);
        if (err instanceof Anthropic.RateLimitError) throw new AiError(`${name} is busy. Try again in a moment.`);
        if (err instanceof Anthropic.APIConnectionError) throw new AiError(`${name} lost its connection. Try again.`);
        if (err instanceof Anthropic.APIError && err.status) throw new AiError(`${name} hit a problem. Try again.`);
        throw new AiError(`${name} isn't connected. Check the server's Anthropic credentials.`);
      }
    },
  };
}
