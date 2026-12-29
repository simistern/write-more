export type CitationBadge = "mention" | "current" | "lindy";

export interface Citation {
  id: string;
  title: string;
  url: string;
  source: string;
  year?: string;
  badge: CitationBadge;
  reason: string;
  createdAt: string;
}

export type HintCategory = "structure" | "argument" | "clarity" | "grammar";

export interface WritingHint {
  id: string;
  category: HintCategory;
  title: string;
  suggestion: string;
  excerpt?: string;
}

export interface DocMeta {
  citations: Citation[];
  dismissedUrls: string[];
  autoCitationsUsed: number;
  hints: WritingHint[];
  dismissedHints: string[];
  autoStructureDone: boolean;
}

export interface DocSummary {
  id: string;
  filename: string;
  title: string;
  updatedAt: string;
  wordCount: number;
  excerpt: string;
}

export interface DocFull extends DocSummary {
  content: string;
  meta: DocMeta;
}

export interface SavedLink {
  id: string;
  title: string;
  url: string;
  docId?: string;
  note?: string;
  createdAt: string;
}

export interface PublicConfig {
  vaultDir: string;
  autoCitationCap: number;
  structureWordThreshold: number;
  openrouterModel: string;
  hasOpenRouterKey: boolean;
  hasFirecrawlKey: boolean;
}

declare global {
  interface Window {
    writeMoreDesktop?: {
      isElectron: boolean;
      platform: string;
      openExternal: (url: string) => Promise<void>;
      pickVaultFolder: () => Promise<string | null>;
      onMenuAction?: (callback: (action: string) => void) => () => void;
    };
  }
}
