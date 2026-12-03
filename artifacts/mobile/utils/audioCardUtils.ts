import { getApiBase } from "./api";

const SERVER_AUDIO_RE = /\/api\/audio\/[a-f0-9]+\.(?:mp3|ogg|wav|m4a|aac|webm|opus)/g;

export function extractServerAudioUrls(text: string): string[] {
  return text.match(SERVER_AUDIO_RE) ?? [];
}

export function isAudioCard(card: { front: string; back: string }): boolean {
  return (
    extractServerAudioUrls(card.front).length > 0 &&
    extractServerAudioUrls(card.back).length > 0
  );
}

export function resolveAudioUrl(url: string): string {
  if (url.startsWith("http")) return url;
  if (url.startsWith("/api/")) return getApiBase() + url.slice("/api".length);
  return url;
}
