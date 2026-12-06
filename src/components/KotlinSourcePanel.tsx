import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileCode2,
  FolderArchive,
  FolderOpen,
  Search,
  Smartphone,
} from 'lucide-react';
import { DEFAULT_LAUNCHER_CONFIG } from '../data/apps';
import type { LauncherConfig } from '../types/launcher';
import {
  ANDROID_STARTER_ZIP_FILENAME,
  buildAndroidStudioStarterFiles,
  buildAndroidStudioStarterZip,
} from '../utils/androidProjectZip';
import { getArcSkinConfig } from '../utils/arcSkins';
import {
  fetchVerifiedDownload,
  isPkzipBuffer,
  saveBlobToDevice,
} from '../utils/safeDownload';
import { getVaneStyleMeta, getVaneThemeMeta } from '../utils/vaneThemes';

interface WorkspaceFileItem {
  path: string;
  filename: string;
  sizeBytes: number;
  category: 'components' | 'utils' | 'data-types' | 'assets' | 'config-server';
  isText: boolean;
}

interface KotlinSourcePanelProps {
  config?: LauncherConfig;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function KotlinSourcePanel({ config = DEFAULT_LAUNCHER_CONFIG }: KotlinSourcePanelProps) {
  const projectFiles = useMemo(() => buildAndroidStudioStarterFiles(config), [config]);
  const [sourceScope, setSourceScope] = useState<'android' | 'workspace'>('android');
  const [selectedId, setSelectedId] = useState<string>('activity');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [buildGuide, setBuildGuide] = useState<'phone' | 'desktop'>('phone');
  const [downloadStatus, setDownloadStatus] = useState<string | null>(null);
  const [workspaceZipStatus, setWorkspaceZipStatus] = useState<string | null>(null);
  const [workspaceZipBusy, setWorkspaceZipBusy] = useState<boolean>(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [downloadedSingleId, setDownloadedSingleId] = useState<string | null>(null);

  // Full workspace file catalog state
  const [workspaceFiles, setWorkspaceFiles] = useState<WorkspaceFileItem[]>([]);
  const [workspaceTotalBytes, setWorkspaceTotalBytes] = useState<number>(0);
  const [workspaceLoading, setWorkspaceLoading] = useState<boolean>(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [workspaceQuery, setWorkspaceQuery] = useState<string>('');
  const [workspaceCategory, setWorkspaceCategory] = useState<'all' | WorkspaceFileItem['category']>('all');
  const [selectedWorkspacePath, setSelectedWorkspacePath] = useState<string>('src/App.tsx');
  const [workspacePreview, setWorkspacePreview] = useState<{
    path: string;
    isBinary: boolean;
    content: string | null;
    loading: boolean;
    error: string | null;
  }>({
    path: '',
    isBinary: false,
    content: null,
    loading: false,
    error: null,
  });

  const cloudUnzipCommand =
    'unzip -o kinto-android-starter.zip && cp -r kinto-android-starter/. . && rm -rf kinto-android-starter kinto-android-starter.zip && git add -A && git commit -m "Kinto Launcher" && git push';

  const skin = getArcSkinConfig(config.arcSkin);
  const styleMeta = getVaneStyleMeta(config.edgeControlStyle);
  const themeMeta = getVaneThemeMeta(config.theme);

  const activeFile =
    projectFiles.find((f) => f.id === selectedId) ?? projectFiles[0];

  // Load full workspace file catalog on mount so counts & downloads are immediately ready
  useEffect(() => {
    let cancelled = false;
    setWorkspaceLoading(true);
    fetch('/api/export/files')
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as { files: WorkspaceFileItem[]; totalSizeBytes: number };
      })
      .then((data) => {
        if (cancelled) return;
        setWorkspaceFiles(data.files ?? []);
        setWorkspaceTotalBytes(data.totalSizeBytes ?? 0);
        setWorkspaceError(null);
        if (data.files?.length && !data.files.some((f) => f.path === selectedWorkspacePath)) {
          setSelectedWorkspacePath(data.files[0].path);
        }
      })
      .catch(() => {
        if (!cancelled) setWorkspaceError('Could not load workspace file list.');
      })
      .finally(() => {
        if (!cancelled) setWorkspaceLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Load preview for active workspace file when in workspace tab
  useEffect(() => {
    if (sourceScope !== 'workspace' || !selectedWorkspacePath) return;
    let cancelled = false;
    setWorkspacePreview({
      path: selectedWorkspacePath,
      isBinary: false,
      content: null,
      loading: true,
      error: null,
    });

    fetch(`/api/export/file?path=${encodeURIComponent(selectedWorkspacePath)}&preview=1`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as { isBinary: boolean; content: string | null };
      })
      .then((data) => {
        if (cancelled) return;
        setWorkspacePreview({
          path: selectedWorkspacePath,
          isBinary: Boolean(data.isBinary),
          content: data.content,
          loading: false,
          error: null,
        });
      })
      .catch(() => {
        if (!cancelled) {
          setWorkspacePreview({
            path: selectedWorkspacePath,
            isBinary: false,
            content: null,
            loading: false,
            error: 'Preview unavailable — use Download File to save it directly.',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [sourceScope, selectedWorkspacePath]);

  const filteredWorkspaceFiles = useMemo(() => {
    const q = workspaceQuery.trim().toLowerCase();
    return workspaceFiles.filter((file) => {
      if (workspaceCategory !== 'all' && file.category !== workspaceCategory) return false;
      if (!q) return true;
      return file.path.toLowerCase().includes(q) || file.filename.toLowerCase().includes(q);
    });
  }, [workspaceFiles, workspaceCategory, workspaceQuery]);

  const activeWorkspaceFile =
    workspaceFiles.find((f) => f.path === selectedWorkspacePath) ?? filteredWorkspaceFiles[0] ?? null;

  const handleCopy = async (id: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
    } catch {
      // Clipboard fallback
    }
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 2000);
  };

  const handleCopyCloudCmd = async () => {
    try {
      await navigator.clipboard.writeText(cloudUnzipCommand);
    } catch {
      // Fallback visual confirmation
    }
    setCopiedCmd(true);
    window.setTimeout(() => setCopiedCmd(false), 2000);
  };

  const handleDownloadZip = () => {
    setDownloadError(null);
    const { filename, bytes } = buildAndroidStudioStarterZip(config);
    if (!isPkzipBuffer(bytes)) {
      setDownloadError('Archive integrity check failed. Please try again.');
      return;
    }
    saveBlobToDevice(bytes, filename, 'application/zip');

    const kb = Math.max(1, Math.round(bytes.byteLength / 1024));
    setDownloadStatus(`Downloaded ${filename} (${kb} KB)`);
    window.setTimeout(() => setDownloadStatus(null), 4000);
  };

  const handleDownloadSingleAndroidFile = (file: { id: string; filename: string; content: string }) => {
    setDownloadError(null);
    const bytes = new TextEncoder().encode(file.content);
    saveBlobToDevice(bytes, file.filename, 'application/octet-stream');
    setDownloadedSingleId(file.id);
    window.setTimeout(() => setDownloadedSingleId(null), 2200);
  };

  const handleDownloadWorkspaceZip = async () => {
    if (workspaceZipBusy) return;
    setDownloadError(null);
    setWorkspaceZipBusy(true);
    setWorkspaceZipStatus('Packing verified .zip...');
    try {
      const { bytes, mimeType } = await fetchVerifiedDownload('/api/export/workspace.zip', {
        expectZip: true,
      });
      saveBlobToDevice(bytes, 'kinto-studio-workspace.zip', mimeType);
      setWorkspaceZipStatus(`Downloaded (${formatBytes(bytes.byteLength)})`);
      window.setTimeout(() => setWorkspaceZipStatus(null), 4000);
    } catch (err) {
      setWorkspaceZipStatus(null);
      setDownloadError(err instanceof Error ? err.message : 'Unable to download workspace .zip.');
    } finally {
      setWorkspaceZipBusy(false);
    }
  };

  const handleDownloadSingleWorkspaceFile = async (file: WorkspaceFileItem) => {
    setDownloadError(null);
    try {
      const allowHtml = /\.html?$/i.test(file.filename);
      const { bytes, mimeType } = await fetchVerifiedDownload(
        `/api/export/file?path=${encodeURIComponent(file.path)}`,
        { expectZip: false, allowHtml }
      );
      saveBlobToDevice(bytes, file.filename, mimeType);
      setDownloadedSingleId(file.path);
      window.setTimeout(() => setDownloadedSingleId(null), 2200);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : `Unable to download ${file.filename}.`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827]">
          Project Exports &amp; All Downloadable Files
        </h1>
        <p className="text-sm text-[#4B5563]">
          Download either complete project as a <span className="font-mono text-xs text-[#111827]">.zip</span>{' '}
          archive or save any individual file directly—both the 27-file native Android Kotlin/Compose
          launcher and all {workspaceFiles.length || 'available'} Kinto Studio web &amp; server source files.
        </p>
      </div>

      {/* Dual Archive Download Cards */}
      <div className="rounded-2xl border border-[#DCE1EA] bg-white p-5 shadow-xs space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {/* Android Project Bundle */}
          <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFBFC] p-4 flex flex-col justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
                <FolderArchive size={14} className="text-[#EA580C]" aria-hidden="true" />
                <span>{ANDROID_STARTER_ZIP_FILENAME}</span>
                <span className="text-[#9CA3AF]">·</span>
                <span>{projectFiles.length} files</span>
              </div>
              <div className="text-sm font-semibold text-[#111827]">
                Native Android Launcher (Kotlin + Compose)
              </div>
              <div className="text-xs text-[#4B5563]">
                Synced to {skin.name} · {styleMeta.label} · {themeMeta.label} + GitHub Cloud APK Builder
              </div>
            </div>
            <button
              type="button"
              data-testid="download-android-zip-btn"
              onClick={handleDownloadZip}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#111827] hover:bg-[#1F2937] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              {downloadStatus ? (
                <>
                  <Check size={15} className="text-emerald-400" aria-hidden="true" />
                  <span>{downloadStatus}</span>
                </>
              ) : (
                <>
                  <Download size={15} aria-hidden="true" />
                  <span>Download Android Project .zip</span>
                </>
              )}
            </button>
          </div>

          {/* Full Web Studio Workspace Bundle */}
          <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFBFC] p-4 flex flex-col justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
                <FolderOpen size={14} className="text-[#2563EB]" aria-hidden="true" />
                <span>kinto-studio-workspace.zip</span>
                <span className="text-[#9CA3AF]">·</span>
                <span>{workspaceFiles.length} files</span>
              </div>
              <div className="text-sm font-semibold text-[#111827]">
                All Kinto Studio Files (Web, Server &amp; Assets)
              </div>
              <div className="text-xs text-[#4B5563]">
                Every TypeScript/React component, utility, server route, config &amp; asset ({formatBytes(workspaceTotalBytes)})
              </div>
            </div>
            <button
              type="button"
              data-testid="download-workspace-zip-btn"
              disabled={workspaceZipBusy}
              onClick={handleDownloadWorkspaceZip}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              {workspaceZipStatus ? (
                <>
                  <Check size={15} className="text-emerald-300" aria-hidden="true" />
                  <span>{workspaceZipStatus}</span>
                </>
              ) : (
                <>
                  <Download size={15} aria-hidden="true" />
                  <span>Download All Workspace Files .zip</span>
                </>
              )}
            </button>
          </div>
        </div>

        {downloadError && (
          <div
            data-testid="download-error-banner"
            className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            {downloadError}
          </div>
        )}

        {/* Build Method Switcher: Phone-Only Cloud Build vs Android Studio */}
        <div className="pt-2 border-t border-[#EEF0F4] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#111827]">How to Build Your Android APK</span>
            <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#EEF0F4]">
              <button
                type="button"
                data-testid="build-guide-phone-btn"
                onClick={() => setBuildGuide('phone')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  buildGuide === 'phone'
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                Phone Only (No Computer)
              </button>
              <button
                type="button"
                data-testid="build-guide-desktop-btn"
                onClick={() => setBuildGuide('desktop')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  buildGuide === 'desktop'
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                Android Studio (PC / Mac)
              </button>
            </div>
          </div>

          {buildGuide === 'phone' ? (
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="rounded-xl bg-[#F8F9FB] px-3 py-2.5">
                  <div className="text-[11px] font-semibold text-[#111827]">
                    1. New GitHub Repo
                  </div>
                  <p className="text-[11px] text-[#4B5563] mt-0.5 leading-snug">
                    On your phone, open <span className="font-mono text-[#111827]">github.com/new</span>, check{' '}
                    <span className="font-medium text-[#111827]">Add a README</span>, and create a free repo.
                  </p>
                </div>
                <div className="rounded-xl bg-[#F8F9FB] px-3 py-2.5">
                  <div className="text-[11px] font-semibold text-[#111827]">
                    2. Upload in Codespaces
                  </div>
                  <p className="text-[11px] text-[#4B5563] mt-0.5 leading-snug">
                    Tap <span className="font-medium text-[#111827]">Code → Codespaces</span>, upload the{' '}
                    <span className="font-mono">.zip</span>, and paste the 1-line command below.
                  </p>
                </div>
                <div className="rounded-xl bg-[#F8F9FB] px-3 py-2.5">
                  <div className="flex items-center gap-1 text-[11px] font-semibold text-[#111827]">
                    <Smartphone size={12} className="text-[#EA580C]" aria-hidden="true" />
                    <span>3. Download APK</span>
                  </div>
                  <p className="text-[11px] text-[#4B5563] mt-0.5 leading-snug">
                    Open <span className="font-medium text-[#111827]">Actions → Build Kinto APK</span> (~2 min), download the artifact, and tap <span className="font-mono">app-debug.apk</span>.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-xl bg-[#0F131B] px-3 py-2 text-slate-200">
                <code className="font-mono text-[11px] truncate">{cloudUnzipCommand}</code>
                <button
                  type="button"
                  data-testid="copy-cloud-cmd-btn"
                  onClick={handleCopyCloudCmd}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-[11px] font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedCmd ? (
                    <>
                      <Check size={12} className="text-emerald-400" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy size={12} aria-hidden="true" />
                      <span>Copy Command</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-[#F8F9FB] px-3 py-2.5">
                <div className="text-[11px] font-semibold text-[#111827]">1. Unzip &amp; Open</div>
                <p className="text-[11px] text-[#4B5563] mt-0.5 leading-snug">
                  Extract the archive and open <span className="font-mono">kinto-android-starter</span> in Android Studio.
                </p>
              </div>
              <div className="rounded-xl bg-[#F8F9FB] px-3 py-2.5">
                <div className="text-[11px] font-semibold text-[#111827]">2. Build APK</div>
                <p className="text-[11px] text-[#4B5563] mt-0.5 leading-snug">
                  After Gradle sync finishes, click <span className="font-medium text-[#111827]">Build → Build APK(s)</span>.
                </p>
              </div>
              <div className="rounded-xl bg-[#F8F9FB] px-3 py-2.5">
                <div className="flex items-center gap-1 text-[11px] font-semibold text-[#111827]">
                  <Smartphone size={12} className="text-[#EA580C]" aria-hidden="true" />
                  <span>3. Install on Phone</span>
                </div>
                <p className="text-[11px] text-[#4B5563] mt-0.5 leading-snug">
                  Install <span className="font-mono">app-debug.apk</span> and pick Kinto as your Home app.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Scope Switcher: Android Project Files vs All Workspace Files */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#E9ECF1]">
          <button
            type="button"
            data-testid="scope-android-btn"
            onClick={() => setSourceScope('android')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              sourceScope === 'android'
                ? 'bg-white text-[#111827] shadow-xs'
                : 'text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            Android Kotlin Project ({projectFiles.length})
          </button>
          <button
            type="button"
            data-testid="scope-workspace-btn"
            onClick={() => setSourceScope('workspace')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              sourceScope === 'workspace'
                ? 'bg-white text-[#111827] shadow-xs'
                : 'text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            All Web Studio Files ({workspaceFiles.length})
          </button>
        </div>
        <span className="text-[11px] text-[#6B7280] font-mono">
          {sourceScope === 'android' ? 'com.kintolauncher' : 'kinto-studio-workspace'}
        </span>
      </div>

      {sourceScope === 'android' ? (
        <>
          {/* Android File Browser Tabs */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#374151]">
              <FileCode2 size={14} aria-hidden="true" />
              <span>Browse &amp; Download Individual Android Files ({projectFiles.length})</span>
            </div>

            <div className="space-y-2">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6B7280] mb-1">
                  Kotlin &amp; Compose App ({projectFiles.filter((f) => f.path.endsWith('.kt')).length})
                </div>
                <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#E9ECF1]">
                  {projectFiles
                    .filter((f) => f.path.endsWith('.kt'))
                    .map((file) => {
                      const active = file.id === activeFile.id;
                      return (
                        <button
                          key={file.id}
                          type="button"
                          data-testid={`kotlin-file-tab-${file.id}`}
                          onClick={() => setSelectedId(file.id)}
                          className={`px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'bg-white text-[#111827] shadow-xs'
                              : 'text-[#4B5563] hover:text-[#111827]'
                          }`}
                        >
                          {file.filename}
                        </button>
                      );
                    })}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6B7280] mb-1">
                  Gradle, Manifest, Cloud Builder &amp; Resources ({projectFiles.filter((f) => !f.path.endsWith('.kt')).length})
                </div>
                <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#E9ECF1]">
                  {projectFiles
                    .filter((f) => !f.path.endsWith('.kt'))
                    .map((file) => {
                      const active = file.id === activeFile.id;
                      return (
                        <button
                          key={file.id}
                          type="button"
                          data-testid={`kotlin-file-tab-${file.id}`}
                          onClick={() => setSelectedId(file.id)}
                          className={`px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'bg-white text-[#111827] shadow-xs'
                              : 'text-[#4B5563] hover:text-[#111827]'
                          }`}
                        >
                          {file.filename}
                        </button>
                      );
                    })}
                </div>
              </div>
            </div>
          </div>

          {/* Active Android File Header & Code */}
          <div className="rounded-xl border border-[#E4E7EC] bg-[#0F131B] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-white/10">
              <div className="min-w-0">
                <div
                  data-testid="kotlin-active-filepath"
                  className="font-mono text-xs text-slate-200 truncate"
                >
                  {activeFile.path}
                </div>
                <div className="text-xs text-slate-400 mt-0.5 truncate">{activeFile.summary}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  data-testid="download-active-android-file-btn"
                  onClick={() => handleDownloadSingleAndroidFile(activeFile)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#EA580C] hover:bg-[#DC4E06] text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {downloadedSingleId === activeFile.id ? (
                    <>
                      <Check size={13} aria-hidden="true" />
                      <span>Downloaded</span>
                    </>
                  ) : (
                    <>
                      <Download size={13} aria-hidden="true" />
                      <span>Download File</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy(activeFile.id, activeFile.content)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white/10 hover:bg-white/18 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedId === activeFile.id ? (
                    <>
                      <Check size={13} aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy size={13} aria-hidden="true" />
                      <span>Copy File</span>
                    </>
                  )}
                </button>
              </div>
            </div>
            <pre
              data-testid="kotlin-active-code"
              className="p-4 text-xs leading-relaxed text-slate-200 font-mono overflow-x-auto max-h-[430px] overflow-y-auto sensu-scroll"
            >
              <code>{activeFile.content}</code>
            </pre>
          </div>
        </>
      ) : (
        /* All Workspace Files Explorer */
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <div className="relative flex-1">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6B7280]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={workspaceQuery}
                onChange={(e) => setWorkspaceQuery(e.target.value)}
                placeholder="Filter all workspace files (e.g. App.tsx, server.ts, orb)..."
                data-testid="workspace-file-search"
                className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-[#DCE1EA] bg-white text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#111827]"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#E9ECF1]">
              {(
                [
                  ['all', 'All'],
                  ['components', 'Components'],
                  ['utils', 'Utils'],
                  ['data-types', 'Data'],
                  ['assets', 'Assets'],
                  ['config-server', 'Server/Config'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setWorkspaceCategory(key)}
                  className={`px-2 py-1 text-[11px] font-medium rounded-lg transition-colors cursor-pointer ${
                    workspaceCategory === key
                      ? 'bg-white text-[#111827] shadow-xs'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {workspaceError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {workspaceError}
            </div>
          )}

          {/* Scrollable File List with per-file Download button */}
          <div className="rounded-xl border border-[#DCE1EA] bg-white overflow-hidden">
            <div className="max-h-[240px] overflow-y-auto divide-y divide-[#F1F3F6] sensu-scroll">
              {workspaceLoading ? (
                <div className="px-4 py-6 text-xs text-[#6B7280] text-center">
                  Loading workspace files...
                </div>
              ) : filteredWorkspaceFiles.length === 0 ? (
                <div className="px-4 py-6 text-xs text-[#6B7280] text-center">
                  No matching files found.
                </div>
              ) : (
                filteredWorkspaceFiles.map((file) => {
                  const selected = activeWorkspaceFile?.path === file.path;
                  return (
                    <div
                      key={file.path}
                      className={`flex items-center justify-between gap-3 px-3.5 py-2 text-xs transition-colors ${
                        selected ? 'bg-[#EFF6FF]' : 'hover:bg-[#F8F9FB]'
                      }`}
                    >
                      <button
                        type="button"
                        data-testid={`workspace-file-row-${file.path}`}
                        onClick={() => setSelectedWorkspacePath(file.path)}
                        className="flex-1 min-w-0 text-left flex items-center gap-2 cursor-pointer"
                      >
                        <FileCode2
                          size={13}
                          className={selected ? 'text-[#2563EB] shrink-0' : 'text-[#6B7280] shrink-0'}
                          aria-hidden="true"
                        />
                        <span className="font-mono text-[#111827] truncate">{file.path}</span>
                      </button>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="text-[11px] text-[#6B7280] tabular-nums">
                          {formatBytes(file.sizeBytes)}
                        </span>
                        <button
                          type="button"
                          data-testid={`download-workspace-file-${file.path}`}
                          onClick={() => handleDownloadSingleWorkspaceFile(file)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#DCE1EA] bg-white hover:bg-[#111827] hover:text-white hover:border-[#111827] text-[11px] font-medium text-[#111827] transition-colors cursor-pointer"
                        >
                          {downloadedSingleId === file.path ? (
                            <>
                              <Check size={11} className="text-emerald-500" aria-hidden="true" />
                              <span>Saved</span>
                            </>
                          ) : (
                            <>
                              <Download size={11} aria-hidden="true" />
                              <span>Download</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Active Workspace File Preview */}
          {activeWorkspaceFile && (
            <div className="rounded-xl border border-[#E4E7EC] bg-[#0F131B] overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-white/10">
                <div className="min-w-0">
                  <div
                    data-testid="workspace-active-filepath"
                    className="font-mono text-xs text-slate-200 truncate"
                  >
                    {activeWorkspaceFile.path}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {formatBytes(activeWorkspaceFile.sizeBytes)} ·{' '}
                    {activeWorkspaceFile.isText ? 'Source / Text File' : 'Binary Asset'}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    data-testid="download-active-workspace-file-btn"
                    onClick={() => handleDownloadSingleWorkspaceFile(activeWorkspaceFile)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download size={13} aria-hidden="true" />
                    <span>Download File</span>
                  </button>
                  {activeWorkspaceFile.isText && workspacePreview.content !== null && (
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(activeWorkspaceFile.path, workspacePreview.content ?? '')
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white/10 hover:bg-white/18 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {copiedId === activeWorkspaceFile.path ? (
                        <>
                          <Check size={13} aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy size={13} aria-hidden="true" />
                          <span>Copy File</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
              <pre
                data-testid="workspace-active-code"
                className="p-4 text-xs leading-relaxed text-slate-200 font-mono overflow-x-auto max-h-[380px] overflow-y-auto sensu-scroll"
              >
                <code>
                  {workspacePreview.loading
                    ? 'Loading preview...'
                    : workspacePreview.error
                      ? workspacePreview.error
                      : workspacePreview.isBinary
                        ? `Binary asset (${formatBytes(activeWorkspaceFile.sizeBytes)}). Tap "Download File" above to save ${activeWorkspaceFile.filename}.`
                        : workspacePreview.content ?? ''}
                </code>
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
