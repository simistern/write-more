import {
  DocFull,
  DocMeta,
  DocSummary,
  PublicConfig,
  SavedLink,
} from "./types";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      (data as { error?: string }).error || `Request failed (${res.status})`
    );
  }
  return data as T;
}

export const api = {
  getConfig: () => request<PublicConfig>("/api/config"),

  updateConfig: (patch: {
    vaultDir?: string;
    autoCitationCap?: number;
    structureWordThreshold?: number;
    openrouterModel?: string;
    openrouterApiKey?: string;
    firecrawlApiKey?: string;
  }) =>
    request<PublicConfig>("/api/config", {
      method: "PUT",
      body: JSON.stringify(patch),
    }),

  listDocs: () => request<DocSummary[]>("/api/docs"),

  getDoc: (id: string) =>
    request<DocFull>(`/api/docs/${encodeURIComponent(id)}`),

  createDoc: (title?: string) =>
    request<DocFull>("/api/docs", {
      method: "POST",
      body: JSON.stringify({ title }),
    }),

  saveDoc: (id: string, payload: { content: string; title?: string }) =>
    request<DocFull>(`/api/docs/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  deleteDoc: (id: string) =>
    request<{ ok: boolean }>(`/api/docs/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  suggestCitations: (
    id: string,
    payload: {
      mode: "auto" | "manual";
      content: string;
      replaceId?: string;
      refreshAll?: boolean;
    }
  ) =>
    request<{ meta: DocMeta; addedCount: number; skippedReason?: string }>(
      `/api/docs/${encodeURIComponent(id)}/citations/suggest`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),

  dismissCitation: (id: string, citationId: string) =>
    request<{ meta: DocMeta }>(
      `/api/docs/${encodeURIComponent(id)}/citations/${encodeURIComponent(citationId)}`,
      { method: "DELETE" }
    ),

  suggestHints: (
    id: string,
    payload: {
      mode: "auto" | "manual";
      content: string;
      replaceId?: string;
    }
  ) =>
    request<{ meta: DocMeta; skippedReason?: string }>(
      `/api/docs/${encodeURIComponent(id)}/hints/suggest`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),

  dismissHint: (id: string, hintId: string) =>
    request<{ meta: DocMeta }>(
      `/api/docs/${encodeURIComponent(id)}/hints/${encodeURIComponent(hintId)}`,
      { method: "DELETE" }
    ),

  listLinks: () => request<SavedLink[]>("/api/links"),

  addLink: (payload: {
    title: string;
    url: string;
    docId?: string;
    note?: string;
  }) =>
    request<SavedLink>("/api/links", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  deleteLink: (linkId: string) =>
    request<{ ok: boolean }>(`/api/links/${encodeURIComponent(linkId)}`, {
      method: "DELETE",
    }),
};

export function openExternalUrl(url: string): void {
  if (window.writeMoreDesktop?.openExternal) {
    window.writeMoreDesktop.openExternal(url);
  } else {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}
