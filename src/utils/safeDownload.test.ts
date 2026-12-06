import assert from 'node:assert/strict';
import test from 'node:test';
import { buildZipArchive } from './zipBuilder';
import { fetchVerifiedDownload, isHtmlPayload, isPkzipBuffer } from './safeDownload';

test('isPkzipBuffer validates genuine PKZIP archives and rejects HTML redirects', () => {
  const encoder = new TextEncoder();
  const validZip = buildZipArchive([{ path: 'hello.txt', data: encoder.encode('hello') }]);
  assert.equal(isPkzipBuffer(validZip), true);

  const htmlBytes = encoder.encode('<!DOCTYPE html><html><body>Sign in</body></html>');
  assert.equal(isPkzipBuffer(htmlBytes), false);
  assert.equal(isHtmlPayload('text/html; charset=utf-8', htmlBytes), true);
  assert.equal(isHtmlPayload('application/octet-stream', htmlBytes), true);
  assert.equal(isHtmlPayload('application/zip', validZip), false);
});

test('fetchVerifiedDownload rejects HTML auth redirects on ZIP downloads instead of saving .zip.html', async () => {
  const htmlResponse = new Response('<!DOCTYPE html><html><body>Login</body></html>', {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });

  await assert.rejects(
    () =>
      fetchVerifiedDownload('/api/export/workspace.zip', {
        expectZip: true,
        fetchImpl: async () => htmlResponse,
      }),
    /non-ZIP response/i
  );
});

test('fetchVerifiedDownload returns verified application/zip bytes for valid PKZIP responses', async () => {
  const validZip = buildZipArchive([
    { path: 'kinto/README.md', data: new TextEncoder().encode('# Kinto') },
  ]);
  const exactBuf = validZip.buffer.slice(
    validZip.byteOffset,
    validZip.byteOffset + validZip.byteLength
  ) as ArrayBuffer;
  const zipResponse = new Response(exactBuf, {
    status: 200,
    headers: { 'Content-Type': 'application/zip' },
  });

  const result = await fetchVerifiedDownload('/api/export/workspace.zip', {
    expectZip: true,
    fetchImpl: async () => zipResponse,
  });

  assert.equal(result.mimeType, 'application/zip');
  assert.equal(isPkzipBuffer(result.bytes), true);
  assert.equal(result.bytes.byteLength, validZip.byteLength);
});

test('fetchVerifiedDownload rejects accidental HTML fallback on non-HTML files but allows index.html', async () => {
  const htmlResponse = () =>
    new Response('<!doctype html><html><body>App</body></html>', {
      status: 200,
      headers: { 'Content-Type': 'text/html' },
    });

  await assert.rejects(
    () =>
      fetchVerifiedDownload('/api/export/file?path=server.ts', {
        allowHtml: false,
        fetchImpl: async () => htmlResponse(),
      }),
    /HTML redirect/i
  );

  const allowed = await fetchVerifiedDownload('/api/export/file?path=index.html', {
    allowHtml: true,
    fetchImpl: async () => htmlResponse(),
  });
  assert.equal(allowed.mimeType, 'text/html;charset=utf-8');
  assert.ok(allowed.bytes.byteLength > 0);
});
