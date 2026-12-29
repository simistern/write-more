import React, { useMemo } from "react";
import { marked } from "marked";
import { openExternalUrl } from "../api";

interface EditorPaneProps {
  title: string;
  content: string;
  readingView: boolean;
  wordCount: number;
  structureWordThreshold: number;
  autoStructureDone: boolean;
  vaultDir: string;
  textareaRef: React.RefObject<HTMLTextAreaElement>;
  onTitleChange: (nextTitle: string) => void;
  onTitleCommit: () => void;
  onContentChange: (nextContent: string) => void;
}

export const EditorPane: React.FC<EditorPaneProps> = ({
  title,
  content,
  readingView,
  wordCount,
  structureWordThreshold,
  autoStructureDone,
  vaultDir,
  textareaRef,
  onTitleChange,
  onTitleCommit,
  onContentChange,
}) => {
  const renderedHtml = useMemo(() => {
    if (!readingView) return "";
    return marked.parse(content || "*Empty note.*", {
      breaks: true,
      gfm: true,
    }) as string;
  }, [content, readingView]);

  const readingMinutes = Math.max(1, Math.round(wordCount / 220));

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = content.slice(0, start) + "  " + content.slice(end);
      onContentChange(next);
      requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = start + 2;
      });
    }
  };

  const handlePreviewClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = (e.target as HTMLElement).closest("a");
    if (target && target.href) {
      e.preventDefault();
      openExternalUrl(target.href);
    }
  };

  return (
    <main className="editor-pane">
      <div className="editor-scroll">
        <div className="editor-column">
          <input
            className="editor-title-input"
            value={title}
            placeholder="Untitled"
            onChange={(e) => onTitleChange(e.target.value)}
            onBlur={onTitleCommit}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onTitleCommit();
                textareaRef.current?.focus();
              }
            }}
          />

          {readingView ? (
            <div
              className="markdown-preview"
              onClick={handlePreviewClick}
              dangerouslySetInnerHTML={{ __html: renderedHtml }}
            />
          ) : (
            <textarea
              ref={textareaRef}
              className="editor-textarea"
              value={content}
              placeholder="Start writing…"
              spellCheck
              onChange={(e) => onContentChange(e.target.value)}
              onKeyDown={handleKeyDown}
            />
          )}
        </div>
      </div>

      <footer className="statusbar">
        <div className="statusbar-group">
          <span className="mono">{wordCount} words</span>
          <span>~{readingMinutes} min read</span>
          <span>
            {autoStructureDone
              ? "Structure check complete"
              : `${Math.min(wordCount, structureWordThreshold)} / ${structureWordThreshold}w to auto structure check`}
          </span>
        </div>
        <div className="statusbar-group">
          <span title={vaultDir}>
            {vaultDir ? vaultDir.split(/[\\/]/).filter(Boolean).pop() : ""}
          </span>
        </div>
      </footer>
    </main>
  );
};
