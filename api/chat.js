import Anthropic from "@anthropic-ai/sdk";

// `fallbacks` marks the models whose refused requests the API can re-run on
// another model. Haiku 5.5 has no such fallback.
const MODELS = [
  { id: "claude-opus-5-5", label: "Opus 5.5", fallbacks: true },
  { id: "claude-sonnet-5-5", label: "Sonnet 5.5", fallbacks: true },
  { id: "claude-haiku-5-5", label: "Haiku 5.5", fallbacks: false },
];

// Vercel stops a function after 300 seconds, so a reply has to fit inside that.
const MAX_TOKENS = 16000;

const SPEND_LIMIT_CODES = new Set([
  "enforced_spend_limit_reached",
  "contract_spend_limit_reached",
  "linked_organization_spend_limit_reached",
]);

function parseChat(body) {
  const model = MODELS.find(({ id }) => id === body?.model);
  const messages = body?.messages;
  const valid =
    model &&
    Array.isArray(messages) &&
    messages.every(
      (message) =>
        (message?.role === "user" || message?.role === "assistant") &&
        typeof message.content === "string" &&
        message.content.trim() !== "",
    ) &&
    messages.at(-1)?.role === "user";
  return valid
    ? { model, messages: messages.map(({ role, content }) => ({ role, content })) }
    : null;
}

function explain(error) {
  if (error instanceof Anthropic.CredentialsError) {
    return "This page has no API key yet. Its owner needs to set ANTHROPIC_API_KEY.";
  }
  if (!(error instanceof Anthropic.APIError)) {
    return "This page's server hit an unexpected problem.";
  }
  if (SPEND_LIMIT_CODES.has(error.errorCode)) {
    return "This page has used up its budget for the month.";
  }
  if (
    error instanceof Anthropic.AuthenticationError ||
    error instanceof Anthropic.PermissionDeniedError
  ) {
    return "This page's API key was rejected. Tell the person who shared the page.";
  }
  if (error instanceof Anthropic.RateLimitError) {
    return "Too many messages at once. Wait a moment, then try again.";
  }
  if (error instanceof Anthropic.APIConnectionError || error.status >= 500) {
    return "Claude could not be reached. Try again in a moment.";
  }
  // Other 4xx replies carry the API's own explanation, such as a workspace
  // that reached its spend limit or a conversation that grew too long.
  return error.apiMessage ?? "Claude could not answer that request.";
}

export function GET() {
  return Response.json({ models: MODELS.map(({ id, label }) => ({ id, label })) });
}

export async function POST(request) {
  const chat = parseChat(await request.json().catch(() => null));
  if (!chat) return Response.json({ error: "Bad request." }, { status: 400 });

  const upstream = new AbortController();
  request.signal.addEventListener("abort", () => upstream.abort());

  const encoder = new TextEncoder();
  const body = new ReadableStream({
    async start(controller) {
      const send = (event) =>
        controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      try {
        const stream = new Anthropic().beta.messages.stream(
          {
            model: chat.model.id,
            max_tokens: MAX_TOKENS,
            system: `You are Claude, chatting with someone through a small private web page that renders Markdown. Today's date is ${new Date().toISOString().slice(0, 10)} in UTC.`,
            messages: chat.messages,
            cache_control: { type: "ephemeral" },
            ...(chat.model.fallbacks && {
              betas: ["server-side-fallback-2026-07-01"],
              fallbacks: "default",
            }),
          },
          { signal: upstream.signal },
        );
        stream.on("text", (text) => send({ type: "text", text }));
        const message = await stream.finalMessage();
        send({ type: "done", stop: message.stop_reason });
      } catch (error) {
        if (upstream.signal.aborted) return;
        console.error(error);
        send({ type: "error", message: explain(error) });
      }
      controller.close();
    },
    cancel() {
      upstream.abort();
    },
  });

  return new Response(body, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}
