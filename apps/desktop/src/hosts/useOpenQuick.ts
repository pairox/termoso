import { useCallback } from "react";
import { useSnackbar } from "@/components/Snackbar";
import { tr } from "@/i18n";
import type { HostCard, Uuid } from "@/ipc/types";
import { openTerminal } from "@/terminal/store";
import {
  looksLikeInventoryHost,
  parseInventoryHost,
  savedHostFor,
  type QuickTarget,
} from "./links";

/**
 * Connect to a typed `user@host:port` target. A host that is already saved
 * opens through its entry (so its keys and password apply). A new SSH target
 * offers to save the connection in the connection view.
 */
export function useOpenQuick(vaultId: Uuid | null, readOnly: boolean, hosts: HostCard[]) {
  return useCallback(
    (t: QuickTarget) => {
      const saved = savedHostFor(t, hosts);
      if (saved) {
        openTerminal({ kind: "host", host_id: saved.id, vault_id: saved.vaultId });
        return;
      }
      openTerminal({ ...t, save_vault_id: readOnly ? null : vaultId });
    },
    [hosts, vaultId, readOnly],
  );
}

/** Returns true when the input was handled as inventory, including malformed entries. */
export function useOpenInventoryHost(vaultId: Uuid | null, readOnly: boolean) {
  const snackbar = useSnackbar();
  return (input: string) => {
    if (!looksLikeInventoryHost(input)) return false;
    const inventory = parseInventoryHost(input);
    if (!inventory) {
      snackbar.notify(tr("Invalid Ansible inventory host line."), "error");
      return true;
    }
    openTerminal(
      { ...inventory.target, save_vault_id: readOnly ? null : vaultId },
      { quickPassword: inventory.password },
    );
    return true;
  };
}
