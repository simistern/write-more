import React, { useState } from "react";
import { FolderOpen, X } from "lucide-react";
import { PublicConfig } from "../types";

interface SettingsModalProps {
  config: PublicConfig;
  onClose: () => void;
  onSave: (patch: {
    vaultDir?: string;
    autoCitationCap?: number;
    structureWordThreshold?: number;
    openrouterModel?: string;
    openrouterApiKey?: string;
    firecrawlApiKey?: string;
  }) => Promise<void>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  config,
  onClose,
  onSave,
}) => {
  const [vaultDir, setVaultDir] = useState(config.vaultDir);
  const [autoCitationCap, setAutoCitationCap] = useState(
    String(config.autoCitationCap)
  );
  const [structureWordThreshold, setStructureWordThreshold] = useState(
    String(config.structureWordThreshold)
  );
  const [openrouterModel, setOpenrouterModel] = useState(
    config.openrouterModel
  );
  const [openrouterApiKey, setOpenrouterApiKey] = useState("");
  const [firecrawlApiKey, setFirecrawlApiKey] = useState("");
  const [saving, setSaving] = useState(false);

  const handlePickFolder = async () => {
    const picked = await window.writeMoreDesktop?.pickVaultFolder();
    if (picked) setVaultDir(picked);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        vaultDir: vaultDir.trim(),
        autoCitationCap: Number(autoCitationCap) || 7,
        structureWordThreshold: Number(structureWordThreshold) || 260,
        openrouterModel: openrouterModel.trim(),
        ...(openrouterApiKey.trim()
          ? { openrouterApiKey: openrouterApiKey.trim() }
          : {}),
        ...(firecrawlApiKey.trim()
          ? { firecrawlApiKey: firecrawlApiKey.trim() }
          : {}),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <div className="modal-header">
          <h3 className="modal-title">Settings</h3>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div className="field">
          <label>Vault folder (.md files)</label>
          <div className="field-row">
            <input
              value={vaultDir}
              onChange={(e) => setVaultDir(e.target.value)}
            />
            {window.writeMoreDesktop?.isElectron && (
              <button
                type="button"
                className="btn-small"
                style={{ height: 32, display: "inline-flex", alignItems: "center", gap: 5 }}
                onClick={handlePickFolder}
              >
                <FolderOpen size={13} />
                Browse
              </button>
            )}
          </div>
        </div>

        <div className="field-grid">
          <div className="field">
            <label>Auto citations cap / piece</label>
            <input
              type="number"
              min={1}
              max={30}
              value={autoCitationCap}
              onChange={(e) => setAutoCitationCap(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Structure check (words)</label>
            <input
              type="number"
              min={50}
              max={2000}
              value={structureWordThreshold}
              onChange={(e) => setStructureWordThreshold(e.target.value)}
            />
          </div>
        </div>

        <div className="field">
          <label>OpenRouter model</label>
          <input
            value={openrouterModel}
            onChange={(e) => setOpenrouterModel(e.target.value)}
          />
        </div>

        <div className="field">
          <label>
            <span>OpenRouter API key</span>
            <span
              className={`key-status ${config.hasOpenRouterKey ? "" : "missing"}`}
            >
              {config.hasOpenRouterKey ? "Configured" : "Not set"}
            </span>
          </label>
          <input
            type="password"
            placeholder={
              config.hasOpenRouterKey
                ? "Leave blank to keep existing key"
                : "sk-or-…"
            }
            value={openrouterApiKey}
            onChange={(e) => setOpenrouterApiKey(e.target.value)}
          />
        </div>

        <div className="field">
          <label>
            <span>Firecrawl API key</span>
            <span
              className={`key-status ${config.hasFirecrawlKey ? "" : "missing"}`}
            >
              {config.hasFirecrawlKey ? "Configured" : "Not set"}
            </span>
          </label>
          <input
            type="password"
            placeholder={
              config.hasFirecrawlKey
                ? "Leave blank to keep existing key"
                : "fc-…"
            }
            value={firecrawlApiKey}
            onChange={(e) => setFirecrawlApiKey(e.target.value)}
          />
        </div>

        <div className="modal-footer">
          <button type="button" className="btn-small" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-small primary" disabled={saving}>
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
    </div>
  );
};
