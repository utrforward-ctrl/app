import { getApiBase } from "./api";

// Совпадает с сайтом (LinkifiedText.extractAudioUrls): ловим и внешние
// http(s)-ссылки, и /api/audio/..., затем оставляем только аудио-расширения.
const URL_RE = /(?:https?:\/\/[^\s]+|\/api\/audio\/[A-Za-z0-9._-]+\.(?:mp3|ogg|wav|m4a|aac|webm|opus))/g;
const AUDIO_EXT_RE = /\.(?:mp3|ogg|wav|m4a|aac|webm|opus)(?:\?[^\s]*)?$/i;

export function extractServerAudioUrls(text: string): string[] {
  return (text.match(URL_RE) ?? []).filter((u) => AUDIO_EXT_RE.test(u));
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
