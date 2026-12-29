import cors from "cors";
import express from "express";
import fs from "fs";
import http from "http";
import path from "path";
import { generateCitations, generateWritingHints } from "./ai";
import {
  getPublicConfig,
  getResolvedConfig,
  writeStoredConfig,
} from "./config";
import { countWords, VaultStore } from "./vault";

export function createApp(options?: { staticDir?: string }) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "4mb" }));

  const vault = new VaultStore(() => getResolvedConfig().vaultDir);

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.get("/api/config", (_req, res) => {
    res.json(getPublicConfig());
  });

  app.put("/api/config", (req, res) => {
    try {
      writeStoredConfig(req.body ?? {});
      vault.ensureInitialized();
      res.json(getPublicConfig());
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Failed to save config",
      });
    }
  });

  app.get("/api/docs", (_req, res) => {
    try {
      res.json(vault.listDocs());
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to list documents",
      });
    }
  });

  app.post("/api/docs", (req, res) => {
    try {
      const title =
        typeof req.body?.title === "string" ? req.body.title : undefined;
      const doc = vault.createDoc(title);
      res.status(201).json(doc);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Failed to create document",
      });
    }
  });

  app.get("/api/docs/:id", (req, res) => {
    try {
      const doc = vault.getDoc(req.params.id);
      res.json(doc);
    } catch (err) {
      res.status(404).json({
        error: err instanceof Error ? err.message : "Document not found",
      });
    }
  });

  app.put("/api/docs/:id", (req, res) => {
    try {
      const content =
        typeof req.body?.content === "string" ? req.body.content : "";
      const title =
        typeof req.body?.title === "string" ? req.body.title : undefined;
      const doc = vault.saveDoc(req.params.id, { content, title });
      res.json(doc);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Failed to save document",
      });
    }
  });

  app.delete("/api/docs/:id", (req, res) => {
    try {
      vault.deleteDoc(req.params.id);
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Failed to delete document",
      });
    }
  });

  app.post("/api/docs/:id/citations/suggest", async (req, res) => {
    try {
      const doc = vault.getDoc(req.params.id);
      const config = getResolvedConfig();
      const mode: "auto" | "manual" =
        req.body?.mode === "auto" ? "auto" : "manual";
      const replaceId: string | undefined =
        typeof req.body?.replaceId === "string"
          ? req.body.replaceId
          : undefined;
      const refreshAll = Boolean(req.body?.refreshAll);
      const liveContent =
        typeof req.body?.content === "string" ? req.body.content : doc.content;

      const meta = doc.meta;
      const maxVisible = 3;

      if (mode === "auto") {
        if (meta.autoCitationsUsed >= config.autoCitationCap) {
          res.json({ meta, addedCount: 0, skippedReason: "auto_cap_reached" });
          return;
        }
        const openSlots = maxVisible - meta.citations.length;
        const remainingBudget = config.autoCitationCap - meta.autoCitationsUsed;
        const needed = Math.min(openSlots, remainingBudget);
        if (needed <= 0) {
          res.json({ meta, addedCount: 0, skippedReason: "slots_full" });
          return;
        }

        const excludeUrls = [
          ...meta.dismissedUrls,
          ...meta.citations.map((c) => c.url),
        ];
        const excludeTitles = meta.citations.map((c) => c.title);

        const fresh = await generateCitations({
          title: doc.title,
          content: liveContent,
          count: needed,
          excludeUrls,
          excludeTitles,
        });

        const updatedMeta = vault.updateDocMeta(doc.id, (cur) => ({
          ...cur,
          citations: [...cur.citations, ...fresh].slice(0, maxVisible),
          autoCitationsUsed: cur.autoCitationsUsed + fresh.length,
        }));

        res.json({ meta: updatedMeta, addedCount: fresh.length });
        return;
      }

      // Manual mode (replace one, refresh all, or fill open slots)
      let currentCitations = [...meta.citations];
      const dismissedUrls = [...meta.dismissedUrls];

      if (replaceId) {
        const target = currentCitations.find((c) => c.id === replaceId);
        if (target && !dismissedUrls.includes(target.url)) {
          dismissedUrls.push(target.url);
        }
        currentCitations = currentCitations.filter((c) => c.id !== replaceId);
      } else if (refreshAll) {
        for (const c of currentCitations) {
          if (!dismissedUrls.includes(c.url)) dismissedUrls.push(c.url);
        }
        currentCitations = [];
      }

      const needed = replaceId
        ? 1
        : Math.max(1, maxVisible - currentCitations.length);

      const excludeUrls = [
        ...dismissedUrls,
        ...currentCitations.map((c) => c.url),
      ];
      const excludeTitles = meta.citations.map((c) => c.title);

      const fresh = await generateCitations({
        title: doc.title,
        content: liveContent,
        count: needed,
        excludeUrls,
        excludeTitles,
      });

      const updatedMeta = vault.updateDocMeta(doc.id, (cur) => {
        const nextDismissed = Array.from(
          new Set([...cur.dismissedUrls, ...dismissedUrls])
        );
        const base = replaceId
          ? cur.citations.filter((c) => c.id !== replaceId)
          : refreshAll
            ? []
            : cur.citations;
        return {
          ...cur,
          dismissedUrls: nextDismissed,
          citations: [...base, ...fresh].slice(0, maxVisible),
        };
      });

      res.json({ meta: updatedMeta, addedCount: fresh.length });
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error ? err.message : "Failed to suggest citations",
      });
    }
  });

  app.delete("/api/docs/:id/citations/:citationId", (req, res) => {
    try {
      const updatedMeta = vault.updateDocMeta(req.params.id, (cur) => {
        const target = cur.citations.find(
          (c) => c.id === req.params.citationId
        );
        const dismissedUrls =
          target && !cur.dismissedUrls.includes(target.url)
            ? [...cur.dismissedUrls, target.url]
            : cur.dismissedUrls;
        return {
          ...cur,
          dismissedUrls,
          citations: cur.citations.filter(
            (c) => c.id !== req.params.citationId
          ),
        };
      });
      res.json({ meta: updatedMeta });
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error ? err.message : "Failed to dismiss citation",
      });
    }
  });

  app.post("/api/docs/:id/hints/suggest", async (req, res) => {
    try {
      const doc = vault.getDoc(req.params.id);
      const config = getResolvedConfig();
      const mode: "auto" | "manual" =
        req.body?.mode === "auto" ? "auto" : "manual";
      const replaceId: string | undefined =
        typeof req.body?.replaceId === "string"
          ? req.body.replaceId
          : undefined;
      const liveContent =
        typeof req.body?.content === "string" ? req.body.content : doc.content;

      const meta = doc.meta;

      if (mode === "auto") {
        if (meta.autoStructureDone) {
          res.json({ meta, skippedReason: "already_done" });
          return;
        }
        if (countWords(liveContent) < config.structureWordThreshold) {
          res.json({ meta, skippedReason: "below_threshold" });
          return;
        }

        const fresh = await generateWritingHints({
          title: doc.title,
          content: liveContent,
          count: 3,
          dismissedHints: meta.dismissedHints,
        });

        const updatedMeta = vault.updateDocMeta(doc.id, (cur) => ({
          ...cur,
          hints: fresh.slice(0, 3),
          autoStructureDone: true,
        }));
        res.json({ meta: updatedMeta });
        return;
      }

      // Manual mode
      let baseHints = [...meta.hints];
      const dismissedHints = [...meta.dismissedHints];

      if (replaceId) {
        const target = baseHints.find((h) => h.id === replaceId);
        if (target && !dismissedHints.includes(target.title)) {
          dismissedHints.push(target.title);
        }
        baseHints = baseHints.filter((h) => h.id !== replaceId);
      } else {
        for (const h of baseHints) {
          if (!dismissedHints.includes(h.title)) dismissedHints.push(h.title);
        }
        baseHints = [];
      }

      const fresh = await generateWritingHints({
        title: doc.title,
        content: liveContent,
        count: replaceId ? 1 : 3,
        dismissedHints: [
          ...dismissedHints,
          ...baseHints.map((h) => h.title),
        ],
      });

      const updatedMeta = vault.updateDocMeta(doc.id, (cur) => ({
        ...cur,
        dismissedHints: Array.from(
          new Set([...cur.dismissedHints, ...dismissedHints])
        ),
        hints: [...baseHints, ...fresh].slice(0, 3),
      }));

      res.json({ meta: updatedMeta });
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : "Failed to generate writing hints",
      });
    }
  });

  app.delete("/api/docs/:id/hints/:hintId", (req, res) => {
    try {
      const updatedMeta = vault.updateDocMeta(req.params.id, (cur) => {
        const target = cur.hints.find((h) => h.id === req.params.hintId);
        const dismissedHints =
          target && !cur.dismissedHints.includes(target.title)
            ? [...cur.dismissedHints, target.title]
            : cur.dismissedHints;
        return {
          ...cur,
          dismissedHints,
          hints: cur.hints.filter((h) => h.id !== req.params.hintId),
        };
      });
      res.json({ meta: updatedMeta });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Failed to dismiss hint",
      });
    }
  });

  app.get("/api/links", (_req, res) => {
    try {
      res.json(vault.listLinks());
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to list links",
      });
    }
  });

  app.post("/api/links", (req, res) => {
    try {
      const url = typeof req.body?.url === "string" ? req.body.url.trim() : "";
      if (!url) {
        res.status(400).json({ error: "URL is required" });
        return;
      }
      const title =
        typeof req.body?.title === "string" ? req.body.title.trim() : url;
      const docId =
        typeof req.body?.docId === "string" ? req.body.docId : undefined;
      const note =
        typeof req.body?.note === "string" ? req.body.note : undefined;
      const link = vault.addLink({ title, url, docId, note });
      res.status(201).json(link);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Failed to add link",
      });
    }
  });

  app.delete("/api/links/:linkId", (req, res) => {
    try {
      vault.deleteLink(req.params.linkId);
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Failed to delete link",
      });
    }
  });

  if (options?.staticDir && fs.existsSync(options.staticDir)) {
    app.use(express.static(options.staticDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(options.staticDir!, "index.html"));
    });
  }

  return app;
}

export async function startServer(options?: {
  port?: number;
  staticDir?: string;
}): Promise<{ server: http.Server; port: number }> {
  const app = createApp({ staticDir: options?.staticDir });
  const desiredPort = options?.port ?? 4319;

  return new Promise((resolve, reject) => {
    const server = app.listen(desiredPort, "127.0.0.1", () => {
      const addr = server.address();
      const port =
        typeof addr === "object" && addr ? addr.port : desiredPort;
      resolve({ server, port });
    });
    server.on("error", reject);
  });
}
