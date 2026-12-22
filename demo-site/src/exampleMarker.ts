export function exampleMarker(text: string) {
  const name = /^\s*<!--\s*example:\s*([\w-]+\/[\w.-]+)\s*-->\s*$/.exec(text)?.[1];
  return name ? { name, anchor: `example-${name.replace("/", "-")}` } : undefined;
}
