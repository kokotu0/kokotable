export interface AppFileOptions { selection?: boolean; rowNumbers?: boolean; grouping?: boolean; columnSet?: string; presets?: boolean }
export function appFiles(read: (file: string) => string, mode: "client" | "server", renderer: string, api: string, opts?: AppFileOptions): [string, string, string][];
export function singleApp(read: (file: string) => string, mode: "client" | "server", renderer: string, api: string): string;
