// Queue of prompts raised by Rust while a session connects (host key, password,
// passphrase, PIN, keyboard-interactive). Answers go straight back to Rust;
// nothing typed in the UI is retained here.

import { createStore, useStore } from "@/lib/store";
import { onPrompt, onPromptClosed, promptAnswer, terminalQuickHostSave } from "@/ipc/commands";
import type { PromptAnswer, PromptEvent, Uuid } from "@/ipc/types";
import { setActiveTab, terminalStore } from "@/terminal/store";

interface PromptState {
  queue: PromptEvent[];
}

export const promptStore = createStore<PromptState>({ queue: [] });

export const usePrompts = <S>(selector: (s: PromptState) => S) => useStore(promptStore, selector);

/** First open prompt of a session (the one its connection view answers inline). */
export const promptForSession = (s: PromptState, sessionId: Uuid) =>
  s.queue.find((p) => p.session_id === sessionId) ?? null;

const saveChoices = new Map<Uuid, Promise<null>>();

export async function setQuickHostSave(sessionId: Uuid, enabled: boolean) {
  const request = terminalQuickHostSave(sessionId, enabled);
  saveChoices.set(sessionId, request);
  try {
    await request;
  } finally {
    if (saveChoices.get(sessionId) === request) saveChoices.delete(sessionId);
  }
}

export function answerPrompt(id: Uuid, answer: PromptAnswer) {
  const prompt = promptStore.get().queue.find((p) => p.id === id);
  if (!prompt) return;
  promptStore.set((s) => ({ queue: s.queue.filter((p) => p.id !== id) }));
  const pendingChoice = saveChoices.get(prompt.session_id);
  // The final answer may complete login immediately. Apply the checkbox first.
  if (pendingChoice) {
    void pendingChoice.catch(() => undefined).then(() => promptAnswer(id, answer));
  } else {
    void promptAnswer(id, answer);
  }
}

let started: Promise<void> | null = null;

/** Subscribe to the Rust prompt events once for the app's lifetime (started on import). */
function startPromptListener(): Promise<void> {
  if (started) return started;
  started = Promise.all([
    onPrompt((p) => {
      promptStore.set((s) => (s.queue.some((x) => x.id === p.id) ? s : { queue: [...s.queue, p] }));
      const tab = terminalStore.get().tabs.find((t) => t.paneIds.includes(p.session_id));
      if (tab) setActiveTab(tab.id);
    }),
    onPromptClosed((c) =>
      promptStore.set((s) => ({ queue: s.queue.filter((x) => x.id !== c.id) })),
    ),
  ]).then(() => undefined);
  return started;
}

void startPromptListener();
