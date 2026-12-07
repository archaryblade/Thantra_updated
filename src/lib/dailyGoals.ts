import type { DailyGoalAspect } from '../types.ts';

export interface DailyGoalTemplate {
  id: string;
  aspect: DailyGoalAspect;
  hobbyName?: string;
  categoryLabelEn: string;
  categoryLabelSi: string;
  titleEn: string;
  titleSi: string;
  keywords: string[];
  xpReward: number;
}

export const INBUILT_HOBBY_NAMES = [
  'Reading',
  'Coding / Side Project',
  'Music / Instrument',
  'Art / Sketching',
  'Gaming / Esports',
  'Language Learning',
  'Journaling & Reflection',
  'Photography / Design',
] as const;

export const HOBBY_NAME_SI: Record<string, string> = {
  Reading: 'කියවීම',
  'Coding / Side Project': 'ක්‍රමලේඛන / ව්‍යාපෘති',
  'Music / Instrument': 'සංගීතය / වාදනය',
  'Art / Sketching': 'චිත්‍ර / රූප සටහන්',
  'Gaming / Esports': 'ක්‍රීඩා / Esports',
  'Language Learning': 'භාෂා ඉගෙනීම',
  'Journaling & Reflection': 'දිනපොත් හා ආවර්ජනය',
  'Photography / Design': 'ඡායාරූප / නිර්මාණ',
};

export const DAILY_GOAL_PACKS: DailyGoalTemplate[] = [
  // ── Education (Core A/L & Academic) ─────────────────────────────────────────
  {
    id: 'edu_past_paper_timed',
    aspect: 'education',
    categoryLabelEn: 'Education',
    categoryLabelSi: 'අධ්‍යාපන',
    titleEn: 'Complete 1 timed Past Paper section & mark strictly with Marking Scheme',
    titleSi: 'කාලසීමාවට පසුගිය ප්‍රශ්න පත්‍ර කොටසක් සම්පූර්ණ කර ලකුණු පටිපාටියෙන් පරීක්ෂා කරන්න',
    keywords: ['paper', 'past paper', 'exam', 'mcq', 'essay', 'structured', 'education', 'study', 'විභාග'],
    xpReward: 150,
  },
  {
    id: 'edu_mistake_zero',
    aspect: 'education',
    categoryLabelEn: 'Education',
    categoryLabelSi: 'අධ්‍යාපන',
    titleEn: 'Resolve 3 unresolved entries from the Mistake Notebook cleanly',
    titleSi: 'දෝෂ සටහන් පොතේ නොවිසඳුනු ගැටලු 3ක් නිවැරදිව විසඳන්න',
    keywords: ['mistake', 'error', 'fix', 'revision', 'weak', 'education', 'study', 'වැරදි'],
    xpReward: 130,
  },
  {
    id: 'edu_active_recall',
    aspect: 'education',
    categoryLabelEn: 'Education',
    categoryLabelSi: 'අධ්‍යාපන',
    titleEn: 'Write 1 blank-page active recall sheet of today’s core formulas or concepts',
    titleSi: 'අද උගත් ප්‍රධාන සූත්‍ර සහ සංකල්ප සටහන් නොබලා හිස් පිටුවක ලියන්න',
    keywords: ['recall', 'theory', 'formula', 'fsrs', 'flashcard', 'memorize', 'education', 'සූත්‍ර'],
    xpReward: 120,
  },
  {
    id: 'edu_deep_sprint',
    aspect: 'education',
    categoryLabelEn: 'Education',
    categoryLabelSi: 'අධ්‍යාපන',
    titleEn: 'Finish 2 distraction-free Deep Focus blocks without checking phone/social apps',
    titleSi: 'දුරකථනය හෝ සමාජ මාධ්‍ය නොබලා ගැඹුරු අවධාන අධ්‍යයන සැසි 2ක් නිම කරන්න',
    keywords: ['focus', 'deep', 'sprint', 'study', 'theory', 'maths', 'physics', 'chemistry', 'අධ්‍යයන'],
    xpReward: 140,
  },

  // ── Hobby 1: Reading ────────────────────────────────────────────────────────
  {
    id: 'hob_reading_20p',
    aspect: 'hobby',
    hobbyName: 'Reading',
    categoryLabelEn: 'Reading',
    categoryLabelSi: 'කියවීම',
    titleEn: 'Read 20 pages deeply without digital interruptions',
    titleSi: 'ඩිජිටල් බාධා නොමැතිව පොතක පිටු 20ක් ගැඹුරින් කියවන්න',
    keywords: ['read', 'reading', 'book', 'novel', 'article', 'pages', 'literature', 'කියවීම', 'පොත්'],
    xpReward: 100,
  },
  {
    id: 'hob_reading_takeaways',
    aspect: 'hobby',
    hobbyName: 'Reading',
    categoryLabelEn: 'Reading',
    categoryLabelSi: 'කියවීම',
    titleEn: 'Capture 3 key quotes or ideas from today’s reading in your notes',
    titleSi: 'අද කියවූ කොටසින් වැදගත් අදහස් හෝ උපුටා ගැනීම් 3ක් සටහන් කරන්න',
    keywords: ['read', 'reading', 'book', 'notes', 'summary', 'quote', 'කියවීම'],
    xpReward: 90,
  },
  {
    id: 'hob_reading_vocab',
    aspect: 'hobby',
    hobbyName: 'Reading',
    categoryLabelEn: 'Reading',
    categoryLabelSi: 'කියවීම',
    titleEn: 'Look up & save 5 unfamiliar words encountered while reading',
    titleSi: 'කියවීමේදී හමු වූ නව වචන 5ක් සොයා බලා සුරකින්න',
    keywords: ['read', 'reading', 'vocabulary', 'words', 'dictionary', 'english', 'වචන'],
    xpReward: 85,
  },

  // ── Hobby 2: Coding / Side Project ──────────────────────────────────────────
  {
    id: 'hob_coding_feature',
    aspect: 'hobby',
    hobbyName: 'Coding / Side Project',
    categoryLabelEn: 'Coding',
    categoryLabelSi: 'ක්‍රමලේඛන',
    titleEn: 'Ship 1 focused commit or small working feature/bugfix on your side project',
    titleSi: 'ඔබේ ව්‍යාපෘතියේ කුඩා විශේෂාංගයක් හෝ දෝෂ නිවැරදි කිරීමක් සම්පූර්ණ කර Commit කරන්න',
    keywords: ['code', 'coding', 'programming', 'dev', 'software', 'github', 'bug', 'project', 'app', 'web', 'python', 'ts', 'react', 'ක්‍රමලේඛන'],
    xpReward: 130,
  },
  {
    id: 'hob_coding_kata',
    aspect: 'hobby',
    hobbyName: 'Coding / Side Project',
    categoryLabelEn: 'Coding',
    categoryLabelSi: 'ක්‍රමලේඛන',
    titleEn: 'Solve 2 algorithm / logic challenges cleanly and analyze time complexity',
    titleSi: 'ඇල්ගොරිතම හෝ තර්කන ගැටලු 2ක් විසඳා කාල සංකීර්ණතාව පරීක්ෂා කරන්න',
    keywords: ['code', 'coding', 'algorithm', 'leetcode', 'logic', 'dsa', 'python', 'javascript', 'ක්‍රමලේඛන'],
    xpReward: 120,
  },
  {
    id: 'hob_coding_refactor',
    aspect: 'hobby',
    hobbyName: 'Coding / Side Project',
    categoryLabelEn: 'Coding',
    categoryLabelSi: 'ක්‍රමලේඛන',
    titleEn: 'Write tests or refactor 1 messy module cleanly before closing the editor',
    titleSi: 'අපිරිසිදු කේත කොටසක් පිරිසිදු කර (Refactor) පරීක්ෂණයක් (Test) එක් කරන්න',
    keywords: ['code', 'coding', 'refactor', 'test', 'clean code', 'typescript', 'debug', 'ක්‍රමලේඛන'],
    xpReward: 110,
  },

  // ── Hobby 3: Music / Instrument ─────────────────────────────────────────────
  {
    id: 'hob_music_scales',
    aspect: 'hobby',
    hobbyName: 'Music / Instrument',
    categoryLabelEn: 'Music',
    categoryLabelSi: 'සංගීතය',
    titleEn: 'Practice 15 min of scales, rhythm, or finger dexterity with a metronome',
    titleSi: 'Metronome සමඟ මිනිත්තු 15ක් ස්වර පරිමාණ (Scales) හෝ රිද්ම අභ්‍යාස පුහුණු වන්න',
    keywords: ['music', 'instrument', 'guitar', 'piano', 'violin', 'drums', 'scales', 'practice', 'සංගීතය'],
    xpReward: 100,
  },
  {
    id: 'hob_music_bar_mastery',
    aspect: 'hobby',
    hobbyName: 'Music / Instrument',
    categoryLabelEn: 'Music',
    categoryLabelSi: 'සංගීතය',
    titleEn: 'Nail 1 tricky section of a song/piece 5 times consecutively without mistakes',
    titleSi: 'ගීතයක අපහසු කොටසක් වැරදි නොමැතිව අඛණ්ඩව 5 වතාවක් නිවැරදිව වාදනය කරන්න',
    keywords: ['music', 'instrument', 'song', 'chord', 'melody', 'piano', 'guitar', 'sing', 'සංගීතය'],
    xpReward: 115,
  },
  {
    id: 'hob_music_ear',
    aspect: 'hobby',
    hobbyName: 'Music / Instrument',
    categoryLabelEn: 'Music',
    categoryLabelSi: 'සංගීතය',
    titleEn: 'Train intervals or transcribe a short melody/chord progression by ear',
    titleSi: 'කෙටි තනුවක් හෝ ස්වර සංයෝජනයක් ඇසීමෙන් හඳුනාගෙන වාදනය කරන්න',
    keywords: ['music', 'ear', 'theory', 'chords', 'melody', 'instrument', 'සංගීතය'],
    xpReward: 105,
  },

  // ── Hobby 4: Art / Sketching ────────────────────────────────────────────────
  {
    id: 'hob_art_study',
    aspect: 'hobby',
    hobbyName: 'Art / Sketching',
    categoryLabelEn: 'Art',
    categoryLabelSi: 'චිත්‍ර',
    titleEn: 'Fill 1 sketchbook page with 5-minute gesture, shape, or perspective studies',
    titleSi: 'මිනිත්තු 5 බැගින් වූ හැඩතල හෝ පර්යාලෝක (Perspective) රූප සටහන් පිටුවක් අඳින්න',
    keywords: ['art', 'sketch', 'sketching', 'draw', 'drawing', 'paint', 'illustrate', 'චිත්‍ර'],
    xpReward: 105,
  },
  {
    id: 'hob_art_shading',
    aspect: 'hobby',
    hobbyName: 'Art / Sketching',
    categoryLabelEn: 'Art',
    categoryLabelSi: 'චිත්‍ර',
    titleEn: 'Complete 1 focused light-and-shadow (value) study from reference',
    titleSi: 'ආලෝකය සහ සෙවනැලි (Light & Shadow) පිළිබඳ එක් අධ්‍යයන සිතුවමක් නිම කරන්න',
    keywords: ['art', 'sketch', 'shading', 'value', 'portrait', 'color', 'paint', 'චිත්‍ර'],
    xpReward: 115,
  },
  {
    id: 'hob_art_finish',
    aspect: 'hobby',
    hobbyName: 'Art / Sketching',
    categoryLabelEn: 'Art',
    categoryLabelSi: 'චිත්‍ර',
    titleEn: 'Refine line weight and clean details on 1 existing unfinished artwork',
    titleSi: 'අසම්පූර්ණ චිත්‍රයක රේඛා සහ සියුම් විස්තර ඔපමට්ටම් කර අවසන් කරන්න',
    keywords: ['art', 'draw', 'ink', 'sketch', 'illustration', 'finish', 'චිත්‍ර'],
    xpReward: 100,
  },

  // ── Hobby 5: Gaming / Esports ───────────────────────────────────────────────
  {
    id: 'hob_gaming_aim_drill',
    aspect: 'hobby',
    hobbyName: 'Gaming / Esports',
    categoryLabelEn: 'Gaming',
    categoryLabelSi: 'ක්‍රීඩා',
    titleEn: 'Run a 15-min mechanics/aim warm-up and review 1 replay mistake intentionally',
    titleSi: 'මිනිත්තු 15ක යාන්ත්‍රික පුහුණුවක් කර එක් තරඟ Replay වැරැද්දක් විශ්ලේෂණය කරන්න',
    keywords: ['game', 'gaming', 'esports', 'fps', 'moba', 'chess', 'aim', 'replay', 'rank', 'ක්‍රීඩා'],
    xpReward: 95,
  },
  {
    id: 'hob_gaming_timebox',
    aspect: 'hobby',
    hobbyName: 'Gaming / Esports',
    categoryLabelEn: 'Gaming',
    categoryLabelSi: 'ක්‍රීඩා',
    titleEn: 'Stick strictly to your planned timebox and stop cleanly on the final round',
    titleSi: 'සැලසුම් කළ කාල සීමාවට පමණක් ක්‍රීඩා කර අවසන් වටයෙන් පසු නවත්වන්න',
    keywords: ['game', 'gaming', 'esports', 'discipline', 'timebox', 'stop', 'ක්‍රීඩා'],
    xpReward: 110,
  },
  {
    id: 'hob_gaming_tactics',
    aspect: 'hobby',
    hobbyName: 'Gaming / Esports',
    categoryLabelEn: 'Gaming',
    categoryLabelSi: 'ක්‍රීඩා',
    titleEn: 'Practice 1 specific strategy/opening or comms callout habit during matches',
    titleSi: 'තරඟ අතරතුර එක් නව උපායමාර්ගයක් හෝ කණ්ඩායම් සන්නිවේදන පුරුද්දක් ප්‍රගුණ කරන්න',
    keywords: ['game', 'gaming', 'esports', 'strategy', 'tactics', 'chess', 'team', 'ක්‍රීඩා'],
    xpReward: 95,
  },

  // ── Hobby 6: Language Learning ──────────────────────────────────────────────
  {
    id: 'hob_lang_immersion',
    aspect: 'hobby',
    hobbyName: 'Language Learning',
    categoryLabelEn: 'Language',
    categoryLabelSi: 'භාෂා',
    titleEn: 'Complete daily spaced-repetition vocabulary cards + 10 min active listening',
    titleSi: 'දෛනික නව වචන කාඩ්පත් පුනරීක්ෂණය කර මිනිත්තු 10ක් සක්‍රීයව සවන් දෙන්න',
    keywords: ['language', 'english', 'japanese', 'spanish', 'tamil', 'vocab', 'listen', 'භාෂා', 'ඉංග්‍රීසි'],
    xpReward: 105,
  },
  {
    id: 'hob_lang_shadow',
    aspect: 'hobby',
    hobbyName: 'Language Learning',
    categoryLabelEn: 'Language',
    categoryLabelSi: 'භාෂා',
    titleEn: 'Shadow-speak 5 natural sentences aloud matching native pronunciation & rhythm',
    titleSi: 'ස්වභාවික උච්චාරණය හා රිද්මය අනුව වාක්‍ය 5ක් හඬ නඟා පුහුණු වන්න',
    keywords: ['language', 'speak', 'pronunciation', 'shadowing', 'speaking', 'භාෂා'],
    xpReward: 100,
  },
  {
    id: 'hob_lang_write',
    aspect: 'hobby',
    hobbyName: 'Language Learning',
    categoryLabelEn: 'Language',
    categoryLabelSi: 'භාෂා',
    titleEn: 'Write a 5-sentence short paragraph in your target language without a translator',
    titleSi: 'පරිවර්තකයක් නොමැතිව ඉලක්ක භාෂාවෙන් වාක්‍ය 5ක කෙටි ඡේදයක් ලියන්න',
    keywords: ['language', 'write', 'grammar', 'sentence', 'essay', 'භාෂා'],
    xpReward: 110,
  },

  // ── Hobby 7: Journaling & Reflection ────────────────────────────────────────
  {
    id: 'hob_journal_evening',
    aspect: 'hobby',
    hobbyName: 'Journaling & Reflection',
    categoryLabelEn: 'Journaling',
    categoryLabelSi: 'දිනපොත්',
    titleEn: 'Write 3 honest bullets: 1 win, 1 friction point, and tomorrow’s #1 priority',
    titleSi: 'අද ජයග්‍රහණයක්, බාධාවක් සහ හෙට #1 ප්‍රමුඛතාව අවංකව සටහන් කරන්න',
    keywords: ['journal', 'journaling', 'reflect', 'reflection', 'diary', 'mind', 'gratitude', 'දිනපොත'],
    xpReward: 95,
  },
  {
    id: 'hob_journal_braindump',
    aspect: 'hobby',
    hobbyName: 'Journaling & Reflection',
    categoryLabelEn: 'Journaling',
    categoryLabelSi: 'දිනපොත්',
    titleEn: 'Do a 5-minute mental declutter brain-dump onto paper before sleep',
    titleSi: 'නින්දට පෙර මිනිත්තු 5ක් මනසේ ඇති සිතුවිලි කඩදාසියකට නිදහස් කරන්න',
    keywords: ['journal', 'brain dump', 'calm', 'sleep', 'clarity', 'notes', 'දිනපොත'],
    xpReward: 90,
  },
  {
    id: 'hob_journal_gratitude',
    aspect: 'hobby',
    hobbyName: 'Journaling & Reflection',
    categoryLabelEn: 'Journaling',
    categoryLabelSi: 'දිනපොත්',
    titleEn: 'Log 3 specific things you noticed or appreciated clearly today',
    titleSi: 'අද දිනයේ ඔබ අගය කළ හෝ අවධානය යොමු කළ විශේෂ කරුණු 3ක් ලියන්න',
    keywords: ['journal', 'gratitude', 'reflection', 'habit', 'mindful', 'දිනපොත'],
    xpReward: 85,
  },

  // ── Hobby 8: Photography / Design ───────────────────────────────────────────
  {
    id: 'hob_photo_shoot',
    aspect: 'hobby',
    hobbyName: 'Photography / Design',
    categoryLabelEn: 'Design / Photo',
    categoryLabelSi: 'ඡායාරූප / නිර්මාණ',
    titleEn: 'Capture or compose 5 intentional frames focusing on light, framing, or hierarchy',
    titleSi: 'ආලෝකය, සංයුතිය හෝ දෘශ්‍ය අනුපිළිවෙල මත පදනම්ව නිර්මාණාත්මක රූප 5ක් සකසන්න',
    keywords: ['photo', 'photography', 'camera', 'design', 'ui', 'ux', 'figma', 'layout', 'color', 'ඡායාරූප', 'නිර්මාණ'],
    xpReward: 110,
  },
  {
    id: 'hob_photo_edit',
    aspect: 'hobby',
    hobbyName: 'Photography / Design',
    categoryLabelEn: 'Design / Photo',
    categoryLabelSi: 'ඡායාරූප / නිර්මාණ',
    titleEn: 'Color-grade 3 photos or refine spacing/typography on 1 UI layout component',
    titleSi: 'ඡායාරූප 3ක වර්ණ සැකසීම හෝ එක් UI නිර්මාණයක අවකාශ හා අකුරු හැඩගැන්වීම කරන්න',
    keywords: ['photo', 'lightroom', 'edit', 'design', 'typography', 'figma', 'color', 'නිර්මාණ'],
    xpReward: 115,
  },
  {
    id: 'hob_photo_critique',
    aspect: 'hobby',
    hobbyName: 'Photography / Design',
    categoryLabelEn: 'Design / Photo',
    categoryLabelSi: 'ඡායාරූප / නිර්මාණ',
    titleEn: 'Dissect 1 admired photo or design piece and write 2 structural lessons learned',
    titleSi: 'ඔබ කැමති ඡායාරූපයක් හෝ නිර්මාණයක් විශ්ලේෂණය කර එයින් උගත් කරුණු 2ක් ලියන්න',
    keywords: ['photo', 'design', 'critique', 'visual', 'composition', 'ui', 'නිර්මාණ'],
    xpReward: 95,
  },

  // ── Fitness & Health ────────────────────────────────────────────────────────
  {
    id: 'fit_training_session',
    aspect: 'fitness',
    categoryLabelEn: 'Fitness',
    categoryLabelSi: 'ශාරීරික සුවතා',
    titleEn: 'Complete today’s strength / cardio block with progressive effort & clean form',
    titleSi: 'නිවැරදි ඉරියව්වෙන් අද දින ව්‍යායාම හෝ ශක්ති සැසිය සම්පූර්ණ කරන්න',
    keywords: ['fitness', 'workout', 'gym', 'vtaper', 'run', 'cardio', 'exercise', 'pushup', 'health', 'ව්‍යායාම'],
    xpReward: 130,
  },
  {
    id: 'fit_hydration_nutrition',
    aspect: 'fitness',
    categoryLabelEn: 'Health',
    categoryLabelSi: 'සෞඛ්‍යය',
    titleEn: 'Drink 2.5L+ water and hit your clean protein & balanced meal target',
    titleSi: 'ජලය 2.5L+ පානය කර ප්‍රෝටීන් සහ පෝෂ්‍යදායී ආහාර ඉලක්කය සපුරාලන්න',
    keywords: ['water', 'hydrate', 'protein', 'nutrition', 'diet', 'health', 'fitness', 'ජලය'],
    xpReward: 95,
  },
  {
    id: 'fit_mobility_walk',
    aspect: 'fitness',
    categoryLabelEn: 'Mobility',
    categoryLabelSi: 'චලන සුවතා',
    titleEn: 'Take a 15-minute brisk walk or neck/back mobility stretch between study blocks',
    titleSi: 'අධ්‍යයන සැසි අතර මිනිත්තු 15ක් ඇවිදින්න හෝ කොන්ද/ගෙල දිගහැරීමේ ව්‍යායාම කරන්න',
    keywords: ['walk', 'stretch', 'mobility', 'posture', 'yoga', 'fitness', 'health', 'ඇවිදීම'],
    xpReward: 85,
  },

  // ── Mindset & Daily Life ────────────────────────────────────────────────────
  {
    id: 'mind_sleep_cutoff',
    aspect: 'mindset',
    categoryLabelEn: 'Mindset',
    categoryLabelSi: 'මානසික ඒකාග්‍රතාව',
    titleEn: 'Honor your Sleep Cutoff — power down screens 20 minutes before bed',
    titleSi: 'නින්දේ වේලාවට ගරු කර නින්දට මිනිත්තු 20කට පෙර තිර වසා දමන්න',
    keywords: ['sleep', 'rest', 'bedtime', 'screen', 'mindset', 'health', 'habit', 'නින්ද'],
    xpReward: 120,
  },
  {
    id: 'mind_desk_reset',
    aspect: 'general',
    categoryLabelEn: 'Environment',
    categoryLabelSi: 'පරිසරය',
    titleEn: 'Reset study desk & organize tomorrow’s books/papers in 5 minutes',
    titleSi: 'මිනිත්තු 5කින් අධ්‍යයන මේසය පිළිවෙල කර හෙටට අවශ්‍ය පොත් සූදානම් කරන්න',
    keywords: ['desk', 'clean', 'organize', 'room', 'reset', 'prepare', 'general', 'මේසය'],
    xpReward: 80,
  },
  {
    id: 'mind_box_breathing',
    aspect: 'mindset',
    categoryLabelEn: 'Mindset',
    categoryLabelSi: 'මානසික ඒකාග්‍රතාව',
    titleEn: 'Spend 5 minutes on calm breathing or silent stillness before a hard block',
    titleSi: 'අපහසු සැසියකට පෙර මිනිත්තු 5ක් සන්සුන් හුස්ම ගැනීමේ අභ්‍යාසයක් කරන්න',
    keywords: ['breath', 'breathing', 'calm', 'meditate', 'focus', 'stress', 'mindset', 'භාවනා'],
    xpReward: 85,
  },
];

export function mergeCommonDatasetGoals(external: DailyGoalTemplate[]): DailyGoalTemplate[] {
  if (!external || external.length === 0) return DAILY_GOAL_PACKS;
  const byId = new Map<string, DailyGoalTemplate>();
  for (const item of DAILY_GOAL_PACKS) {
    byId.set(item.id, item);
  }
  for (const ext of external) {
    byId.set(ext.id, ext);
  }
  return Array.from(byId.values());
}

export function matchDailyGoalSuggestions(opts: {
  query?: string;
  aspect?: DailyGoalAspect | 'all';
  activeHobby?: string | null;
  configuredHobbies?: string[];
  templates?: DailyGoalTemplate[];
  limit?: number;
}): DailyGoalTemplate[] {
  const {
    query = '',
    aspect = 'all',
    activeHobby = null,
    configuredHobbies = [],
    templates = DAILY_GOAL_PACKS,
    limit = 8,
  } = opts;

  const q = query.trim().toLowerCase();
  const terms = q.split(/\s+/).filter(Boolean);
  const configuredSet = new Set(configuredHobbies.map((h) => h.toLowerCase()));

  const scored = templates
    .filter((tpl) => {
      if (aspect !== 'all' && tpl.aspect !== aspect) return false;
      if (activeHobby && tpl.hobbyName !== activeHobby) return false;
      return true;
    })
    .map((tpl, idx) => {
      let score = 0;
      const haystack = `${tpl.titleEn} ${tpl.titleSi} ${tpl.hobbyName || ''} ${tpl.categoryLabelEn} ${tpl.categoryLabelSi} ${tpl.keywords.join(' ')}`.toLowerCase();

      if (terms.length > 0) {
        let matchedTerms = 0;
        for (const term of terms) {
          if (tpl.hobbyName?.toLowerCase().includes(term)) {
            score += 40;
            matchedTerms++;
          } else if (tpl.keywords.some((k) => k.toLowerCase().includes(term))) {
            score += 30;
            matchedTerms++;
          } else if (haystack.includes(term)) {
            score += 18;
            matchedTerms++;
          }
        }
        if (matchedTerms === 0) {
          return { tpl, score: -1, idx };
        }
      } else {
        score = 10;
      }

      if (tpl.hobbyName && configuredSet.has(tpl.hobbyName.toLowerCase())) {
        score += 14;
      }
      return { tpl, score, idx };
    })
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score || a.idx - b.idx);

  return scored.slice(0, limit).map((x) => x.tpl);
}
