import { List, ListItem, ListItemIcon, ListItemText } from "@mui/material";
import { Page, PageBody } from "@/components/PageHeader";
import { EmptyState } from "@/components/EmptyState";
import { Loading, SectionCard } from "@/components/ui";
import { useVaults } from "@/ipc/hooks";
import { errorMessage } from "@/ipc/types";
import { vaultHint, vaultIcon } from "@/app/vault";
import { tr } from "@/i18n";

export function VaultsPage() {
  const vaults = useVaults();

  return (
    <Page>
      <PageBody>
        {vaults.isPending ? (
          <Loading />
        ) : vaults.error ? (
          <EmptyState title={tr("Vault unavailable")} description={errorMessage(vaults.error)} />
        ) : (
          <SectionCard title={tr("Vaults")}>
            <List disablePadding>
              {vaults.data.map((vault) => (
                <ListItem key={vault.id} disableGutters>
                  <ListItemIcon>{vaultIcon(vault)}</ListItemIcon>
                  <ListItemText primary={vault.name} secondary={vaultHint(vault)} />
                </ListItem>
              ))}
            </List>
          </SectionCard>
        )}
      </PageBody>
    </Page>
  );
}
