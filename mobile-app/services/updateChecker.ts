import Constants from 'expo-constants';
import { VersionInfo } from '../types/lottery';
import { DATA_BASE_URL } from './api';

export interface UpdateCheckResult {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseNotes: string;
  downloadUrl: string;
}

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);

  for (let i = 0; i < len; i += 1) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export async function checkForAppUpdate(): Promise<UpdateCheckResult | null> {
  const currentVersion = Constants.expoConfig?.version ?? '1.0.0';

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`${DATA_BASE_URL}/version.json`, {
      signal: controller.signal,
      headers: { 'Cache-Control': 'no-cache' },
    });
    clearTimeout(timer);

    if (!res.ok) return null;
    const info = (await res.json()) as VersionInfo;
    if (!info.latestVersion) return null;

    return {
      hasUpdate: compareSemver(info.latestVersion, currentVersion) > 0,
      currentVersion,
      latestVersion: info.latestVersion,
      releaseNotes: info.releaseNotes ?? '',
      downloadUrl:
        info.downloadUrl ??
        'https://github.com/rahulpravi14/kerala-lottery-result/releases/latest',
    };
  } catch {
    return null;
  }
}
