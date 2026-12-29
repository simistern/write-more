import fs from "fs";
import os from "os";
import path from "path";
import { PublicConfig, StoredConfig } from "./types";

const CONFIG_DIR = path.join(os.homedir(), ".config", "write-more");
const CONFIG_PATH = path.join(CONFIG_DIR, "config.json");

const DEFAULT_VAULT_DIR =
  process.env.WRITE_MORE_VAULT_DIR ||
  path.join(os.homedir(), "Documents", "WriteMore");

const DEFAULT_AUTO_CITATION_CAP = 7;
const DEFAULT_STRUCTURE_WORD_THRESHOLD = 260;
const DEFAULT_OPENROUTER_MODEL =
  process.env.OPENROUTER_MODEL || "anthropic/claude-haiku-4.5";

export function readStoredConfig(): StoredConfig {
  try {
    if (!fs.existsSync(CONFIG_PATH)) return {};
    const raw = fs.readFileSync(CONFIG_PATH, "utf8");
    return JSON.parse(raw) as StoredConfig;
  } catch {
    return {};
  }
}

export function writeStoredConfig(patch: StoredConfig): StoredConfig {
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
  const current = readStoredConfig();
  const next: StoredConfig = { ...current };

  if (patch.vaultDir !== undefined) {
    next.vaultDir = patch.vaultDir.trim() || undefined;
  }
  if (patch.autoCitationCap !== undefined) {
    const cap = Math.max(1, Math.min(30, Math.round(patch.autoCitationCap)));
    next.autoCitationCap = cap;
  }
  if (patch.structureWordThreshold !== undefined) {
    const words = Math.max(
      50,
      Math.min(2000, Math.round(patch.structureWordThreshold))
    );
    next.structureWordThreshold = words;
  }
  if (patch.openrouterModel !== undefined) {
    next.openrouterModel = patch.openrouterModel.trim() || undefined;
  }
  if (patch.openrouterApiKey !== undefined) {
    next.openrouterApiKey = patch.openrouterApiKey.trim() || undefined;
  }
  if (patch.firecrawlApiKey !== undefined) {
    next.firecrawlApiKey = patch.firecrawlApiKey.trim() || undefined;
  }

  fs.writeFileSync(CONFIG_PATH, JSON.stringify(next, null, 2), "utf8");
  return next;
}

export function getResolvedConfig(): PublicConfig & {
  openrouterApiKey: string;
  firecrawlApiKey: string;
} {
  const stored = readStoredConfig();
  const openrouterApiKey =
    stored.openrouterApiKey ||
    process.env.OPENROUTER_API_KEY ||
    process.env.OPENROUTER_KEY ||
    "";
  const firecrawlApiKey =
    stored.firecrawlApiKey ||
    process.env.FIRECRAWL_API_KEY ||
    process.env.FIRECRAWL_KEY ||
    "";

  return {
    vaultDir: stored.vaultDir || DEFAULT_VAULT_DIR,
    autoCitationCap: stored.autoCitationCap ?? DEFAULT_AUTO_CITATION_CAP,
    structureWordThreshold:
      stored.structureWordThreshold ?? DEFAULT_STRUCTURE_WORD_THRESHOLD,
    openrouterModel: stored.openrouterModel || DEFAULT_OPENROUTER_MODEL,
    openrouterApiKey,
    firecrawlApiKey,
    hasOpenRouterKey: Boolean(openrouterApiKey),
    hasFirecrawlKey: Boolean(firecrawlApiKey),
  };
}

export function getPublicConfig(): PublicConfig {
  const resolved = getResolvedConfig();
  return {
    vaultDir: resolved.vaultDir,
    autoCitationCap: resolved.autoCitationCap,
    structureWordThreshold: resolved.structureWordThreshold,
    openrouterModel: resolved.openrouterModel,
    hasOpenRouterKey: resolved.hasOpenRouterKey,
    hasFirecrawlKey: resolved.hasFirecrawlKey,
  };
}
