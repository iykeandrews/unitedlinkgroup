export function isNewerVersion(latest: string, installed: string): boolean {
  if (!/^\d+\.\d+\.\d+$/.test(latest) || !/^\d+\.\d+\.\d+$/.test(installed))
    return false;
  const next = latest.split(".").map(Number),
    current = installed.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if (next[i] !== current[i]) return next[i] > current[i];
  }
  return false;
}

export function validStoreRelease(release: any, platform: string): boolean {
  if (!release || !/^\d+\.\d+\.\d+$/.test(release.version || "")) return false;
  try {
    const url = new URL(release.url);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      url.hostname ===
        (platform === "ios" ? "apps.apple.com" : "play.google.com")
    );
  } catch {
    return false;
  }
}
