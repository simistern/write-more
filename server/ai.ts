import crypto from "crypto";
import { getResolvedConfig } from "./config";
import {
  Citation,
  CitationBadge,
  HintCategory,
  WritingHint,
} from "./types";

interface SearchQueryIntent {
  query: string;
  badge: CitationBadge;
  intent: string;
}

interface FirecrawlWebResult {
  url: string;
  title?: string;
  description?: string;
}

function extractJsonObject<T>(raw: string): T {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  const slice =
    firstBrace !== -1 && lastBrace !== -1
      ? candidate.slice(firstBrace, lastBrace + 1)
      : candidate;
  return JSON.parse(slice) as T;
}

async function callOpenRouter(
  systemPrompt: string,
  userPrompt: string,
  maxTokens = 900
): Promise<string> {
  const { openrouterApiKey, openrouterModel } = getResolvedConfig();
  if (!openrouterApiKey) {
    throw new Error(
      "Missing OpenRouter API key. Set OPENROUTER_API_KEY or add it in Settings."
    );
  }

  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${openrouterApiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://github.com/simistern/write-more",
      "X-Title": "Write More",
    },
    body: JSON.stringify({
      model: openrouterModel,
      temperature: 0.3,
      max_tokens: maxTokens,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`OpenRouter error (${res.status}): ${body.slice(0, 240)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("OpenRouter returned an empty response.");
  }
  return content;
}

async function firecrawlSearch(
  query: string,
  limit = 4
): Promise<FirecrawlWebResult[]> {
  const { firecrawlApiKey } = getResolvedConfig();
  if (!firecrawlApiKey) {
    throw new Error(
      "Missing Firecrawl API key. Set FIRECRAWL_API_KEY or add it in Settings."
    );
  }

  const res = await fetch("https://api.firecrawl.dev/v2/search", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${firecrawlApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query, limit }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Firecrawl error (${res.status}): ${body.slice(0, 240)}`);
  }

  const json = (await res.json()) as {
    success?: boolean;
    data?: { web?: FirecrawlWebResult[] } | FirecrawlWebResult[];
  };

  if (Array.isArray(json.data)) {
    return json.data.filter((r) => Boolean(r.url));
  }
  return (json.data?.web ?? []).filter((r) => Boolean(r.url));
}

function hostnameLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "web";
  }
}

export async function generateCitations(params: {
  title: string;
  content: string;
  count: number;
  excludeUrls: string[];
  excludeTitles?: string[];
}): Promise<Citation[]> {
  const desired = Math.max(1, Math.min(3, params.count));
  const draft = params.content.trim().slice(-6000);
  if (draft.length < 30) return [];

  const excludeSet = new Set(params.excludeUrls.map((u) => u.toLowerCase()));
  const excludeNote =
    params.excludeTitles && params.excludeTitles.length > 0
      ? `\nAvoid repeating these already-seen sources:\n- ${params.excludeTitles.slice(0, 15).join("\n- ")}`
      : "";

  const planRaw = await callOpenRouter(
    `You are a research assistant for an essayist. Given a work-in-progress Markdown draft, produce up to 3 focused web search queries to find high-signal references.
Rules:
1. If the writer explicitly mentions a specific paper, book, study, essay, or author (e.g. "Attention Is All You Need", "Bitter Lesson", "Amodei's Machines of Loving Grace", etc.), make a query specifically to locate that exact source with badge "mention".
2. Otherwise, mix two kinds of references:
   - "current": super-current (2025-2026) papers (arXiv, alignment/research blogs, top essays, empirical studies) directly relevant to the claim or topic.
   - "lindy": canonical, timeless foundational papers, books, or classic essays that anchor the core idea.
3. Prefer primary sources (arXiv, original essays, books, Wikipedia/Stanford Encyclopedia for classics) over generic listicles or SEO blogs.
4. Return strict JSON ONLY: {"queries": [{"query": "...", "badge": "mention"|"current"|"lindy", "intent": "short reason"}]}`,
    `Title: ${params.title}\n\nDraft:\n${draft}${excludeNote}`,
    450
  );

  let intents: SearchQueryIntent[] = [];
  try {
    const parsed = extractJsonObject<{ queries?: SearchQueryIntent[] }>(planRaw);
    intents = (parsed.queries ?? [])
      .filter((q) => q && typeof q.query === "string" && q.query.trim())
      .slice(0, 3);
  } catch {
    intents = [
      {
        query: `${params.title} paper essay`,
        badge: "current",
        intent: "Relevant primary source",
      },
    ];
  }

  if (intents.length === 0) return [];

  const searchBatches = await Promise.all(
    intents.map(async (intent) => {
      try {
        const results = await firecrawlSearch(intent.query, 4);
        return results.map((r) => ({ ...r, suggestedBadge: intent.badge }));
      } catch {
        return [];
      }
    })
  );

  const deduped: Array<FirecrawlWebResult & { suggestedBadge: CitationBadge }> =
    [];
  const seen = new Set<string>(excludeSet);
  for (const batch of searchBatches) {
    for (const item of batch) {
      const key = item.url.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        deduped.push(item);
      }
    }
  }

  if (deduped.length === 0) return [];

  const candidateList = deduped
    .slice(0, 12)
    .map((c, idx) => {
      const desc = (c.description || "").replace(/\s+/g, " ").slice(0, 260);
      return `[${idx}] (${c.suggestedBadge}) ${c.title || c.url}\nURL: ${c.url}\nSnippet: ${desc}`;
    })
    .join("\n\n");

  const rankRaw = await callOpenRouter(
    `You select the best ${desired} citation(s) from the provided real search candidates for a writer's draft.
Rules:
- ONLY pick candidates by their exact index from the list. Never invent URLs.
- Prioritize: (1) exact paper/source the writer explicitly mentioned ("mention"), (2) super-current 2025-2026 research/essays ("current"), (3) canonical Lindy classics ("lindy").
- Reject SEO fluff, paywall dead-ends, or off-topic pages.
- Keep "reason" crisp and concrete (1 sentence, <= 20 words) explaining how it connects to or sharpens what they wrote.
- Return strict JSON ONLY:
{"picks": [{"index": 0, "title": "Clean concise title", "source": "Author or Publication", "year": "2025", "badge": "mention"|"current"|"lindy", "reason": "..."}]}`,
    `Draft title: ${params.title}\n\nDraft:\n${draft}\n\nCandidates:\n${candidateList}`,
    700
  );

  const validBadges = new Set<CitationBadge>(["mention", "current", "lindy"]);
  const now = new Date().toISOString();

  try {
    const parsed = extractJsonObject<{
      picks?: Array<{
        index: number;
        title?: string;
        source?: string;
        year?: string;
        badge?: CitationBadge;
        reason?: string;
      }>;
    }>(rankRaw);

    const citations: Citation[] = [];
    const usedIndices = new Set<number>();

    for (const pick of parsed.picks ?? []) {
      if (
        typeof pick.index !== "number" ||
        pick.index < 0 ||
        pick.index >= deduped.length ||
        usedIndices.has(pick.index)
      ) {
        continue;
      }
      usedIndices.add(pick.index);
      const candidate = deduped[pick.index];
      const badge: CitationBadge = validBadges.has(
        pick.badge as CitationBadge
      )
        ? (pick.badge as CitationBadge)
        : candidate.suggestedBadge;

      citations.push({
        id: crypto.randomUUID(),
        title: (pick.title || candidate.title || candidate.url).trim(),
        url: candidate.url,
        source: (pick.source || hostnameLabel(candidate.url)).trim(),
        year: pick.year ? String(pick.year).trim() : undefined,
        badge,
        reason: (
          pick.reason ||
          "Relevant reference for the idea you are developing."
        ).trim(),
        createdAt: now,
      });

      if (citations.length >= desired) break;
    }

    if (citations.length > 0) return citations;
  } catch {
    // Fall through to clean fallback
  }

  return deduped.slice(0, desired).map((c) => ({
    id: crypto.randomUUID(),
    title: (c.title || hostnameLabel(c.url)).trim(),
    url: c.url,
    source: hostnameLabel(c.url),
    badge: c.suggestedBadge,
    reason: (c.description || "Relevant source found for your draft.")
      .replace(/\s+/g, " ")
      .slice(0, 110),
    createdAt: now,
  }));
}

export async function generateWritingHints(params: {
  title: string;
  content: string;
  count: number;
  dismissedHints: string[];
}): Promise<WritingHint[]> {
  const desired = Math.max(1, Math.min(3, params.count));
  const draft = params.content.trim().slice(-8000);
  if (draft.length < 40) return [];

  const dismissedNote =
    params.dismissedHints.length > 0
      ? `\nDo not repeat these previously dismissed hints:\n- ${params.dismissedHints.slice(0, 12).join("\n- ")}`
      : "";

  const raw = await callOpenRouter(
    `You are a sharp, minimal essay editor reviewing a short daily writing piece (~10 min draft).
Give at most ${desired} high-signal, non-overwhelming writing suggestions.
Focus primarily on:
- "structure": arc, pacing, opening hook, missing transition, or where the thesis actually lands.
- "argument": unstated assumption, counterexample to address, or a claim that wants a concrete example.
- "clarity": muddy sentence, buried point, or bloated phrasing that can be cut.
- "grammar": only real grammar/punctuation issues that hurt readability.

Rules:
- Be direct, brief, and specific to the draft. Zero generic praise, zero filler.
- Each suggestion: 1-2 short sentences (<= 30 words).
- Optional "excerpt": a short phrase (<= 10 words) from the draft if pointing to a specific line.
- Return strict JSON ONLY:
{"hints": [{"category": "structure"|"argument"|"clarity"|"grammar", "title": "3-6 word imperative title", "suggestion": "...", "excerpt": "..."}]}`,
    `Title: ${params.title}\n\nDraft:\n${draft}${dismissedNote}`,
    650
  );

  const validCategories = new Set<HintCategory>([
    "structure",
    "argument",
    "clarity",
    "grammar",
  ]);

  const parsed = extractJsonObject<{
    hints?: Array<{
      category?: HintCategory;
      title?: string;
      suggestion?: string;
      excerpt?: string;
    }>;
  }>(raw);

  return (parsed.hints ?? [])
    .filter((h) => h && h.title && h.suggestion)
    .slice(0, desired)
    .map((h) => ({
      id: crypto.randomUUID(),
      category: validCategories.has(h.category as HintCategory)
        ? (h.category as HintCategory)
        : "structure",
      title: String(h.title).trim(),
      suggestion: String(h.suggestion).trim(),
      excerpt: h.excerpt ? String(h.excerpt).trim() : undefined,
    }));
}
