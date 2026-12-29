import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Edit3,
  PanelLeft,
  PanelRight,
  Settings,
} from "lucide-react";
import { api } from "./api";
import { EditorPane } from "./components/EditorPane";
import { LeftSidebar } from "./components/LeftSidebar";
import { RightSidebar } from "./components/RightSidebar";
import { SettingsModal } from "./components/SettingsModal";
import {
  Citation,
  DocFull,
  DocMeta,
  DocSummary,
  PublicConfig,
  SavedLink,
} from "./types";

const EMPTY_META: DocMeta = {
  citations: [],
  dismissedUrls: [],
  autoCitationsUsed: 0,
  hints: [],
  dismissedHints: [],
  autoStructureDone: false,
};

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export default function App() {
  const [config, setConfig] = useState<PublicConfig>({
    vaultDir: "",
    autoCitationCap: 7,
    structureWordThreshold: 260,
    openrouterModel: "anthropic/claude-haiku-4.5",
    hasOpenRouterKey: false,
    hasFirecrawlKey: false,
  });

  const [docs, setDocs] = useState<DocSummary[]>([]);
  const [activeDoc, setActiveDoc] = useState<DocFull | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [links, setLinks] = useState<SavedLink[]>([]);

  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [readingView, setReadingView] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [saveState, setSaveState] = useState<"saved" | "dirty" | "saving">(
    "saved"
  );
  const [loadingCitations, setLoadingCitations] = useState(false);
  const [replacingCitationId, setReplacingCitationId] = useState<string | null>(
    null
  );
  const [loadingHints, setLoadingHints] = useState(false);
  const [replacingHintId, setReplacingHintId] = useState<string | null>(null);
  const [citationError, setCitationError] = useState<string | null>(null);
  const [hintError, setHintError] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dirtyRef = useRef(false);
  const activeIdRef = useRef<string | null>(null);
  const contentRef = useRef("");
  const titleRef = useRef("");
  const lastAutoCitedWordCountRef = useRef<number>(0);

  activeIdRef.current = activeDoc?.id ?? null;
  contentRef.current = content;
  titleRef.current = title;

  const wordCount = useMemo(() => countWords(content), [content]);
  const meta = activeDoc?.meta ?? EMPTY_META;

  const refreshDocList = useCallback(async () => {
    const list = await api.listDocs();
    setDocs(list);
    return list;
  }, []);

  const loadDoc = useCallback(async (id: string) => {
    const full = await api.getDoc(id);
    setActiveDoc(full);
    setTitle(full.title);
    setContent(full.content);
    dirtyRef.current = false;
    setSaveState("saved");
    setCitationError(null);
    setHintError(null);
    lastAutoCitedWordCountRef.current = full.wordCount;
  }, []);

  const flushSave = useCallback(
    async (overrideTitle?: string) => {
      const id = activeIdRef.current;
      if (!id) return;
      if (!dirtyRef.current && overrideTitle === undefined) return;
      setSaveState("saving");
      try {
        const saved = await api.saveDoc(id, {
          content: contentRef.current,
          title: overrideTitle ?? titleRef.current,
        });
        dirtyRef.current = false;
        setActiveDoc(saved);
        setTitle(saved.title);
        setSaveState("saved");
        await refreshDocList();
      } catch {
        setSaveState("dirty");
      }
    },
    [refreshDocList]
  );

  // Initial load
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [cfg, list, savedLinks] = await Promise.all([
          api.getConfig(),
          api.listDocs(),
          api.listLinks(),
        ]);
        if (!mounted) return;
        setConfig(cfg);
        setDocs(list);
        setLinks(savedLinks);
        if (list.length > 0) {
          await loadDoc(list[0].id);
        }
      } catch (err) {
        console.error("Bootstrap error:", err);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [loadDoc]);

  // Debounced auto-save (1.5s after typing pauses)
  useEffect(() => {
    if (!dirtyRef.current || !activeDoc) return;
    const timer = window.setTimeout(() => {
      void flushSave();
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [content, activeDoc, flushSave]);

  // Periodic safety auto-save every 4 seconds if dirty
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (dirtyRef.current) {
        void flushSave();
      }
    }, 4000);
    return () => window.clearInterval(interval);
  }, [flushSave]);

  // Debounced auto-suggestions (~9s after typing pauses)
  useEffect(() => {
    if (!activeDoc || !rightOpen) return;
    const currentId = activeDoc.id;
    const currentMeta = activeDoc.meta;
    const words = countWords(content);

    const needsAutoCitation =
      words >= 25 &&
      currentMeta.citations.length < 3 &&
      currentMeta.autoCitationsUsed < config.autoCitationCap &&
      (currentMeta.autoCitationsUsed === 0 ||
        Math.abs(words - lastAutoCitedWordCountRef.current) >= 18);

    const needsAutoStructure =
      !currentMeta.autoStructureDone && words >= config.structureWordThreshold;

    if (!needsAutoCitation && !needsAutoStructure) return;

    const timer = window.setTimeout(async () => {
      if (activeIdRef.current !== currentId) return;

      if (needsAutoCitation && !loadingCitations) {
        lastAutoCitedWordCountRef.current = countWords(contentRef.current);
        setLoadingCitations(true);
        setCitationError(null);
        try {
          const res = await api.suggestCitations(currentId, {
            mode: "auto",
            content: contentRef.current,
          });
          if (activeIdRef.current === currentId) {
            setActiveDoc((prev) =>
              prev && prev.id === currentId ? { ...prev, meta: res.meta } : prev
            );
          }
        } catch (err) {
          if (activeIdRef.current === currentId) {
            setCitationError(
              err instanceof Error ? err.message : "Citation lookup failed"
            );
          }
        } finally {
          setLoadingCitations(false);
        }
      }

      if (needsAutoStructure && !loadingHints) {
        setLoadingHints(true);
        setHintError(null);
        try {
          const res = await api.suggestHints(currentId, {
            mode: "auto",
            content: contentRef.current,
          });
          if (activeIdRef.current === currentId) {
            setActiveDoc((prev) =>
              prev && prev.id === currentId ? { ...prev, meta: res.meta } : prev
            );
          }
        } catch (err) {
          if (activeIdRef.current === currentId) {
            setHintError(
              err instanceof Error ? err.message : "Structure check failed"
            );
          }
        } finally {
          setLoadingHints(false);
        }
      }
    }, 9000);

    return () => window.clearTimeout(timer);
  }, [
    content,
    activeDoc,
    rightOpen,
    config.autoCitationCap,
    config.structureWordThreshold,
    loadingCitations,
    loadingHints,
  ]);

  const handleSelectDoc = async (id: string) => {
    if (id === activeDoc?.id) return;
    if (dirtyRef.current) {
      await flushSave();
    }
    await loadDoc(id);
  };

  const handleCreateDoc = useCallback(async () => {
    if (dirtyRef.current) {
      await flushSave();
    }
    const created = await api.createDoc();
    await refreshDocList();
    setActiveDoc(created);
    setTitle(created.title);
    setContent(created.content);
    dirtyRef.current = false;
    setSaveState("saved");
    setReadingView(false);
    lastAutoCitedWordCountRef.current = 0;
    requestAnimationFrame(() => textareaRef.current?.focus());
  }, [flushSave, refreshDocList]);

  const handleDeleteDoc = async (id: string) => {
    await api.deleteDoc(id);
    const list = await refreshDocList();
    if (activeDoc?.id === id) {
      if (list.length > 0) {
        await loadDoc(list[0].id);
      } else {
        const created = await api.createDoc();
        await refreshDocList();
        await loadDoc(created.id);
      }
    }
  };

  // Keyboard shortcuts + native macOS menu events
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      if (e.key.toLowerCase() === "s") {
        e.preventDefault();
        void flushSave();
      } else if (e.key === "\\") {
        e.preventDefault();
        setRightOpen((v) => !v);
      } else if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        void handleCreateDoc();
      } else if (e.key === ",") {
        e.preventDefault();
        setSettingsOpen(true);
      } else if (e.key.toLowerCase() === "e") {
        e.preventDefault();
        setReadingView((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    const unsubscribeMenu = window.writeMoreDesktop?.onMenuAction?.((action) => {
      if (action === "open-settings") setSettingsOpen(true);
      else if (action === "new-doc") void handleCreateDoc();
      else if (action === "save-doc") void flushSave();
      else if (action === "toggle-left") setLeftOpen((v) => !v);
      else if (action === "toggle-right") setRightOpen((v) => !v);
      else if (action === "toggle-preview") setReadingView((v) => !v);
    });
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      unsubscribeMenu?.();
    };
  }, [flushSave, handleCreateDoc]);

  const insertMarkdownAtCursor = (snippet: string) => {
    const el = textareaRef.current;
    if (el && !readingView) {
      const start = el.selectionStart ?? content.length;
      const end = el.selectionEnd ?? content.length;
      const next = content.slice(0, start) + snippet + content.slice(end);
      dirtyRef.current = true;
      setSaveState("dirty");
      setContent(next);
      requestAnimationFrame(() => {
        el.focus();
        el.selectionStart = el.selectionEnd = start + snippet.length;
      });
    } else {
      const next = content ? `${content}\n\n${snippet}` : snippet;
      dirtyRef.current = true;
      setSaveState("dirty");
      setContent(next);
    }
  };

  const handleRefreshCitations = async () => {
    if (!activeDoc || loadingCitations) return;
    setLoadingCitations(true);
    setCitationError(null);
    try {
      const refreshAll = activeDoc.meta.citations.length >= 3;
      const res = await api.suggestCitations(activeDoc.id, {
        mode: "manual",
        content: contentRef.current,
        refreshAll,
      });
      setActiveDoc((prev) => (prev ? { ...prev, meta: res.meta } : prev));
    } catch (err) {
      setCitationError(
        err instanceof Error ? err.message : "Failed to fetch citations"
      );
    } finally {
      setLoadingCitations(false);
    }
  };

  const handleReplaceCitation = async (citationId: string) => {
    if (!activeDoc || replacingCitationId) return;
    setReplacingCitationId(citationId);
    setCitationError(null);
    try {
      const res = await api.suggestCitations(activeDoc.id, {
        mode: "manual",
        content: contentRef.current,
        replaceId: citationId,
      });
      setActiveDoc((prev) => (prev ? { ...prev, meta: res.meta } : prev));
    } catch (err) {
      setCitationError(
        err instanceof Error ? err.message : "Failed to replace citation"
      );
    } finally {
      setReplacingCitationId(null);
    }
  };

  const handleDismissCitation = async (citationId: string) => {
    if (!activeDoc) return;
    const res = await api.dismissCitation(activeDoc.id, citationId);
    setActiveDoc((prev) => (prev ? { ...prev, meta: res.meta } : prev));
  };

  const handlePinCitation = async (citation: Citation) => {
    const added = await api.addLink({
      title: citation.title,
      url: citation.url,
      docId: activeDoc?.id,
    });
    setLinks((prev) =>
      prev.some((l) => l.id === added.id) ? prev : [added, ...prev]
    );
  };

  const handleRefreshHints = async () => {
    if (!activeDoc || loadingHints) return;
    setLoadingHints(true);
    setHintError(null);
    try {
      const res = await api.suggestHints(activeDoc.id, {
        mode: "manual",
        content: contentRef.current,
      });
      setActiveDoc((prev) => (prev ? { ...prev, meta: res.meta } : prev));
    } catch (err) {
      setHintError(
        err instanceof Error ? err.message : "Failed to check structure"
      );
    } finally {
      setLoadingHints(false);
    }
  };

  const handleReplaceHint = async (hintId: string) => {
    if (!activeDoc || replacingHintId) return;
    setReplacingHintId(hintId);
    setHintError(null);
    try {
      const res = await api.suggestHints(activeDoc.id, {
        mode: "manual",
        content: contentRef.current,
        replaceId: hintId,
      });
      setActiveDoc((prev) => (prev ? { ...prev, meta: res.meta } : prev));
    } catch (err) {
      setHintError(
        err instanceof Error ? err.message : "Failed to regenerate tip"
      );
    } finally {
      setReplacingHintId(null);
    }
  };

  const handleDismissHint = async (hintId: string) => {
    if (!activeDoc) return;
    const res = await api.dismissHint(activeDoc.id, hintId);
    setActiveDoc((prev) => (prev ? { ...prev, meta: res.meta } : prev));
  };

  const handleAddLink = async (linkTitle: string, url: string) => {
    const added = await api.addLink({
      title: linkTitle,
      url,
      docId: activeDoc?.id,
    });
    setLinks((prev) =>
      prev.some((l) => l.id === added.id) ? prev : [added, ...prev]
    );
  };

  const handleDeleteLink = async (id: string) => {
    await api.deleteLink(id);
    setLinks((prev) => prev.filter((l) => l.id !== id));
  };

  const handleSaveConfig = async (patch: Parameters<typeof api.updateConfig>[0]) => {
    const next = await api.updateConfig(patch);
    setConfig(next);
    const list = await refreshDocList();
    const savedLinks = await api.listLinks();
    setLinks(savedLinks);
    if (list.length > 0 && !list.some((d) => d.id === activeDoc?.id)) {
      await loadDoc(list[0].id);
    }
  };

  const isMac = window.writeMoreDesktop?.platform === "darwin";

  return (
    <div className="app-shell">
      <header className={`topbar ${isMac ? "is-mac" : ""}`}>
        <div className="topbar-left">
          <button
            className={`icon-btn ${leftOpen ? "active" : ""}`}
            onClick={() => setLeftOpen((v) => !v)}
            title="Toggle left sidebar"
          >
            <PanelLeft size={16} />
          </button>
        </div>

        <div className="topbar-center">
          {activeDoc && (
            <div className="topbar-doc-pill">
              <span className={`save-dot ${saveState}`} />
              <span className="topbar-doc-name">{title || "Untitled"}.md</span>
              <span className="save-label">
                {saveState === "saving"
                  ? "Saving…"
                  : saveState === "dirty"
                    ? "Unsaved"
                    : "Saved"}
              </span>
            </div>
          )}
        </div>

        <div className="topbar-right">
          <button
            className={`icon-btn ${readingView ? "active" : ""}`}
            onClick={() => setReadingView((v) => !v)}
            title={readingView ? "Switch to Edit view" : "Switch to Reading view"}
          >
            {readingView ? <Edit3 size={14} /> : <BookOpen size={14} />}
            <span>{readingView ? "Edit" : "Preview"}</span>
          </button>
          <button
            className="icon-btn"
            onClick={() => setSettingsOpen(true)}
            title="Settings"
          >
            <Settings size={15} />
          </button>
          <button
            className={`icon-btn ${rightOpen ? "active" : ""}`}
            onClick={() => setRightOpen((v) => !v)}
            title="Toggle right sidebar (Ctrl/Cmd+\)"
          >
            <PanelRight size={16} />
          </button>
        </div>
      </header>

      <div className="workspace">
        {leftOpen && (
          <LeftSidebar
            docs={docs}
            activeDocId={activeDoc?.id ?? null}
            links={links}
            onSelectDoc={(id) => void handleSelectDoc(id)}
            onCreateDoc={() => void handleCreateDoc()}
            onDeleteDoc={(id) => void handleDeleteDoc(id)}
            onAddLink={handleAddLink}
            onDeleteLink={(id) => void handleDeleteLink(id)}
            onInsertMarkdownLink={(t, u) =>
              insertMarkdownAtCursor(`[${t}](${u})`)
            }
          />
        )}

        <EditorPane
          title={title}
          content={content}
          readingView={readingView}
          wordCount={wordCount}
          structureWordThreshold={config.structureWordThreshold}
          autoStructureDone={meta.autoStructureDone}
          vaultDir={config.vaultDir}
          textareaRef={textareaRef}
          onTitleChange={(nextTitle) => {
            setTitle(nextTitle);
            dirtyRef.current = true;
            setSaveState("dirty");
          }}
          onTitleCommit={() => void flushSave(titleRef.current)}
          onContentChange={(nextContent) => {
            setContent(nextContent);
            dirtyRef.current = true;
            setSaveState("dirty");
          }}
        />

        {rightOpen && (
          <RightSidebar
            meta={meta}
            autoCitationCap={config.autoCitationCap}
            structureWordThreshold={config.structureWordThreshold}
            loadingCitations={loadingCitations}
            replacingCitationId={replacingCitationId}
            loadingHints={loadingHints}
            replacingHintId={replacingHintId}
            citationError={citationError}
            hintError={hintError}
            onRefreshCitations={() => void handleRefreshCitations()}
            onReplaceCitation={(id) => void handleReplaceCitation(id)}
            onDismissCitation={(id) => void handleDismissCitation(id)}
            onInsertCitation={(c) =>
              insertMarkdownAtCursor(`[${c.title}](${c.url})`)
            }
            onPinCitation={(c) => void handlePinCitation(c)}
            onRefreshHints={() => void handleRefreshHints()}
            onReplaceHint={(id) => void handleReplaceHint(id)}
            onDismissHint={(id) => void handleDismissHint(id)}
          />
        )}
      </div>

      {settingsOpen && (
        <SettingsModal
          config={config}
          onClose={() => setSettingsOpen(false)}
          onSave={handleSaveConfig}
        />
      )}
    </div>
  );
}
