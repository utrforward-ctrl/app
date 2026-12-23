import type { AppLanguage } from "./languages";

import { pt, de, fr } from "./translations-extra-1";
import { ja, tr, ko } from "./translations-extra-2";
import { hi, it, pl } from "./translations-extra-3";
import { uk, nl, ro } from "./translations-extra-4";
import { ar, sh, el } from "./translations-extra-5";
import { cs, sv, hu } from "./translations-extra-6";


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
  // custom deck (замена «Все аудио»)
  deckCustom: string;
  deckCustomSubActive: string;
  deckCustomSubEmpty: string;
  // custom deck screen (/custom-deck)
  cdeckTitle: string;
  cdeckTag: string;
  cdeckScenario: string;
  cdeckWord: string;
  cdeckDateFrom: string;
  cdeckDateTo: string;
  cdeckAudio: string;
  cdeckAudioAny: string;
  cdeckAudioYes: string;
  cdeckAudioNo: string;
  cdeckMatches: (n: number) => string;
  cdeckListen: string;
  cdeckClear: string;
  cdeckConfigure: string;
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
  audioLoadError?: string; // extra-7, notice в audio-session
  // settings
  settings: string;
  sectionAppearance: string;
  theme: string;
  themeSystem: string;
  themeLight: string;
  themeDark: string;
  // work mode (mirror)
  sectionMode: string;
  mode: string;
  modeDesc: string;
  modeNormal: string;
  modeMirror: string;
  mirrorReadonlyHint: string;
  mirrorBadgeHint: string;
  rememberRepeatHint: string;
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
  // audio buttons & recorder
  listenBtn: string;
  stopBtn: string;
  recSecondsSuffix: string;
  // device recovery export
  recErrNoMenu: string;
  recDialogTitle: string;
  recAccountFallback: string;
  recErrRead: string;
  recMenuOpened: string;
  recErrCreate: string;
  recConfirmText: (accountLabel: string) => string;
  recConfirmTitle: string;
  recConfirmSave: string;
  recHeading: string;
  recHint: string;
  recFinding: string;
  recFindBtn: string;
  recFoundSummary: (cards: number, days: number, current: number) => string;
  recSaveBtn: string;
  // clerk timeout & account fallback
  clerkTimeoutTitle: string;
  clerkTimeoutHint: string;
  clerkOfflineTitle: string;
  clerkOfflineText: string;
  retryButton: string;
  emptyCardHint: string;
  accountFallback: string;
};

import { ru } from "./translations-ru";
import { en } from "./translations-en";
import { es } from "./translations-es";
import { extra7 } from "./translations-extra-7";
import { extra8 } from "./translations-extra-8";

export const translations: Record<AppLanguage, Translations> = {
  ru: { ...ru, ...extra7.ru, ...extra8.ru },
  en: { ...en, ...extra7.en, ...extra8.en },
  es: { ...es, ...extra7.es, ...extra8.es },
  pt: { ...pt, ...extra7.pt, ...extra8.pt },
  de: { ...de, ...extra7.de, ...extra8.de },
  fr: { ...fr, ...extra7.fr, ...extra8.fr },
  ja: { ...ja, ...extra7.ja, ...extra8.ja },
  tr: { ...tr, ...extra7.tr, ...extra8.tr },
  ko: { ...ko, ...extra7.ko, ...extra8.ko },
  hi: { ...hi, ...extra7.hi, ...extra8.hi },
  it: { ...it, ...extra7.it, ...extra8.it },
  pl: { ...pl, ...extra7.pl, ...extra8.pl },
  uk: { ...uk, ...extra7.uk, ...extra8.uk },
  nl: { ...nl, ...extra7.nl, ...extra8.nl },
  ro: { ...ro, ...extra7.ro, ...extra8.ro },
  ar: { ...ar, ...extra7.ar, ...extra8.ar },
  sh: { ...sh, ...extra7.sh, ...extra8.sh },
  el: { ...el, ...extra7.el, ...extra8.el },
  cs: { ...cs, ...extra7.cs, ...extra8.cs },
  sv: { ...sv, ...extra7.sv, ...extra8.sv },
  hu: { ...hu, ...extra7.hu, ...extra8.hu },
};
