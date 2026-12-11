// [8b] Optional LLM step: Claude answers the long tail from retrieved chunks with the
// Citations API, so every sentence it writes points at a span of a public page.
// Only used when credentials exist (ANTHROPIC_API_KEY, or `ant auth login`).
// Everything else in the engine runs without it.
//
//   npm install @anthropic-ai/sdk
//   ant auth login        # or set ANTHROPIC_API_KEY
//   node engine/ask.mjs --llm "I was born at home in 1985, what do I need?"
//
// The model is behind this one function so it can be swapped for whatever
// environment state IT approves later.

const MODEL = process.env.DOH_MODEL || "claude-opus-5-5";

const SYSTEM = `You answer residents' questions about Florida Department of Health in Orange County (DOH-Orange) services.
Use ONLY the provided documents, which are public DOH web pages. If they do not answer the question, say so in one sentence and do not guess.
Never give medical advice, never discuss a specific person's records, and keep answers under 120 words.
Reply in the same language as the question (English or Spanish).`;

export async function llmAnswer(question, hits, { lang = "en" } = {}) {
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  const client = new Anthropic();
  const documents = hits.slice(0, 5).map(({ chunk }) => ({
    type: "document",
    source: { type: "text", media_type: "text/plain", data: chunk.text },
    title: `${chunk.title} — ${chunk.url}`,
    citations: { enabled: true },
  }));
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 1024,
    output_config: { effort: "low" },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: SYSTEM,
    messages: [{ role: "user", content: [...documents, { type: "text", text: question }] }],
  });
  if (response.stop_reason === "refusal") return { text: null, citations: [], refused: true, usage: response.usage };
  let text = "";
  const citations = [];
  for (const block of response.content) {
    if (block.type !== "text") continue;
    text += block.text;
    for (const c of block.citations || []) {
      const hit = hits[c.document_index];
      citations.push({ url: hit?.chunk.url, title: hit?.chunk.title, quote: c.cited_text });
    }
  }
  return { text: text.trim(), citations, model: MODEL, usage: response.usage, lang };
}
