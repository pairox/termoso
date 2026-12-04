import { useCallback } from "react";
import type { HostCard, Uuid } from "@/ipc/types";
import { openTerminal } from "@/terminal/store";
import { savedHostFor, type QuickTarget } from "./links";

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
