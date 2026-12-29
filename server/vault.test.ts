import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { assertSafeId, countWords, VaultStore } from "./vault";

test("VaultStore creates, saves, renames, tracks meta & links, and deletes docs", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "write-more-test-"));
  try {
    const store = new VaultStore(() => tmpDir);
    const initial = store.listDocs();
    assert.equal(initial.length, 1);
    assert.equal(initial[0].title, "Welcome to Write More");

    const created = store.createDoc("AI Safety Essay");
    assert.equal(created.filename, "AI Safety Essay.md");
    assert.equal(created.wordCount, 0);

    const saved = store.saveDoc(created.id, {
      content: "Scalable oversight matters for frontier models.",
      title: "AI Safety Notes",
    });
    assert.equal(saved.id, "AI Safety Notes.md");
    assert.equal(saved.wordCount, 6);

    const updatedMeta = store.updateDocMeta(saved.id, (meta) => ({
      ...meta,
      autoCitationsUsed: 2,
      autoStructureDone: true,
    }));
    assert.equal(updatedMeta.autoCitationsUsed, 2);
    assert.equal(updatedMeta.autoStructureDone, true);

    const link = store.addLink({
      title: "Anthropic Research",
      url: "https://www.anthropic.com/research",
    });
    assert.ok(store.listLinks().some((l) => l.id === link.id));

    store.deleteLink(link.id);
    assert.ok(!store.listLinks().some((l) => l.id === link.id));

    store.deleteDoc(saved.id);
    assert.ok(!store.listDocs().some((d) => d.id === saved.id));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("assertSafeId blocks path traversal and non-md files", () => {
  assert.throws(() => assertSafeId("../secret.md"));
  assert.throws(() => assertSafeId("sub/note.md"));
  assert.throws(() => assertSafeId("note.txt"));
  assert.throws(() => assertSafeId(".hidden.md"));
  assert.equal(assertSafeId("Daily Note.md"), "Daily Note.md");
});

test("countWords handles markdown whitespace accurately", () => {
  assert.equal(countWords(""), 0);
  assert.equal(countWords("   \n\t "), 0);
  assert.equal(countWords("# Heading\nOne two   three."), 5);
});
