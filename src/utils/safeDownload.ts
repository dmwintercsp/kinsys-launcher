export interface VerifiedDownloadResult {
  bytes: Uint8Array;
  mimeType: string;
}

/**
 * Checks whether a byte buffer starts with a valid PKZIP local file header (`PK\x03\x04`)
 * or empty-archive EOCD (`PK\x05\x06`).
 */
export function isPkzipBuffer(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 22) return false;
  const isLocalHeader =
    bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  const isEmptyArchive =
    bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x05 && bytes[3] === 0x06;
  return isLocalHeader || isEmptyArchive;
}

/**
 * Detects whether an HTTP response is actually an HTML page (such as an auth redirect
 * or SPA fallback page) so the browser never saves HTML as `.zip.html` or `.ts.html`.
 */
export function isHtmlPayload(contentType: string, bytes: Uint8Array): boolean {
  if (/text\/html/i.test(contentType)) {
    return true;
  }
  const headLen = Math.min(bytes.byteLength, 256);
  const headText = new TextDecoder('utf-8', { fatal: false })
    .decode(bytes.subarray(0, headLen))
    .trimStart()
    .toLowerCase();
  return headText.startsWith('<!doctype html') || headText.startsWith('<html');
}

/**
 * Fetches a file or ZIP archive through the authenticated page session (`credentials: 'include'`),
 * verifies that it is not an intercepted HTML page (and verifies PKZIP magic bytes for `.zip`),
 * and returns raw bytes suitable for a local `Blob` download.
 */
export async function fetchVerifiedDownload(
  url: string,
  options: {
    expectZip?: boolean;
    allowHtml?: boolean;
    fetchImpl?: typeof fetch;
  } = {}
): Promise<VerifiedDownloadResult> {
  const fetchFn = options.fetchImpl ?? fetch;
  const res = await fetchFn(url, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`Download failed (HTTP ${res.status}).`);
  }

  const contentType = res.headers.get('content-type') ?? '';
  const buffer = await res.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  if (options.expectZip) {
    if (!isPkzipBuffer(bytes)) {
      throw new Error(
        'Server returned a non-ZIP response instead of an archive. Reload the app and try again.'
      );
    }
    return { bytes, mimeType: 'application/zip' };
  }

  if (!options.allowHtml && isHtmlPayload(contentType, bytes)) {
    throw new Error(
      'Received an HTML redirect instead of the file. Reload the app and try again.'
    );
  }

  return {
    bytes,
    mimeType: options.allowHtml ? 'text/html;charset=utf-8' : 'application/octet-stream',
  };
}

/**
 * Triggers a client-side `Blob` download so mobile browsers (especially Android Chrome inside
 * authenticated iframes) never trigger a separate navigation that gets rewritten to `.zip.html`.
 */
export function saveBlobToDevice(bytes: Uint8Array, filename: string, mimeType: string): void {
  const exactBuffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;
  const blob = new Blob([exactBuffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Keep blob URL alive for 60s so mobile download managers finish reading large archives
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
