import type { Card, Language, MeaningDisplayMode, SRSGrade } from "./types";

export interface TranslationDict {
  brandSubtitle: string;
  tabs: {
    study: string;
    add: string;
    importDeck: string;
    deck: string;
  };
  loading: string;
  retry: string;
  pronounce: string;
  pronounceSentence: string;
  deckBar: {
    selectLabel: string;
    allDecks: string;
    comprehensionLabel: string;
    cardsCount: (due: number, total: number) => string;
  };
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
    meaningModes: Record<MeaningDisplayMode, string>;
    enTag: string;
    arTag: string;
    grades: Record<SRSGrade, { label: string; hint: string }>;
  };
  add: {
    title: string;
    subtitle: string;
    deckLabel: string;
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
  importDeck: {
    title: string;
    subtitle: string;
    nameLabel: string;
    namePlaceholder: string;
    fileLabel: string;
    fileHint: string;
    clearFile: string;
    orDivider: string;
    textLabel: string;
    textPlaceholder: string;
    submit: string;
    importing: string;
    missingError: string;
    successToast: (count: number, name: string) => string;
    studyNowBtn: string;
  };
  deck: {
    totalCards: string;
    dueNow: string;
    mastered: string;
    searchPlaceholder: string;
    allFilter: string;
    emptyFilter: string;
    refreshMeaningsBtn: string;
    refreshingMeanings: string;
    refreshedToast: (count: number) => string;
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
      importDeck: "Import Subtitles / Lyrics",
      deck: "Deck & Stats",
    },
    loading: "Loading your SRS deck...",
    retry: "Retry",
    pronounce: "Pronounce",
    pronounceSentence: "Speak sentence",
    deckBar: {
      selectLabel: "Active Deck",
      allDecks: "All Decks",
      comprehensionLabel: "Comprehension Progress",
      cardsCount: (due, total) => `${due} due / ${total} cards`,
    },
    study: {
      dueRemaining: (count) => `${count} due remaining`,
      reps: "Reps",
      ease: "Ease",
      revealPrompt: "Click card or press Space to reveal reading & meaning",
      showAnswer: "Show Answer",
      emptyTitle: "All caught up for now",
      emptySubtitle: "Every due card in this deck has been reviewed and scheduled using SM-2.",
      addVocabBtn: "Add New Vocabulary",
      browseDeckBtn: "Browse Full Deck",
      meaningModes: {
        both: "EN + AR",
        en: "English Only",
        ar: "Arabic Only",
      },
      enTag: "EN",
      arTag: "عربي",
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
      deckLabel: "Target Deck",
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
    importDeck: {
      title: "Import Subtitles or Song Lyrics",
      subtitle:
        "Upload an .srt, .ass, or .txt subtitle file—or paste Japanese anime lines or song lyrics—to auto-generate a study deck with Janome tokenization.",
      nameLabel: "Deck Name *",
      namePlaceholder: "e.g. Attack on Titan Ep 1 / YOASOBI - Idol",
      fileLabel: "Upload Subtitle or Lyrics File (.srt, .ass, .txt)",
      fileHint: "Timestamps and formatting tags are stripped automatically.",
      clearFile: "Clear file",
      orDivider: "OR PASTE JAPANESE TEXT",
      textLabel: "Japanese Lyrics / Script Lines",
      textPlaceholder: "Paste Japanese lyrics, dialogue, or .srt/.ass lines here...",
      submit: "Generate Flashcards",
      importing: "Tokenizing & Extracting...",
      missingError: "Enter a deck name and upload a file or paste Japanese text.",
      successToast: (count, name) => `Created "${name}" with ${count} unique vocabulary cards.`,
      studyNowBtn: "Study This Deck Now",
    },
    deck: {
      totalCards: "Total Cards",
      dueNow: "Due Now",
      mastered: "Mastered (21d+)",
      searchPlaceholder: "Search kanji, reading, meaning, or sentence...",
      allFilter: "ALL",
      emptyFilter: "No vocabulary cards match your current filter.",
      refreshMeaningsBtn: "تحديث المعاني / Refresh Meanings",
      refreshingMeanings: "Refreshing...",
      refreshedToast: (count) =>
        count > 0
          ? `Updated definitions for ${count} card${count === 1 ? "" : "s"}.`
          : "All card definitions are already up to date.",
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
      importDeck: "استيراد ترجمة / كلمات",
      deck: "المجموعة والإحصائيات",
    },
    loading: "جارٍ تحميل بطاقات المراجعة...",
    retry: "إعادة المحاولة",
    pronounce: "نطق",
    pronounceSentence: "نطق الجملة",
    deckBar: {
      selectLabel: "المجموعة الحالية",
      allDecks: "جميع المجموعات",
      comprehensionLabel: "نسبة الاستيعاب والفهم",
      cardsCount: (due, total) => `${due} مستحقة / ${total} بطاقة`,
    },
    study: {
      dueRemaining: (count) => `متبقٍ للمراجعة: ${count}`,
      reps: "التكرارات",
      ease: "السهولة",
      revealPrompt: "اضغط على البطاقة أو مفتاح المسافة لإظهار النطق والمعنى",
      showAnswer: "إظهار الإجابة",
      emptyTitle: "أحسنت! انتهيت من مراجعة اليوم",
      emptySubtitle: "تمت مراجعة جميع البطاقات المستحقة في هذه المجموعة وجدولتها بخوارزمية SM-2.",
      addVocabBtn: "إضافة مفردات جديدة",
      browseDeckBtn: "تصفح جميع البطاقات",
      meaningModes: {
        both: "EN + AR",
        en: "إنجليزي فقط",
        ar: "عربي فقط",
      },
      enTag: "EN",
      arTag: "عربي",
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
      deckLabel: "المجموعة المستهدفة",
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
    importDeck: {
      title: "استيراد ترجمة أنمي أو كلمات أغنية",
      subtitle:
        "ارفع ملف ترجمة (.srt أو .ass أو .txt) أو الصق كلمات يابانية لاستخراج المفردات الفريدة تلقائياً وبناء مجموعة مراجعة مع تتبّع نسبة الفهم حتى 100%.",
      nameLabel: "اسم المجموعة *",
      namePlaceholder: "مثال: هجوم العمالقة - الحلقة 1",
      fileLabel: "رفع ملف ترجمة أو نص (.srt, .ass, .txt)",
      fileHint: "يتم إزالة التوقيتات والوسوم البرمجية تلقائياً.",
      clearFile: "إزالة الملف",
      orDivider: "أو الصق النص الياباني مباشرة",
      textLabel: "كلمات الأغنية أو حوارات الترجمة",
      textPlaceholder: "الصق هنا كلمات أغنية يابانية أو سطور ترجمة...",
      submit: "إنشاء بطاقات المراجعة",
      importing: "جارٍ التحليل واستخراج الكلمات...",
      missingError: "يرجى إدخال اسم المجموعة ورفع ملف أو لصق نص ياباني.",
      successToast: (count, name) => `تم إنشاء مجموعة «${name}» وفيها ${count} كلمة فريدة.`,
      studyNowBtn: "ابدأ مراجعة هذه المجموعة الآن",
    },
    deck: {
      totalCards: "إجمالي البطاقات",
      dueNow: "مستحقة الآن",
      mastered: "متقنة (21 يوم+)",
      searchPlaceholder: "ابحث بالكانجي أو القراءة أو المعنى العربي أو الإنجليزي...",
      allFilter: "الكل",
      emptyFilter: "لا توجد بطاقات تطابق البحث أو الفلتر الحالي.",
      refreshMeaningsBtn: "تحديث المعاني / Refresh Meanings",
      refreshingMeanings: "جارٍ تحديث المعاني...",
      refreshedToast: (count) =>
        count > 0
          ? `تم تحديث معاني ${count} بطاقة بنجاح.`
          : "جميع معاني البطاقات محدّثة بالفعل.",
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
  card: Pick<Card, "meaning" | "arabic_meaning">,
  lang: Language,
): { primary: string; secondary: string | null } {
  if (lang === "ar") {
    const primary = card.arabic_meaning || card.meaning;
    const secondary = card.arabic_meaning && card.meaning ? card.meaning : null;
    return { primary, secondary };
  }
  const primary = card.meaning || card.arabic_meaning;
  const secondary = card.meaning && card.arabic_meaning ? card.arabic_meaning : null;
  return { primary, secondary };
}
