/** Saves `part` to the browser's downloads under `name`, as a file of the given MIME `type`. */
export function download(name: string, part: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([part], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 40_000);
}
