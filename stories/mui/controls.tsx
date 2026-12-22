import type { PropsWithChildren } from "react";
import { ThemeProvider, createTheme } from "@mui/material";

export {
  Alert,
  AlertTitle,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  IconButton,
  LinearProgress,
  MenuItem,
  Paper,
  Skeleton,
  Snackbar,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material";
export { default as AccountTreeIcon } from "@mui/icons-material/AccountTree";
export { default as AddIcon } from "@mui/icons-material/Add";
export { default as AutoAwesomeIcon } from "@mui/icons-material/AutoAwesome";
export { default as CloseIcon } from "@mui/icons-material/Close";
export { default as ContentCopyIcon } from "@mui/icons-material/ContentCopy";
export { default as DeleteIcon } from "@mui/icons-material/Delete";
export { default as DownloadIcon } from "@mui/icons-material/Download";
export { default as EditIcon } from "@mui/icons-material/Edit";
export { default as FunctionsIcon } from "@mui/icons-material/Functions";
export { default as InboxIcon } from "@mui/icons-material/Inbox";
export { default as InfoOutlinedIcon } from "@mui/icons-material/InfoOutlined";
export { default as LockIcon } from "@mui/icons-material/Lock";
export { default as NorthIcon } from "@mui/icons-material/North";
export { default as NotificationsIcon } from "@mui/icons-material/Notifications";
export { default as RedoIcon } from "@mui/icons-material/Redo";
export { default as SaveIcon } from "@mui/icons-material/Save";
export { default as SouthIcon } from "@mui/icons-material/South";
export { default as SwapHorizIcon } from "@mui/icons-material/SwapHoriz";
export { default as TuneIcon } from "@mui/icons-material/Tune";
export { default as UndoIcon } from "@mui/icons-material/Undo";

const darkTheme = createTheme({
  palette: { mode: "dark", primary: { main: "#60a5fa" } },
  typography: { fontSize: 13 },
  components: { MuiTableCell: { styleOverrides: { root: { paddingTop: 4, paddingBottom: 4 } } } },
});

export const darkExample = '<ThemeProvider theme={createTheme({ palette: { mode: "dark" } })}>';
export function DarkPanel({ children }: PropsWithChildren) {
  return <ThemeProvider theme={darkTheme}>{children}</ThemeProvider>;
}
