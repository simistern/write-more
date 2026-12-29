import crypto from "crypto";
import fs from "fs";
import path from "path";
import { DocFull, DocMeta, DocSummary, SavedLink } from "./types";

const META_DIR_NAME = ".write-more";
const META_FILE_NAME = "meta.json";
const LINKS_FILE_NAME = "links.json";

export function defaultDocMeta(): DocMeta {
  return {
    citations: [],
    dismissedUrls: [],
    autoCitationsUsed: 0,
    hints: [],
    dismissedHints: [],
    autoStructureDone: false,
  };
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

function makeExcerpt(content: string): string {
  const cleaned = content
    .replace(/^#+\s+/gm, "")
    .replace(/[*_`~>\[\]]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.slice(0, 110);
}

export function sanitizeTitleToFilename(title: string): string {
  const cleaned = title
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90);
  const base = cleaned || "Untitled";
  return base.endsWith(".md") ? base : `${base}.md`;
}

export function assertSafeId(id: string): string {
  const base = path.basename(id);
  if (!base || base !== id || !base.endsWith(".md") || base.startsWith(".")) {
    throw new Error("Invalid document ID");
  }
  return base;
}

export class VaultStore {
  constructor(private getVaultDir: () => string) {}

  private metaDir(): string {
    return path.join(this.getVaultDir(), META_DIR_NAME);
  }

  private metaPath(): string {
    return path.join(this.metaDir(), META_FILE_NAME);
  }

  private linksPath(): string {
    return path.join(this.metaDir(), LINKS_FILE_NAME);
  }

  ensureInitialized(): void {
    const dir = this.getVaultDir();
    fs.mkdirSync(dir, { recursive: true });
    fs.mkdirSync(this.metaDir(), { recursive: true });

    const existingMd = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith(".md") && !f.startsWith("."));

    if (existingMd.length === 0) {
      const welcomeContent = `# Welcome to Write More

A quiet Markdown workspace for daily 10-minute writing.

## How it works

- **Auto-save**: Everything saves to plain \`.md\` files in your vault every few seconds.
- **Citations (top right)**: As you write, pauses pull up to 3 relevant sources at a time — either specific papers you mention, super-current work, or canonical Lindy references. Auto-suggestions cap at 7 per piece unless you ask for more.
- **Writing structure (bottom right)**: Once your draft passes ~260 words, a brief set of structural and clarity hints appears automatically (or trigger it anytime).
- **Links (bottom left)**: Pin useful references from the citation bar or add your own go-to links.

Start a new note with the **+** button on the left, or overwrite this page and start writing.
`;
      fs.writeFileSync(
        path.join(dir, "Welcome to Write More.md"),
        welcomeContent,
        "utf8"
      );
    }

    if (!fs.existsSync(this.linksPath())) {
      const starterLinks: SavedLink[] = [
        {
          id: crypto.randomUUID(),
          title: "arXiv CS.AI Recent",
          url: "https://arxiv.org/list/cs.AI/recent",
          createdAt: new Date().toISOString(),
        },
        {
          id: crypto.randomUUID(),
          title: "Paul Graham Essays",
          url: "https://paulgraham.com/articles.html",
          createdAt: new Date().toISOString(),
        },
        {
          id: crypto.randomUUID(),
          title: "Works in Progress",
          url: "https://worksinprogress.co/",
          createdAt: new Date().toISOString(),
        },
      ];
      this.writeLinks(starterLinks);
    }
  }

  private readAllMeta(): Record<string, DocMeta> {
    try {
      if (!fs.existsSync(this.metaPath())) return {};
      const parsed = JSON.parse(
        fs.readFileSync(this.metaPath(), "utf8")
      ) as Record<string, Partial<DocMeta>>;
      const normalized: Record<string, DocMeta> = {};
      for (const [k, v] of Object.entries(parsed)) {
        normalized[k] = { ...defaultDocMeta(), ...v };
      }
      return normalized;
    } catch {
      return {};
    }
  }

  private writeAllMeta(all: Record<string, DocMeta>): void {
    fs.mkdirSync(this.metaDir(), { recursive: true });
    fs.writeFileSync(this.metaPath(), JSON.stringify(all, null, 2), "utf8");
  }

  getDocMeta(id: string): DocMeta {
    const safeId = assertSafeId(id);
    const all = this.readAllMeta();
    return all[safeId] ? { ...defaultDocMeta(), ...all[safeId] } : defaultDocMeta();
  }

  updateDocMeta(id: string, updater: (meta: DocMeta) => DocMeta): DocMeta {
    const safeId = assertSafeId(id);
    const all = this.readAllMeta();
    const current = all[safeId]
      ? { ...defaultDocMeta(), ...all[safeId] }
      : defaultDocMeta();
    const next = updater(current);
    all[safeId] = next;
    this.writeAllMeta(all);
    return next;
  }

  listDocs(): DocSummary[] {
    this.ensureInitialized();
    const dir = this.getVaultDir();
    const files = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith(".md") && !f.startsWith("."));

    const summaries: DocSummary[] = files.map((filename) => {
      const fullPath = path.join(dir, filename);
      const stat = fs.statSync(fullPath);
      const content = fs.readFileSync(fullPath, "utf8");
      return {
        id: filename,
        filename,
        title: filename.replace(/\.md$/i, ""),
        updatedAt: stat.mtime.toISOString(),
        wordCount: countWords(content),
        excerpt: makeExcerpt(content),
      };
    });

    summaries.sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    return summaries;
  }

  getDoc(id: string): DocFull {
    this.ensureInitialized();
    const safeId = assertSafeId(id);
    const fullPath = path.join(this.getVaultDir(), safeId);
    if (!fs.existsSync(fullPath)) {
      throw new Error("Document not found");
    }
    const stat = fs.statSync(fullPath);
    const content = fs.readFileSync(fullPath, "utf8");
    return {
      id: safeId,
      filename: safeId,
      title: safeId.replace(/\.md$/i, ""),
      updatedAt: stat.mtime.toISOString(),
      wordCount: countWords(content),
      excerpt: makeExcerpt(content),
      content,
      meta: this.getDocMeta(safeId),
    };
  }

  createDoc(preferredTitle?: string): DocFull {
    this.ensureInitialized();
    const dir = this.getVaultDir();
    const baseName = preferredTitle
      ? sanitizeTitleToFilename(preferredTitle).replace(/\.md$/i, "")
      : new Date().toISOString().slice(0, 10);

    let candidate = `${baseName}.md`;
    let counter = 2;
    while (fs.existsSync(path.join(dir, candidate))) {
      candidate = `${baseName} ${counter}.md`;
      counter++;
    }

    const fullPath = path.join(dir, candidate);
    fs.writeFileSync(fullPath, "", "utf8");
    return this.getDoc(candidate);
  }

  saveDoc(
    id: string,
    payload: { content: string; title?: string }
  ): DocFull {
    this.ensureInitialized();
    const safeId = assertSafeId(id);
    const dir = this.getVaultDir();
    let targetId = safeId;
    const oldPath = path.join(dir, safeId);

    if (!fs.existsSync(oldPath)) {
      throw new Error("Document not found");
    }

    if (payload.title !== undefined) {
      const desiredFilename = sanitizeTitleToFilename(payload.title);
      if (desiredFilename !== safeId) {
        let candidate = desiredFilename;
        let counter = 2;
        const stem = desiredFilename.replace(/\.md$/i, "");
        while (
          candidate !== safeId &&
          fs.existsSync(path.join(dir, candidate))
        ) {
          candidate = `${stem} ${counter}.md`;
          counter++;
        }
        if (candidate !== safeId) {
          fs.renameSync(oldPath, path.join(dir, candidate));
          const allMeta = this.readAllMeta();
          if (allMeta[safeId]) {
            allMeta[candidate] = allMeta[safeId];
            delete allMeta[safeId];
            this.writeAllMeta(allMeta);
          }
          targetId = candidate;
        }
      }
    }

    const targetPath = path.join(dir, targetId);
    const tmpPath = path.join(dir, `.${targetId}.${Date.now()}.tmp`);
    fs.writeFileSync(tmpPath, payload.content, "utf8");
    fs.renameSync(tmpPath, targetPath);

    return this.getDoc(targetId);
  }

  deleteDoc(id: string): void {
    this.ensureInitialized();
    const safeId = assertSafeId(id);
    const fullPath = path.join(this.getVaultDir(), safeId);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
    const allMeta = this.readAllMeta();
    if (allMeta[safeId]) {
      delete allMeta[safeId];
      this.writeAllMeta(allMeta);
    }
  }

  listLinks(): SavedLink[] {
    this.ensureInitialized();
    try {
      if (!fs.existsSync(this.linksPath())) return [];
      const raw = fs.readFileSync(this.linksPath(), "utf8");
      return JSON.parse(raw) as SavedLink[];
    } catch {
      return [];
    }
  }

  private writeLinks(links: SavedLink[]): void {
    fs.mkdirSync(this.metaDir(), { recursive: true });
    fs.writeFileSync(this.linksPath(), JSON.stringify(links, null, 2), "utf8");
  }

  addLink(input: {
    title: string;
    url: string;
    docId?: string;
    note?: string;
  }): SavedLink {
    this.ensureInitialized();
    const links = this.listLinks();
    const normalizedUrl = input.url.trim();
    const existing = links.find((l) => l.url === normalizedUrl);
    if (existing) return existing;

    const item: SavedLink = {
      id: crypto.randomUUID(),
      title: input.title.trim() || normalizedUrl,
      url: normalizedUrl,
      docId: input.docId,
      note: input.note?.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    const next = [item, ...links];
    this.writeLinks(next);
    return item;
  }

  deleteLink(linkId: string): void {
    this.ensureInitialized();
    const links = this.listLinks().filter((l) => l.id !== linkId);
    this.writeLinks(links);
  }
}
