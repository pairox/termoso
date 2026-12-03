import {
  Box,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Typography,
} from "@mui/material";
import DnsRoundedIcon from "@mui/icons-material/DnsRounded";
import FolderRoundedIcon from "@mui/icons-material/FolderRounded";
import SwapHorizRoundedIcon from "@mui/icons-material/SwapHorizRounded";
import CodeRoundedIcon from "@mui/icons-material/CodeRounded";
import KeyRoundedIcon from "@mui/icons-material/KeyRounded";
import VerifiedUserRoundedIcon from "@mui/icons-material/VerifiedUserRounded";
import ArticleRoundedIcon from "@mui/icons-material/ArticleRounded";
import SettingsRoundedIcon from "@mui/icons-material/SettingsRounded";
import CloudOffRoundedIcon from "@mui/icons-material/CloudOffRounded";
import type { ReactNode } from "react";
import { useAppInfo } from "@/ipc/hooks";
import { sizes } from "@/theme/theme";
import { useTerminal } from "@/terminal/store";
import { goToSection, goToSettings, goToSftp, isSftpTab, useNav, type Section } from "./navigation";
import { tr, msg } from "@/i18n";

interface Item {
  id: Section | "sftp" | "settings";
  label: string;
  icon: ReactNode;
}

const items: Item[] = [
  { id: "hosts", label: msg("Hosts"), icon: <DnsRoundedIcon fontSize="small" /> },
  { id: "sftp", label: msg("SFTP"), icon: <FolderRoundedIcon fontSize="small" /> },
  { id: "keychain", label: msg("Keychain"), icon: <KeyRoundedIcon fontSize="small" /> },
  {
    id: "forwarding",
    label: msg("Port Forwarding"),
    icon: <SwapHorizRoundedIcon fontSize="small" />,
  },
  { id: "snippets", label: msg("Snippets"), icon: <CodeRoundedIcon fontSize="small" /> },
  {
    id: "knownHosts",
    label: msg("Known Hosts"),
    icon: <VerifiedUserRoundedIcon fontSize="small" />,
  },
  { id: "logs", label: msg("Logs"), icon: <ArticleRoundedIcon fontSize="small" /> },
];

export function Sidebar() {
  const section = useNav((s) => s.section);
  const settingsOpen = useNav((s) => s.settingsOpen);
  const sftp = useTerminal((s) => isSftpTab(s.activeTabId));
  const { data: info } = useAppInfo();

  return (
    <Box
      component="nav"
      sx={{
        width: sizes.sidebar,
        flexShrink: 0,
        display: "flex",
        flexDirection: "column",
        bgcolor: "surface.lowest",
        borderRight: 1,
        borderColor: "border.light",
      }}
    >
      <List disablePadding sx={{ flex: 1, overflowY: "auto", px: 1, pt: 1 }}>
        {items.map((item) => (
          <NavItem
            key={item.id}
            item={item}
            selected={item.id === "sftp" ? sftp : !sftp && section === item.id}
            onClick={() =>
              item.id === "sftp"
                ? goToSftp()
                : item.id === "settings"
                  ? goToSettings()
                  : goToSection(item.id)
            }
          />
        ))}
      </List>
      <Box sx={{ px: 1, pb: 1 }}>
        <NavItem
          item={{
            id: "settings",
            label: tr("Settings"),
            icon: <SettingsRoundedIcon fontSize="small" />,
          }}
          selected={settingsOpen}
          onClick={() => goToSettings()}
        />
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, px: 2, py: 0.75 }}>
          <CloudOffRoundedIcon fontSize="small" sx={{ color: "text.secondary" }} />
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" noWrap>{tr("Local vault")}</Typography>
            {info?.version && (
              <Typography variant="caption" color="text.secondary">v{info.version}</Typography>
            )}
          </Box>
        </Box>
      </Box>
    </Box>
  );
}

function NavItem({
  item,
  selected,
  onClick,
}: {
  item: Item;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <ListItemButton selected={selected} onClick={onClick} sx={{ my: 0.25, minHeight: 34 }}>
      <ListItemIcon sx={{ color: selected ? "text.primary" : "text.secondary" }}>
        {item.icon}
      </ListItemIcon>
      <ListItemText
        primary={tr(item.label)}
        slotProps={{
          primary: {
            variant: "body1",
            sx: { fontWeight: 500, color: selected ? "text.primary" : "text.secondary" },
          },
        }}
      />
    </ListItemButton>
  );
}
