export { muiRenderer as renderer } from "kokotable/renderers/mui";
import { ThemeProvider } from "@mui/material";
import { muiTheme } from "../themes";
import { useSiteTheme } from "../theme";
import type { ReactNode } from "react";
export function Theme({ dark, children }: { dark: boolean; children: ReactNode }) {
  const site = useSiteTheme();
  return <ThemeProvider theme={muiTheme(site, dark ? "dark" : "light")}>{children}</ThemeProvider>;
}
export { Button } from "../../../packages/renderers/mui/src/primitives";
export { pivotControls } from "../../optional/pivot/Controls";
