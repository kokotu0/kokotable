export const DOCS_DIR = "demo-site/docs";

export function repoPathOfDocAsset(globPath: string): string {
  return globPath.replace(/^\.\.\/docs\//, DOCS_DIR + "/");
}

export function repoFileOf(slug: string): string {
  return `${DOCS_DIR}/${slug}.md`;
}

export function docSlugOf(file: string): string | undefined {
  return file.startsWith(DOCS_DIR + "/") && file.endsWith(".md") ? file.slice(DOCS_DIR.length + 1, -3) : undefined;
}
