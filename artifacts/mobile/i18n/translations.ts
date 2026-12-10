import type { AppLanguage } from "./languages";

export type Translations = {
  // presets
  presets: Array<{ label: string; sub: string; days?: number; months?: number; years?: number }>;
  // tag input
  tagLabel: string;
  tagPlaceholder: string;
  tagNewTitle: string;
  tagAddAction: string;
  // scenario input
  scenarioLabel: string;
  scenarioPlaceholder: string;
  // clock
  clockHour: string;
  clockMin: string;
  // calendar
  months: string[];
  weekdaysShort: string[];
  // date format
  formatCreated: (ms: number) => string;
  // editable text
  tapToEnter: string;
  finishEditing: string;
  // plans & limits
  planTrialLeft: (n: number) => string;
  planCardsCount: (n: number, m: number) => string;
  planCardLimit: (n: number) => string;
  planExpiredTitle: string;
  planExpiredText: string;
  audioLimit: string;
  // index
  appTitle: string;
  appSubtitle: string;
  sectionToday: string;
  deckToday: string;
  deckTodaySubActive: string;
  deckTodaySubEmpty: string;
  deckOverdue: string;
  deckOverdueSubActive: string;
  deckOverdueSubEmpty: string;
  deckSearch: string;
  deckSearchSubHint: string;
  deckSearchSubEmpty: (q: string) => string;
  emptyTitle: string;
  emptyText: string;
  loadingCards: string;
  loadingCardsHint: string;
  sectionAudio: string;
  deckAudioToday: string;
  deckAudioTodaySubActive: string;
  deckAudioTodaySubEmpty: string;
  deckAudioAll: string;
  deckAudioAllSubActive: string;
  deckAudioAllSubEmpty: string;
  // session
  sessionDefault: string;
  cardNotFound: string;
  goHome: string;
  nextAnswer: string;
  forgot: string;
  remembered: string;
  manual: string;
  viewed: string;
  sessionResults: string;
  saveFinish: string;
  saveContinue: string;
  skip: string;
  viewedFinish: string;
  viewedNext: string;
  done: string;
  deckCompleted: (label: string) => string;
  deleteCardConfirm: string;
  deleteCardTitle: string;
  deleteCardMessage: string;
  cancel: string;
  deleteAction: string;
  // audio session
  audioPlayback: string;
  filesProgress: (n: number, total: number) => string;
  question: string;
  answer: string;
  loadingEllipsis: string;
  pause: string;
  cardProgress: (n: number, total: number) => string;
  audioCardsDone: (n: number) => string;
  audioSession: string;
  // settings
  settings: string;
  sectionAppearance: string;
  theme: string;
  themeSystem: string;
  themeLight: string;
  themeDark: string;
  sectionLanguage: string;
  language: string;
  langRu: string;
  langEn: string;
  langEs: string;
  sectionCards: string;
  allCards: string;
  allCardsSub: string;
  noCards: string;
  sectionAccount: string;
  signOut: string;
  // stats bar
  statTotal: string;
  statToday: string;
  statOverdue: string;
  // stats modal
  statistics: string;
  streakLabel: (n: number) => string;
  todayStat: string;
  rememberedStat: string;
  forgotStat: string;
  uniqueWords: string;
  onAnswerSide: string;
  allTime: string;
  totalReviews: string;
  cardLevels: string;
  levelLabels: string[];
  // search bar
  searchPlaceholder: string;
  // flip card
  showAnswer: string;
  answerLabel: string;
  nextReview: string;
  quickSet: string;
  placeholderFrontNew: string;
  placeholderFrontEdit: string;
  placeholderBackNew: string;
  placeholderBackEdit: string;
  // srs utils
  scheduleLabel: (rememberCount: number) => string;
};

const ru: Translations = {
  presets: [
    { label: "Завтра", sub: "+1 день", days: 1 },
    { label: "4 дня", sub: "через 4д", days: 4 },
    { label: "25 дней", sub: "через 25д", days: 25 },
    { label: "2 мес.", sub: "через 2 мес", months: 2 },
    { label: "4 мес.", sub: "через 4 мес", months: 4 },
    { label: "Год", sub: "через год", years: 1 },
  ],
  tagLabel: "тег",
  tagPlaceholder: "новый тег",
  tagNewTitle: "Новый тег",
  tagAddAction: "Добавить",
  scenarioLabel: "сценарий",
  scenarioPlaceholder: "новый сценарий",
  clockHour: "ЧАС",
  clockMin: "МИН",
  months: ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"],
  weekdaysShort: ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"],
  formatCreated: (ms) => {
    const d = new Date(ms);
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = String(d.getFullYear() % 100).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${day}.${month}.${year} / ${hh}ч${mm}мин`;
  },
  tapToEnter: "Тапните, чтобы ввести текст",
  appTitle: "Карточки",
  appSubtitle: "Интервальное повторение",
  sectionToday: "Сегодняшняя сессия",
  deckToday: "На сегодня",
  deckTodaySubActive: "К повторению сейчас",
  deckTodaySubEmpty: "Нет карточек на сегодня",
  deckOverdue: "Просроченные",
  deckOverdueSubActive: "Пропущенные за прошлые дни",
  deckOverdueSubEmpty: "Нет просроченных",
  deckSearch: "По поиску",
  deckSearchSubHint: "Введите запрос в поле поиска",
  deckSearchSubEmpty: (q) => `«${q}» — ничего не найдено`,
  emptyTitle: "Пока нет карточек",
  emptyText: "Нажмите на кнопку «+» внизу, чтобы создать первую",
  loadingCards: "Загружаю карточки...",
  loadingCardsHint: "Карточки хранятся на сервере. При медленном интернете первая загрузка может занять около минуты, они появятся сами.",
  sectionAudio: "Озвучка карт",
  deckAudioToday: "Аудио сегодня",
  deckAudioTodaySubActive: "Аудио карточки на сегодня",
  deckAudioTodaySubEmpty: "Нет аудио карточек на сегодня",
  deckAudioAll: "Все аудио",
  deckAudioAllSubActive: "Все карточки с аудио на обеих сторонах",
  deckAudioAllSubEmpty: "Нет аудио карточек",

  sessionDefault: "Сессия",
  cardNotFound: "Карточка не найдена",
  goHome: "На главную",
  nextAnswer: "Далее: ответ",
  forgot: "Не помню",
  remembered: "Помню",
  manual: "Ручная",
  viewed: "Просмотрено",
  sessionResults: "РЕЗУЛЬТАТЫ СЕССИИ",
  saveFinish: "Сохранить и завершить",
  saveContinue: "Сохранить и продолжить",
  skip: "Пропустить",
  viewedFinish: "Просмотрел, завершить",
  viewedNext: "Просмотрел, далее →",
  done: "Готово!",
  finishEditing: "Готово",
  deckCompleted: (label) => `Колода по запросу ${label}`,
  deleteCardConfirm: "Удалить эту карточку?",
  deleteCardTitle: "Удалить карточку?",
  deleteCardMessage: "Это действие нельзя отменить",
  cancel: "Отмена",
  deleteAction: "Удалить",

  audioPlayback: "Озвучка карт",
  filesProgress: (n, total) => `${n} / ${total} файлов`,
  question: "Вопрос",
  answer: "Ответ",
  loadingEllipsis: "Загрузка…",
  pause: "Пауза",
  cardProgress: (n, total) => `Карточка ${n} из ${total}`,
  audioCardsDone: (n) => `Озвучено карточек: ${n}`,
  audioSession: "Аудио сессия",

  settings: "Настройки",
  sectionAppearance: "ВНЕШНИЙ ВИД",
  theme: "Тема",
  themeSystem: "Системная",
  themeLight: "Светлая",
  themeDark: "Тёмная",
  sectionLanguage: "ЯЗЫК",
  language: "Язык",
  langRu: "Русский",
  langEn: "English",
  langEs: "Español",
  sectionCards: "КАРТОЧКИ",
  allCards: "Все карточки",
  allCardsSub: "Просмотр и редактирование",
  noCards: "Нет карточек",
  sectionAccount: "АККАУНТ",
  signOut: "Выйти из аккаунта",

  statTotal: "Всего",
  statToday: "На сегодня",
  statOverdue: "Просрочено",

  statistics: "Статистика",
  streakLabel: (n) =>
    n === 1 ? "день подряд" : n >= 2 && n <= 4 ? "дня подряд" : "дней подряд",
  todayStat: "Сегодня",
  rememberedStat: "Помню",
  forgotStat: "Не помню",
  uniqueWords: "Уникальных слов",
  onAnswerSide: "на стороне «ответ»",
  allTime: "За всё время",
  totalReviews: "Всего решений",
  cardLevels: "Уровни карточек",
  levelLabels: ["Новые", "+4 дн.", "+25 дн.", "+120 дн.", "+365 дн."],

  searchPlaceholder: "Поиск: текст, тег или дата",

  showAnswer: "Показать ответ",
  answerLabel: "Ответ",
  nextReview: "Следующий показ",
  quickSet: "Быстрая установка",
  placeholderFrontNew: "Введите вопрос…",
  placeholderFrontEdit: "Тапните, чтобы ввести вопрос",
  placeholderBackNew: "Введите ответ…",
  placeholderBackEdit: "Тапните, чтобы ввести ответ",

  scheduleLabel: (rememberCount) => {
    const DAYS = [1, 4, 25, 120, 365];
    const days = DAYS[Math.min(rememberCount, DAYS.length - 1)];
    if (days < 30) return `+${days} дн.`;
    if (days < 365) return `+${Math.round(days / 30)} мес.`;
    return "+1 год";
  },

  planTrialLeft: (n) => `Пробный период: ${n} дн.`,
  planCardsCount: (n, m) => `Карточки: ${n} из ${m}`,
  planCardLimit: (n) => `Достигнут лимит бесплатного аккаунта (${n} карточек). Удалите лишние карточки, чтобы добавить новые.`,
  planExpiredTitle: "Пробный период закончился",
  planExpiredText: "Доступ к приложению закрыт. Ваши карточки сохранены ещё 2 месяца и будут доступны после оплаты.",
  audioLimit: "Лимит прослушиваний на сегодня исчерпан. Повторите завтра.",
};

const en: Translations = {
  presets: [
    { label: "Tomorrow", sub: "+1 day", days: 1 },
    { label: "4 days", sub: "in 4d", days: 4 },
    { label: "25 days", sub: "in 25d", days: 25 },
    { label: "2 mo.", sub: "in 2 mo", months: 2 },
    { label: "4 mo.", sub: "in 4 mo", months: 4 },
    { label: "Year", sub: "in a year", years: 1 },
  ],
  tagLabel: "tag",
  tagPlaceholder: "new tag",
  tagNewTitle: "New tag",
  tagAddAction: "Add",
  scenarioLabel: "scenario",
  scenarioPlaceholder: "new scenario",
  clockHour: "HR",
  clockMin: "MIN",
  months: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  weekdaysShort: ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"],
  formatCreated: (ms) => {
    const d = new Date(ms);
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = String(d.getFullYear() % 100).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${day}.${month}.${year} / ${hh}:${mm}`;
  },
  tapToEnter: "Tap to enter text",
  appTitle: "Cards",
  appSubtitle: "Spaced Repetition",
  sectionToday: "Today's Session",
  deckToday: "Today",
  deckTodaySubActive: "Due for review now",
  deckTodaySubEmpty: "No cards for today",
  deckOverdue: "Overdue",
  deckOverdueSubActive: "Missed from previous days",
  deckOverdueSubEmpty: "No overdue cards",
  deckSearch: "By Search",
  deckSearchSubHint: "Type in the search field",
  deckSearchSubEmpty: (q) => `"${q}" — nothing found`,
  emptyTitle: "No cards yet",
  emptyText: 'Tap the "+" button below to create your first card',
  loadingCards: "Loading cards...",
  loadingCardsHint: "Cards are stored on the server. On slow internet the first load can take about a minute, they will appear by themselves.",
  sectionAudio: "Audio Playback",
  deckAudioToday: "Audio Today",
  deckAudioTodaySubActive: "Audio cards for today",
  deckAudioTodaySubEmpty: "No audio cards for today",
  deckAudioAll: "All Audio",
  deckAudioAllSubActive: "All cards with audio on both sides",
  deckAudioAllSubEmpty: "No audio cards",

  sessionDefault: "Session",
  cardNotFound: "Card not found",
  goHome: "Home",
  nextAnswer: "Next: answer",
  forgot: "Forgot",
  remembered: "Remembered",
  manual: "Manual",
  viewed: "Viewed",
  sessionResults: "SESSION RESULTS",
  saveFinish: "Save & finish",
  saveContinue: "Save & continue",
  skip: "Skip",
  viewedFinish: "Viewed, finish",
  viewedNext: "Viewed, next →",
  done: "Done!",
  finishEditing: "Done",
  deckCompleted: (label) => `Completed: ${label}`,
  deleteCardConfirm: "Delete this card?",
  deleteCardTitle: "Delete card?",
  deleteCardMessage: "This action cannot be undone",
  cancel: "Cancel",
  deleteAction: "Delete",

  audioPlayback: "Audio Playback",
  filesProgress: (n, total) => `${n} / ${total} files`,
  question: "Question",
  answer: "Answer",
  loadingEllipsis: "Loading…",
  pause: "Pause",
  cardProgress: (n, total) => `Card ${n} of ${total}`,
  audioCardsDone: (n) => `Cards played: ${n}`,
  audioSession: "Audio Session",

  settings: "Settings",
  sectionAppearance: "APPEARANCE",
  theme: "Theme",
  themeSystem: "System",
  themeLight: "Light",
  themeDark: "Dark",
  sectionLanguage: "LANGUAGE",
  language: "Language",
  langRu: "Russian",
  langEn: "English",
  langEs: "Spanish",
  sectionCards: "CARDS",
  allCards: "All Cards",
  allCardsSub: "Browse & Edit",
  noCards: "No cards",
  sectionAccount: "ACCOUNT",
  signOut: "Sign out",

  statTotal: "Total",
  statToday: "Today",
  statOverdue: "Overdue",

  statistics: "Statistics",
  streakLabel: (n) => (n === 1 ? "day streak" : "day streak"),
  todayStat: "Today",
  rememberedStat: "Remembered",
  forgotStat: "Forgot",
  uniqueWords: "Unique words",
  onAnswerSide: "on the answer side",
  allTime: "All time",
  totalReviews: "Total reviews",
  cardLevels: "Card levels",
  levelLabels: ["New", "+4d", "+25d", "+120d", "+365d"],

  searchPlaceholder: "Search: text, tag or date",

  showAnswer: "Show answer",
  answerLabel: "Answer",
  nextReview: "Next review",
  quickSet: "Quick set",
  placeholderFrontNew: "Enter question…",
  placeholderFrontEdit: "Tap to enter question",
  placeholderBackNew: "Enter answer…",
  placeholderBackEdit: "Tap to enter answer",

  scheduleLabel: (rememberCount) => {
    const DAYS = [1, 4, 25, 120, 365];
    const days = DAYS[Math.min(rememberCount, DAYS.length - 1)];
    if (days < 30) return `+${days}d`;
    if (days < 365) return `+${Math.round(days / 30)}mo`;
    return "+1yr";
  },

  planTrialLeft: (n) => `Trial: ${n} days left`,
  planCardsCount: (n, m) => `Cards: ${n} of ${m}`,
  planCardLimit: (n) => `Free plan limit reached (${n} cards). Delete some cards to add new ones.`,
  planExpiredTitle: "Trial period has ended",
  planExpiredText: "Access is locked. Your cards are kept for 2 more months and will be available after payment.",
  audioLimit: "You have reached today's listening limit. Try again tomorrow.",
};

const es: Translations = {
  presets: [
    { label: "Mañana", sub: "+1 día", days: 1 },
    { label: "4 días", sub: "+4 d.", days: 4 },
    { label: "25 días", sub: "+25 d.", days: 25 },
    { label: "2 mes.", sub: "+2 mes.", months: 2 },
    { label: "4 mes.", sub: "+4 mes.", months: 4 },
    { label: "1 año", sub: "+1 año", years: 1 },
  ],
  tagLabel: "etiq.",
  tagPlaceholder: "nueva etiqueta",
  tagNewTitle: "Nueva etiqueta",
  tagAddAction: "Añadir",
  scenarioLabel: "escenario",
  scenarioPlaceholder: "nuevo escenario",
  clockHour: "HR",
  clockMin: "MIN",
  months: ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"],
  weekdaysShort: ["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"],
  formatCreated: (ms) => {
    const d = new Date(ms);
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = String(d.getFullYear() % 100).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${day}.${month}.${year} / ${hh}:${mm}`;
  },
  tapToEnter: "Toca para escribir",

  appTitle: "Tarjetas",
  appSubtitle: "Repetición espaciada",
  sectionToday: "Sesión de hoy",
  deckToday: "Hoy",
  deckTodaySubActive: "Para repasar ahora",
  deckTodaySubEmpty: "No hay tarjetas para hoy",
  deckOverdue: "Atrasadas",
  deckOverdueSubActive: "Perdidas de días anteriores",
  deckOverdueSubEmpty: "No hay atrasadas",
  deckSearch: "Búsqueda",
  deckSearchSubHint: "Escribe en el campo de búsqueda",
  deckSearchSubEmpty: (q) => `"${q}" — nada encontrado`,
  emptyTitle: "Aún no hay tarjetas",
  emptyText: "Pulsa el botón «+» abajo para crear la primera",
  loadingCards: "Cargando tarjetas...",
  loadingCardsHint: "Las tarjetas se guardan en el servidor. Con internet lento la primera carga puede tardar un minuto, aparecerán solas.",
  sectionAudio: "Audio",
  deckAudioToday: "Audio hoy",
  deckAudioTodaySubActive: "Tarjetas de audio para hoy",
  deckAudioTodaySubEmpty: "No hay tarjetas de audio para hoy",
  deckAudioAll: "Todo el audio",
  deckAudioAllSubActive: "Todas las tarjetas con audio en ambas caras",
  deckAudioAllSubEmpty: "No hay tarjetas de audio",

  sessionDefault: "Sesión",
  cardNotFound: "Tarjeta no encontrada",
  goHome: "Inicio",
  nextAnswer: "Siguiente: respuesta",
  forgot: "Olvidé",
  remembered: "Recuerdo",
  manual: "Manual",
  viewed: "Vista",
  sessionResults: "RESULTADOS DE SESIÓN",
  saveFinish: "Guardar y terminar",
  saveContinue: "Guardar y continuar",
  skip: "Omitir",
  viewedFinish: "Vista, terminar",
  viewedNext: "Vista, siguiente →",
  done: "¡Listo!",
  finishEditing: "Listo",
  deckCompleted: (label) => `Completado: ${label}`,
  deleteCardConfirm: "¿Eliminar esta tarjeta?",
  deleteCardTitle: "¿Eliminar tarjeta?",
  deleteCardMessage: "Esta acción no se puede deshacer",
  cancel: "Cancelar",
  deleteAction: "Eliminar",

  audioPlayback: "Audio",
  filesProgress: (n, total) => `${n} / ${total} archivos`,
  question: "Pregunta",
  answer: "Respuesta",
  loadingEllipsis: "Cargando…",
  pause: "Pausa",
  cardProgress: (n, total) => `Tarjeta ${n} de ${total}`,
  audioCardsDone: (n) => `Tarjetas reproducidas: ${n}`,
  audioSession: "Sesión de audio",

  settings: "Ajustes",
  sectionAppearance: "APARIENCIA",
  theme: "Tema",
  themeSystem: "Sistema",
  themeLight: "Claro",
  themeDark: "Oscuro",
  sectionLanguage: "IDIOMA",
  language: "Idioma",
  langRu: "Ruso",
  langEn: "English",
  langEs: "Español",
  sectionCards: "TARJETAS",
  allCards: "Todas las tarjetas",
  allCardsSub: "Ver y editar",
  noCards: "Sin tarjetas",
  sectionAccount: "CUENTA",
  signOut: "Cerrar sesión",

  statTotal: "Total",
  statToday: "Hoy",
  statOverdue: "Atrasadas",

  statistics: "Estadísticas",
  streakLabel: (n) => (n === 1 ? "día seguido" : "días seguidos"),
  todayStat: "Hoy",
  rememberedStat: "Recuerdo",
  forgotStat: "Olvidé",
  uniqueWords: "Palabras únicas",
  onAnswerSide: "en la cara de respuesta",
  allTime: "Todo el tiempo",
  totalReviews: "Total de repasos",
  cardLevels: "Niveles de tarjetas",
  levelLabels: ["Nuevas", "+4d", "+25d", "+120d", "+365d"],

  searchPlaceholder: "Buscar: texto, etiqueta o fecha",

  showAnswer: "Mostrar respuesta",
  answerLabel: "Respuesta",
  nextReview: "Próximo repaso",
  quickSet: "Ajuste rápido",
  placeholderFrontNew: "Escribe la pregunta…",
  placeholderFrontEdit: "Toca para escribir la pregunta",
  placeholderBackNew: "Escribe la respuesta…",
  placeholderBackEdit: "Toca para escribir la respuesta",

  scheduleLabel: (rememberCount) => {
    const DAYS = [1, 4, 25, 120, 365];
    const days = DAYS[Math.min(rememberCount, DAYS.length - 1)];
    if (days < 30) return `+${days}d`;
    if (days < 365) return `+${Math.round(days / 30)} mes.`;
    return "+1 año";
  },

  planTrialLeft: (n) => `Prueba: quedan ${n} días`,
  planCardsCount: (n, m) => `Tarjetas: ${n} de ${m}`,
  planCardLimit: (n) => `Límite del plan gratuito alcanzado (${n} tarjetas). Elimina algunas tarjetas para añadir otras.`,
  planExpiredTitle: "El período de prueba ha terminado",
  planExpiredText: "El acceso está bloqueado. Tus tarjetas se guardarán 2 meses más y estarán disponibles tras el pago.",
  audioLimit: "Has alcanzado el límite de escuchas de hoy. Inténtalo de nuevo mañana.",
};

// Языки без собственных переводов (тексты добавим позже) показывают английский.
export const translations: Record<AppLanguage, Translations> = {
  ru, en, es,
  pt: en, de: en, fr: en, ja: en, tr: en, ko: en, hi: en, it: en,
  pl: en, uk: en, nl: en, ro: en, ar: en, sh: en, el: en, cs: en,
  sv: en, hu: en,
};
