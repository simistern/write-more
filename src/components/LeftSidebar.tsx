import React, { useMemo, useState } from "react";
import {
  ArrowDownToLine,
  ExternalLink,
  FileText,
  Link2,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { openExternalUrl } from "../api";
import { DocSummary, SavedLink } from "../types";

interface LeftSidebarProps {
  docs: DocSummary[];
  activeDocId: string | null;
  links: SavedLink[];
  onSelectDoc: (id: string) => void;
  onCreateDoc: () => void;
  onDeleteDoc: (id: string) => void;
  onAddLink: (title: string, url: string) => Promise<void>;
  onDeleteLink: (id: string) => void;
  onInsertMarkdownLink: (title: string, url: string) => void;
}

function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  docs,
  activeDocId,
  links,
  onSelectDoc,
  onCreateDoc,
  onDeleteDoc,
  onAddLink,
  onDeleteLink,
  onInsertMarkdownLink,
}) => {
  const [filter, setFilter] = useState("");
  const [addingLink, setAddingLink] = useState(false);
  const [linkTitle, setLinkTitle] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredDocs = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return docs;
    return docs.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        d.excerpt.toLowerCase().includes(q)
    );
  }, [docs, filter]);

  const handleLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawUrl = linkUrl.trim();
    if (!rawUrl) return;
    const normalized = /^https?:\/\//i.test(rawUrl)
      ? rawUrl
      : `https://${rawUrl}`;
    await onAddLink(linkTitle.trim() || hostOf(normalized), normalized);
    setLinkTitle("");
    setLinkUrl("");
    setAddingLink(false);
  };

  return (
    <aside className="sidebar sidebar-left">
      <div className="sidebar-section sidebar-section-top">
        <div className="section-header">
          <div className="section-title-group">
            <FileText size={13} color="var(--text-muted)" />
            <span className="section-title">Documents</span>
          </div>
          <button
            className="icon-btn"
            onClick={onCreateDoc}
            title="New note (Ctrl/Cmd+N)"
          >
            <Plus size={15} />
          </button>
        </div>

        <div className="sidebar-search-wrap">
          <input
            className="sidebar-search"
            placeholder="Filter notes…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>

        <div className="section-body">
          {filteredDocs.length === 0 ? (
            <div className="empty-hint">No matching notes.</div>
          ) : (
            filteredDocs.map((doc) => {
              const isActive = doc.id === activeDocId;
              const isConfirming = confirmDeleteId === doc.id;
              return (
                <div
                  key={doc.id}
                  className={`doc-item ${isActive ? "active" : ""}`}
                  onClick={() => {
                    setConfirmDeleteId(null);
                    onSelectDoc(doc.id);
                  }}
                >
                  <div className="doc-item-main">
                    <div className="doc-item-title">{doc.title}</div>
                    <div className="doc-item-meta">
                      <span>{doc.wordCount}w</span>
                      <span>{formatRelativeDate(doc.updatedAt)}</span>
                    </div>
                  </div>
                  {isConfirming ? (
                    <button
                      className="btn-small"
                      style={{
                        color: "var(--danger)",
                        borderColor: "rgba(251,70,76,0.4)",
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteId(null);
                        onDeleteDoc(doc.id);
                      }}
                    >
                      Delete
                    </button>
                  ) : (
                    <button
                      className="doc-item-delete"
                      title="Delete note"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteId(doc.id);
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="sidebar-section sidebar-section-bottom">
        <div className="section-header">
          <div className="section-title-group">
            <Link2 size={13} color="var(--text-muted)" />
            <span className="section-title">Links</span>
          </div>
          <button
            className={`icon-btn ${addingLink ? "active" : ""}`}
            onClick={() => setAddingLink((v) => !v)}
            title="Add link"
          >
            {addingLink ? <X size={14} /> : <Plus size={15} />}
          </button>
        </div>

        <div className="section-body">
          {addingLink && (
            <form className="link-add-form" onSubmit={handleLinkSubmit}>
              <input
                className="link-input"
                placeholder="Title (optional)"
                value={linkTitle}
                onChange={(e) => setLinkTitle(e.target.value)}
                autoFocus
              />
              <input
                className="link-input"
                placeholder="https://…"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                required
              />
              <div className="link-form-actions">
                <button
                  type="button"
                  className="btn-small"
                  onClick={() => setAddingLink(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-small primary">
                  Save
                </button>
              </div>
            </form>
          )}

          {links.length === 0 ? (
            <div className="empty-hint">
              Pin citations from the right bar or add reference links here.
            </div>
          ) : (
            links.map((link) => (
              <div key={link.id} className="link-item">
                <button
                  className="link-item-anchor"
                  onClick={() => openExternalUrl(link.url)}
                  title={link.url}
                >
                  <span className="link-item-title">{link.title}</span>
                  <span className="link-item-host">{hostOf(link.url)}</span>
                </button>
                <div className="link-item-actions">
                  <button
                    className="card-action-btn"
                    title="Insert markdown link into note"
                    onClick={() => onInsertMarkdownLink(link.title, link.url)}
                  >
                    <ArrowDownToLine size={12} />
                  </button>
                  <button
                    className="card-action-btn"
                    title="Open in browser"
                    onClick={() => openExternalUrl(link.url)}
                  >
                    <ExternalLink size={12} />
                  </button>
                  <button
                    className="card-action-btn danger"
                    title="Remove link"
                    onClick={() => onDeleteLink(link.id)}
                  >
                    <X size={12} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </aside>
  );
};
