import { Alert, Button } from "@mui/material";
import { dismissBanner, restartToUpdate, useUpdate } from "./store";
import { tr } from "@/i18n";

/** Show when an update is ready to install or needs a restart. */
export function UpdateBanner({ onOpenSettings }: { onOpenSettings: () => void }) {
  const banner = useUpdate((s) => s.banner);
  const phase = useUpdate((s) => s.phase);
  if (!banner || (phase.kind !== "available" && phase.kind !== "installed")) return null;
  const installed = phase.kind === "installed";
  return (
    <Alert
      severity="info"
      variant="outlined"
      onClose={dismissBanner}
      sx={{ borderRadius: 0, borderLeft: 0, borderRight: 0, borderTop: 0, py: 0 }}
      action={
        <>
          {installed ? (
            <Button size="small" onClick={() => void restartToUpdate()}>
              {tr("Restart to finish")}
            </Button>
          ) : (
            <Button size="small" onClick={onOpenSettings}>
              {tr("View")}
            </Button>
          )}
          <Button size="small" onClick={dismissBanner}>
            {tr("Later")}
          </Button>
        </>
      }
    >
      {installed
        ? tr("Termoso {version} is installed and will run after a restart.", { version: phase.version })
        : tr("Termoso {version} is available.", { version: phase.info.version })}
    </Alert>
  );
}
