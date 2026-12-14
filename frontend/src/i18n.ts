import type { Card, Language, SRSGrade } from "./types";

export interface TranslationDict {
  brandSubtitle: string;
  tabs: {
    study: string;
    add: string;
    deck: string;
  };
  loading: string;
  retry: string;
  study: {
    dueRemaining: (count: number) => string;
    reps: string;
    ease: string;
    revealPrompt: string;
    showAnswer: string;
    emptyTitle: string;
    emptySubtitle: string;
    addVocabBtn: string;
    browseDeckBtn: string;
    grades: Record<SRSGrade, { label: string; hint: string }>;
  };
  add: {
    title: string;
    subtitle: string;
    kanjiLabel: string;
    kanjiPlaceholder: string;
    jlptLabel: string;
    readingLabel: string;
    readingPlaceholder: string;
    meaningArLabel: string;
    meaningArPlaceholder: string;
    meaningEnLabel: string;
    meaningEnPlaceholder: string;
    sentenceLabel: string;
    sentencePlaceholder: string;
    submit: string;
    saving: string;
    requiredError: string;
    successToast: (kanji: string) => string;
  };
  deck: {
    totalCards: string;
    dueNow: string;
    mastered: string;
    searchPlaceholder: string;
    allFilter: string;
    emptyFilter: string;
    headers: {
      kanji: string;
      reading: string;
      meaning: string;
      jlpt: string;
      interval: string;
      status: string;
    };
    newLabel: string;
    dueStatus: string;
    scheduledStatus: string;
    deleteBtn: string;
  };
}

export const TRANSLATIONS: Record<Language, TranslationDict> = {
  en: {
    brandSubtitle: "Japanese Spaced Repetition",
    tabs: {
      study: "Study Session",
      add: "Add Vocabulary",
      deck: "Deck & Stats",
    },
    loading: "Loading your SRS deck...",
    retry: "Retry",
    study: {
      dueRemaining: (count) => `${count} due remaining`,
      reps: "Reps",
      ease: "Ease",
      revealPrompt: "Click card or press Space to reveal reading & meaning",
      showAnswer: "Show Answer",
      emptyTitle: "All caught up for now",
      emptySubtitle: "Every due card in your deck has been reviewed and scheduled using SM-2.",
      addVocabBtn: "Add New Vocabulary",
      browseDeckBtn: "Browse Full Deck",
      grades: {
        again: { label: "Again", hint: "Forgot" },
        hard: { label: "Hard", hint: "Struggled" },
        good: { label: "Good", hint: "Recalled" },
        easy: { label: "Easy", hint: "Instant" },
      },
    },
    add: {
      title: "Add Vocabulary from Immersion",
      subtitle: "Capture new kanji compounds, readings, and real context sentences into your SRS deck.",
      kanjiLabel: "Kanji / Expression *",
      kanjiPlaceholder: "e.g. 実装",
      jlptLabel: "JLPT Level",
      readingLabel: "Reading (Kana / Romaji) *",
      readingPlaceholder: "e.g. じっそう (jissou)",
      meaningArLabel: "Arabic Meaning (Optional)",
      meaningArPlaceholder: "e.g. تنفيذ؛ تطبيق برمجي",
      meaningEnLabel: "English Meaning *",
      meaningEnPlaceholder: "e.g. implementation; deployment",
      sentenceLabel: "Context Sentence (Optional)",
      sentencePlaceholder: "e.g. 新しい認証ミドルウェアを実装する。",
      submit: "Add to Deck",
      saving: "Saving...",
      requiredError: "Kanji, reading, and at least one meaning are required.",
      successToast: (kanji) => `Added "${kanji}" to your due queue.`,
    },
    deck: {
      totalCards: "Total Cards",
      dueNow: "Due Now",
      mastered: "Mastered (21d+)",
      searchPlaceholder: "Search kanji, reading, meaning, or sentence...",
      allFilter: "ALL",
      emptyFilter: "No vocabulary cards match your current filter.",
      headers: {
        kanji: "Kanji",
        reading: "Reading",
        meaning: "Meaning",
        jlpt: "JLPT",
        interval: "Interval",
        status: "Status",
      },
      newLabel: "New",
      dueStatus: "Due",
      scheduledStatus: "Scheduled",
      deleteBtn: "Delete",
    },
  },
  ar: {
    brandSubtitle: "تعلّم الكانجي والمفردات اليابانية بالتكرار المتباعد",
    tabs: {
      study: "جلسة المراجعة",
      add: "إضافة مفردات",
      deck: "المجموعة والإحصائيات",
    },
    loading: "جارٍ تحميل بطاقات المراجعة...",
    retry: "إعادة المحاولة",
    study: {
      dueRemaining: (count) => `متبقٍ للمراجعة: ${count}`,
      reps: "التكرارات",
      ease: "السهولة",
      revealPrompt: "اضغط على البطاقة أو مفتاح المسافة لإظهار النطق والمعنى",
      showAnswer: "إظهار الإجابة",
      emptyTitle: "أحسنت! انتهيت من مراجعة اليوم",
      emptySubtitle: "تمت مراجعة جميع البطاقات المستحقة وجدولتها باستخدام خوارزمية SM-2.",
      addVocabBtn: "إضافة مفردات جديدة",
      browseDeckBtn: "تصفح جميع البطاقات",
      grades: {
        again: { label: "مجدداً", hint: "نسيتها" },
        hard: { label: "صعب", hint: "بصعوبة" },
        good: { label: "جيد", hint: "تذكرتها" },
        easy: { label: "سهل", hint: "فوراً" },
      },
    },
    add: {
      title: "إضافة مفردات يابانية جديدة",
      subtitle: "أضف كلمات الكانجي والقراءة والمعنى بالعربية مع جملة سياقية إلى مجموعتك.",
      kanjiLabel: "الكانجي / الكلمة *",
      kanjiPlaceholder: "مثال: 実装",
      jlptLabel: "مستوى JLPT",
      readingLabel: "القراءة (هيراغانا / روماجي) *",
      readingPlaceholder: "مثال: じっそう (jissou)",
      meaningArLabel: "المعنى بالعربية *",
      meaningArPlaceholder: "مثال: تنفيذ؛ تطبيق برمجي",
      meaningEnLabel: "المعنى بالإنجليزية (اختياري)",
      meaningEnPlaceholder: "مثال: implementation; deployment",
      sentenceLabel: "جملة مثال (اختياري)",
      sentencePlaceholder: "مثال: 新しい認証ミドルウェアを実装する。",
      submit: "إضافة إلى المجموعة",
      saving: "جارٍ الحفظ...",
      requiredError: "يرجى إدخال الكانجي والقراءة ومعنى واحد على الأقل.",
      successToast: (kanji) => `تمت إضافة «${kanji}» إلى قائمة المراجعة.`,
    },
    deck: {
      totalCards: "إجمالي البطاقات",
      dueNow: "مستحقة الآن",
      mastered: "متقنة (21 يوم+)",
      searchPlaceholder: "ابحث بالكانجي أو القراءة أو المعنى العربي أو الإنجليزي...",
      allFilter: "الكل",
      emptyFilter: "لا توجد بطاقات تطابق البحث أو الفلتر الحالي.",
      headers: {
        kanji: "الكانجي",
        reading: "القراءة",
        meaning: "المعنى",
        jlpt: "المستوى",
        interval: "الفاصل",
        status: "الحالة",
      },
      newLabel: "جديد",
      dueStatus: "مستحقة",
      scheduledStatus: "مجدولة",
      deleteBtn: "حذف",
    },
  },
};

export function getCardMeanings(
  card: Pick<Card, "meaning" | "meaning_ar">,
  lang: Language,
): { primary: string; secondary: string | null } {
  if (lang === "ar") {
    const primary = card.meaning_ar || card.meaning;
    const secondary = card.meaning_ar && card.meaning ? card.meaning : null;
    return { primary, secondary };
  }
  const primary = card.meaning || card.meaning_ar;
  const secondary = card.meaning && card.meaning_ar ? card.meaning_ar : null;
  return { primary, secondary };
}
