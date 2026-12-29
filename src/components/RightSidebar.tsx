import React from "react";
import {
  ArrowDownToLine,
  BookOpen,
  Bookmark,
  ExternalLink,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";
import { openExternalUrl } from "../api";
import { Citation, CitationBadge, DocMeta } from "../types";

interface RightSidebarProps {
  meta: DocMeta;
  autoCitationCap: number;
  structureWordThreshold: number;
  loadingCitations: boolean;
  replacingCitationId: string | null;
  loadingHints: boolean;
  replacingHintId: string | null;
  citationError: string | null;
  hintError: string | null;
  onRefreshCitations: () => void;
  onReplaceCitation: (id: string) => void;
  onDismissCitation: (id: string) => void;
  onInsertCitation: (citation: Citation) => void;
  onPinCitation: (citation: Citation) => void;
  onRefreshHints: () => void;
  onReplaceHint: (id: string) => void;
  onDismissHint: (id: string) => void;
}

function badgeLabel(badge: CitationBadge): string {
  if (badge === "mention") return "Mentioned";
  if (badge === "current") return "Current";
  return "Lindy";
}

export const RightSidebar: React.FC<RightSidebarProps> = ({
  meta,
  autoCitationCap,
  structureWordThreshold,
  loadingCitations,
  replacingCitationId,
  loadingHints,
  replacingHintId,
  citationError,
  hintError,
  onRefreshCitations,
  onReplaceCitation,
  onDismissCitation,
  onInsertCitation,
  onPinCitation,
  onRefreshHints,
  onReplaceHint,
  onDismissHint,
}) => {
  const autoCapped = meta.autoCitationsUsed >= autoCitationCap;

  return (
    <aside className="sidebar sidebar-right">
      {/* Top: Citations & Sources */}
      <div className="sidebar-section sidebar-section-top">
        <div className="section-header">
          <div className="section-title-group">
            <BookOpen size={13} color="var(--text-muted)" />
            <span className="section-title">Citations</span>
            <span
              className={`budget-pill ${autoCapped ? "capped" : ""}`}
              title="Automatic suggestions used for this piece"
            >
              {meta.autoCitationsUsed}/{autoCitationCap} auto
            </span>
          </div>
          <button
            className="icon-btn"
            onClick={onRefreshCitations}
            disabled={loadingCitations}
            title={
              meta.citations.length >= 3
                ? "Generate 3 fresh citations"
                : "Find citations now"
            }
          >
            <RefreshCw
              size={13}
              className={loadingCitations ? "spin" : undefined}
            />
          </button>
        </div>

        <div className="section-body">
          {citationError && <div className="error-banner">{citationError}</div>}

          {meta.citations.length === 0 && !loadingCitations ? (
            <div className="empty-hint">
              Keep writing — up to 3 relevant citations (specific papers you
              mention, current work, or Lindy classics) will appear after you
              pause.
            </div>
          ) : (
            meta.citations.map((c) => {
              const isReplacing = replacingCitationId === c.id;
              return (
                <article key={c.id} className="card">
                  <div className="card-top">
                    <span className={`badge badge-${c.badge}`}>
                      {badgeLabel(c.badge)}
                    </span>
                    <span className="card-source">
                      {c.source}
                      {c.year ? ` · ${c.year}` : ""}
                    </span>
                  </div>

                  <button
                    className="card-title-btn"
                    onClick={() => openExternalUrl(c.url)}
                    title={c.url}
                  >
                    {c.title}
                  </button>

                  <p className="card-reason">{c.reason}</p>

                  <div className="card-actions">
                    <div className="card-actions-left">
                      <button
                        className="card-action-btn"
                        onClick={() => onInsertCitation(c)}
                        title="Insert markdown citation at cursor"
                      >
                        <ArrowDownToLine size={11} />
                        Insert
                      </button>
                      <button
                        className="card-action-btn"
                        onClick={() => onPinCitation(c)}
                        title="Save to Links (bottom left)"
                      >
                        <Bookmark size={11} />
                        Pin
                      </button>
                      <button
                        className="card-action-btn"
                        onClick={() => openExternalUrl(c.url)}
                        title="Open source"
                      >
                        <ExternalLink size={11} />
                      </button>
                    </div>
                    <div className="card-actions-right">
                      <button
                        className="card-action-btn"
                        disabled={isReplacing || loadingCitations}
                        onClick={() => onReplaceCitation(c.id)}
                        title="Regenerate this suggestion"
                      >
                        <RefreshCw
                          size={11}
                          className={isReplacing ? "spin" : undefined}
                        />
                      </button>
                      <button
                        className="card-action-btn danger"
                        onClick={() => onDismissCitation(c.id)}
                        title="Dismiss"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}

          {loadingCitations && meta.citations.length === 0 && (
            <div className="empty-hint">Searching for relevant sources…</div>
          )}

          {autoCapped && (
            <div className="sidebar-footer-note">
              Auto cap reached ({meta.autoCitationsUsed}/{autoCitationCap}).
              Click refresh anytime for more.
            </div>
          )}
        </div>
      </div>

      {/* Bottom: Writing Structure & Grammar Hints */}
      <div className="sidebar-section sidebar-section-bottom">
        <div className="section-header">
          <div className="section-title-group">
            <Sparkles size={13} color="var(--text-muted)" />
            <span className="section-title">Structure & Tips</span>
          </div>
          <button
            className="icon-btn"
            onClick={onRefreshHints}
            disabled={loadingHints}
            title="Check writing structure now"
          >
            <RefreshCw
              size={13}
              className={loadingHints ? "spin" : undefined}
            />
          </button>
        </div>

        <div className="section-body">
          {hintError && <div className="error-banner">{hintError}</div>}

          {meta.hints.length === 0 && !loadingHints ? (
            <div className="empty-hint">
              Auto-checks once around {structureWordThreshold} words (halfway
              through a 10-min piece), or click refresh anytime.
            </div>
          ) : (
            meta.hints.map((h) => {
              const isReplacing = replacingHintId === h.id;
              return (
                <article key={h.id} className="card">
                  <div className="card-top">
                    <span className={`badge badge-${h.category}`}>
                      {h.category}
                    </span>
                    <div className="card-actions-right">
                      <button
                        className="card-action-btn"
                        disabled={isReplacing || loadingHints}
                        onClick={() => onReplaceHint(h.id)}
                        title="Regenerate this tip"
                      >
                        <RefreshCw
                          size={11}
                          className={isReplacing ? "spin" : undefined}
                        />
                      </button>
                      <button
                        className="card-action-btn danger"
                        onClick={() => onDismissHint(h.id)}
                        title="Dismiss"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  </div>

                  <div style={{ fontSize: 12.5, fontWeight: 600 }}>
                    {h.title}
                  </div>
                  <p className="card-reason">{h.suggestion}</p>
                  {h.excerpt && (
                    <div className="card-excerpt">“{h.excerpt}”</div>
                  )}
                </article>
              );
            })
          )}

          {loadingHints && meta.hints.length === 0 && (
            <div className="empty-hint">Reviewing structure & clarity…</div>
          )}
        </div>
      </div>
    </aside>
  );
};
