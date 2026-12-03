// Top-level navigation: which top tab is showing (vaults home / SFTP / a
// terminal tab) and which sidebar section is open inside the vaults tab.

import { useEffect, useRef } from "react";
import { createStore, useStore } from "@/lib/store";
import { HOME_TAB, setActiveTab, terminalStore } from "@/terminal/store";
import type { Uuid } from "@/ipc/types";

export type Section = "hosts" | "keychain" | "forwarding" | "snippets" | "knownHosts" | "logs";

/** `terminalStore.activeTabId` is the source of truth for the top tab; the SFTP
 *  tab is one more pseudo id alongside `HOME_TAB`. */
export const SFTP_TAB = "sftp";
/** The "New Tab" page opened by the `+` after the session tabs. */
export const NEW_TAB = "newtab";
/** The Serial connection page (Hosts toolbar → Serial); becomes a terminal on Connect. */
export const SERIAL_TAB = "serial";

interface NavState {
  section: Section;
  /** Settings is a window over the app (Termius style), not a sidebar section. */
  settingsOpen: boolean;
  /** Settings sub-page (Settings is a page group like Termius' settings window). */
  settingsPage: SettingsPage;
  /** "New …" picked from the top bar; the section page consumes it. */
  pendingCreate: CreateKind | null;
  /** Host whose edit panel should open once the hosts page shows. */
  pendingEdit: Uuid | null;
  /** Host a new port-forwarding rule should be pre-filled with. */
  pendingForwardHost: Uuid | null;
  /** A file the OS opened with the app (Open with… / drop on the icon); the matching page imports it. */
  pendingOpenFile: string | null;
}

export type SettingsPage =
  | "vaults"
  | "security"
  | "general"
  | "terminal"
  | "keyboard"
  | "sftp"
  | "logs"
  | "updates"
  | "about";

export type CreateKind = "host" | "group" | "snippet";

export const navStore = createStore<NavState>({
  section: "hosts",
  settingsOpen: false,
  settingsPage: "general",
  pendingCreate: null,
  pendingEdit: null,
  pendingForwardHost: null,
  pendingOpenFile: null,
});

export const useNav = <S>(selector: (s: NavState) => S) => useStore(navStore, selector);

export function goToSection(section: Section) {
  navStore.set((s) => (s.section === section ? s : { ...s, section }));
  setActiveTab(HOME_TAB);
}

export function goToSettings(page?: SettingsPage) {
  navStore.set((s) => ({ ...s, settingsOpen: true, settingsPage: page ?? s.settingsPage }));
}

export function closeSettings() {
  navStore.set((s) => (s.settingsOpen ? { ...s, settingsOpen: false } : s));
}

export function setSettingsPage(page: SettingsPage) {
  navStore.set((s) => (s.settingsPage === page ? s : { ...s, settingsPage: page }));
}

export function requestCreate(kind: CreateKind) {
  navStore.set((s) => ({
    ...s,
    section: kind === "snippet" ? "snippets" : "hosts",
    pendingCreate: kind,
  }));
  setActiveTab(HOME_TAB);
}

/** Hand a file path to the page that imports that kind of file. */
export function requestOpenFile(path: string) {
  navStore.set((s) => ({ ...s, pendingOpenFile: path }));
}

/**
 * Consume `requestOpenFile` paths accepted by `matches` — one made just before
 * the page mounted and later ones while it shows.
 */
export function useOpenFileRequests(
  matches: (path: string) => boolean,
  onFile: (path: string) => void,
) {
  const cb = useRef({ matches, onFile });
  useEffect(() => {
    cb.current = { matches, onFile };
  });
  useEffect(() => {
    const take = () => {
      const path = navStore.get().pendingOpenFile;
      if (!path || !cb.current.matches(path)) return;
      navStore.set((s) => ({ ...s, pendingOpenFile: null }));
      cb.current.onFile(path);
    };
    const timer = setTimeout(take, 0);
    const unsubscribe = navStore.subscribe(take);
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, []);
}

export function requestEditHost(id: Uuid) {
  navStore.set((s) => ({ ...s, section: "hosts", pendingEdit: id }));
  setActiveTab(HOME_TAB);
}

/** Open Port Forwarding with a new-rule dialog for `hostId`. */
export function requestForwardingRule(hostId: Uuid) {
  navStore.set((s) => ({ ...s, section: "forwarding", pendingForwardHost: hostId }));
  setActiveTab(HOME_TAB);
}

function usePendingHost(key: "pendingEdit" | "pendingForwardHost", onTake: (id: Uuid) => void) {
  const cb = useRef(onTake);
  useEffect(() => {
    cb.current = onTake;
  });
  useEffect(() => {
    const take = () => {
      const id = navStore.get()[key];
      if (!id) return;
      navStore.set((s) => ({ ...s, [key]: null }));
      cb.current(id);
    };
    const timer = setTimeout(take, 0);
    const unsubscribe = navStore.subscribe(take);
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [key]);
}

/** Open the edit panel for hosts requested via `requestEditHost`. */
export const useEditRequests = (onEdit: (id: Uuid) => void) =>
  usePendingHost("pendingEdit", onEdit);

/** Start a rule for the host requested via `requestForwardingRule`. */
export const useForwardRequests = (onRule: (hostId: Uuid) => void) =>
  usePendingHost("pendingForwardHost", onRule);

/**
 * Run `onCreate` for "New …" requests of the given kinds — both ones made
 * while the page is showing and one made just before it mounted.
 */
export function useCreateRequests(kinds: CreateKind[], onCreate: (kind: CreateKind) => void) {
  const key = kinds.join(",");
  const cb = useRef(onCreate);
  useEffect(() => {
    cb.current = onCreate;
  });
  useEffect(() => {
    const take = () => {
      const kind = navStore.get().pendingCreate;
      if (!kind || !key.split(",").includes(kind)) return;
      navStore.set((s) => ({ ...s, pendingCreate: null }));
      cb.current(kind);
    };
    const timer = setTimeout(take, 0);
    const unsubscribe = navStore.subscribe(take);
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [key]);
}

export function goToSftp() {
  setActiveTab(SFTP_TAB);
}

export function goToNewTab() {
  setActiveTab(NEW_TAB);
}

export function goToSerial() {
  setActiveTab(SERIAL_TAB);
}

export function goHome() {
  setActiveTab(HOME_TAB);
}

export const isHomeTab = (id: string) => id === HOME_TAB;
export const isSftpTab = (id: string) => id === SFTP_TAB;
export const isNewTab = (id: string) => id === NEW_TAB;
export const isSerialTab = (id: string) => id === SERIAL_TAB;

export function activeTopTab(): string {
  return terminalStore.get().activeTabId;
}
