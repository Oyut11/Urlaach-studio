import assert from "node:assert/strict";
import test from "node:test";
import { register } from "node:module";

register(new URL("./ts-ext-loader.mjs", import.meta.url));

const { useAgentHandoff } = await import("../src/generation/stores/handoff.ts");

test("queueChatLaunch and consumeChatLaunch deliver prompt + attachment atomically once", () => {
  const store = useAgentHandoff.getState();
  const queued = store.queueChatLaunch({
    prompt: "Байна уу?",
    attachmentName: "script.txt",
    attachmentText: "Эхний үзэгдэл",
  });

  assert.ok(queued.id.startsWith("chat-launch-"));
  assert.equal(useAgentHandoff.getState().pendingChatLaunch?.id, queued.id);

  // Mismatched id must not consume the queued launch
  assert.equal(useAgentHandoff.getState().consumeChatLaunch("wrong-id"), null);
  assert.equal(useAgentHandoff.getState().pendingChatLaunch?.id, queued.id);

  // Matching id consumes once and clears
  const consumed = useAgentHandoff.getState().consumeChatLaunch(queued.id);
  assert.deepEqual(consumed, queued);
  assert.equal(useAgentHandoff.getState().pendingChatLaunch, null);

  // Second consume is a safe no-op (StrictMode idempotency)
  assert.equal(useAgentHandoff.getState().consumeChatLaunch(queued.id), null);
});

test("queueDirectorLaunch and consumeDirectorLaunch deliver prompt + options atomically once", () => {
  const store = useAgentHandoff.getState();
  const queued = store.queueDirectorLaunch({
    prompt: "Богино киноны санаа гаргая",
    format: "short_film",
    targetDuration: 30,
    uploadedScript: "Сайн уу",
  });

  assert.ok(queued.id.startsWith("dir-launch-"));
  assert.equal(useAgentHandoff.getState().pendingDirectorLaunch?.id, queued.id);

  assert.equal(useAgentHandoff.getState().consumeDirectorLaunch("wrong-id"), null);

  const consumed = useAgentHandoff.getState().consumeDirectorLaunch(queued.id);
  assert.deepEqual(consumed, queued);
  assert.equal(useAgentHandoff.getState().pendingDirectorLaunch, null);
  assert.equal(useAgentHandoff.getState().consumeDirectorLaunch(queued.id), null);
});

test("pending home launches are excluded from persisted handoff state", () => {
  const persistApi = useAgentHandoff.persist;
  const options = persistApi.getOptions();
  useAgentHandoff.getState().queueChatLaunch({ prompt: "hello" });
  useAgentHandoff.getState().queueDirectorLaunch({ prompt: "scene idea", targetDuration: 15 });

  const persisted = options.partialize(useAgentHandoff.getState());
  assert.equal("pendingChatLaunch" in persisted, false);
  assert.equal("pendingDirectorLaunch" in persisted, false);

  // Clean up
  useAgentHandoff.getState().consumeChatLaunch();
  useAgentHandoff.getState().consumeDirectorLaunch();
});
