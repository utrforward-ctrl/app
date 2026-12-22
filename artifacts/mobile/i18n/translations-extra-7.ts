import type { AppLanguage } from "./languages";
import type { Translations } from "./translations";

// Extra-7: точечные дополнения поверх базовых словарей (подмешиваются в translations.ts).
// Ключ audioLoadError — notice в audio-session при недоступности аудио.
export const extra7: Record<AppLanguage, Partial<Translations>> = {
  es: { audioLoadError: "No se pudo cargar el audio. Verifica tu conexión e inténtalo de nuevo." },
  en: { audioLoadError: "Failed to load audio. Check your connection and try again." },
  pt: { audioLoadError: "Falha ao carregar o áudio. Verifique a conexão e tente novamente." },
  de: { audioLoadError: "Audio konnte nicht geladen werden. Überprüfe deine Verbindung und versuche es erneut." },
  fr: { audioLoadError: "Échec du chargement de l'audio. Vérifiez votre connexion et réessayez." },
  ja: { audioLoadError: "オーディオを読み込めませんでした。接続を確認して再試行してください。" },
  tr: { audioLoadError: "Ses dosyası yüklenemedi. İnternet bağlantınızı kontrol edip tekrar deneyin." },
  ko: { audioLoadError: "오디오를 로드하지 못했습니다. 연결 상태를 확인하고 다시 시도하세요." },
  hi: { audioLoadError: "ऑडियो लोड नहीं हुआ। इंटरनेट चेक करें और पुनः प्रयास करें।" },
  it: { audioLoadError: "Impossibile caricare l'audio. Controlla la connessione e riprova." },
  pl: { audioLoadError: "Nie udało się załadować pliku audio. Sprawdź połączenie i spróbuj ponownie." },
  uk: { audioLoadError: "Не вдалося завантажити аудіо. Перевірте підключення до мережі та спробуйте ще раз." },
  nl: { audioLoadError: "Audio kon niet worden geladen. Controleer je verbinding en probeer het opnieuw." },
  ro: { audioLoadError: "Nu s-a putut încărca fișierul audio. Verifică conexiunea și încearcă din nou." },
  ru: { audioLoadError: "Не удалось загрузить аудиофайл. Проверьте интернет и попробуйте ещё раз." },
  ar: { audioLoadError: "فشل تحميل الملف الصوتي. تحقق من الاتصال وحاول مرة أخرى." },
  sh: { audioLoadError: "Nije uspjelo učitavanje audio datoteke. Provjerite vezu i pokušajte ponovno." },
  el: { audioLoadError: "Αδυναμία φόρτωσης του ήχου. Ελέγξτε τη σύνδεση και δοκιμάστε ξανά." },
  cs: { audioLoadError: "Nepodařilo se načíst zvuk. Zkontrolujte připojení a zkuste to znovu." },
  sv: { audioLoadError: "Kunde inte ladda ljudfilen. Kontrollera din anslutning och försök igen." },
  hu: { audioLoadError: "Nem sikerült betölteni az audiót. Ellenőrizd a kapcsolatot, és próbáld újra." },
};
