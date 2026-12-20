/** The path to one of the app's own files, wherever the build is served from. */
export function publicFile(name: string): string {
  return `${import.meta.env.BASE_URL}${name}`;
}
