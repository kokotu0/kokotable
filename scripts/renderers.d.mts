export type Kit = "mui" | "shadcn" | "tailwind" | "mantine";
export const hasRegistry: boolean;
export const kitPeers: Record<Kit, string[]>;
export const presentKits: Kit[];
export const allKits: Kit[];
export const availableKits: Kit[];
export const demoKits: Kit[];
export const shadcnAliases: { find: string; replacement: string }[];
export const rendererAliases: typeof shadcnAliases;
