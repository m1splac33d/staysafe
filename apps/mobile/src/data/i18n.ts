export type AppLanguage = 'en' | 'bn';

const STRINGS: Record<AppLanguage, Record<string, string>> = {
  en: {
    emergencyPrefix: 'EMERGENCY NOTICE: ',
    emergencyBody: 'If in immediate danger, dial 112 immediately. This app does not dispatch emergency services.',
    demoBanner: 'Demo data: synthetic, not real incident data. Built-in offline dataset.',
    offlineBanner: 'Offline Mode: Displaying locally cached records. Network unavailable.',
    connectedBanner: 'Connected Mode: Verified public safety data feed active.',
    exploreTab: 'Explore Map',
    nightTab: 'Night Lens',
    summaryTab: 'Area Summary',
    sourcesTab: 'Sources',
    offlineTab: 'Offline',
    settingsTab: 'Settings',
    nightTitle: 'Night-Time Lens (20:00 - 05:00 IST)',
    nightSubtitle: 'Temporal distribution calculated strictly from documented occurrence time (occurred_at).',
    summaryTitle: 'Administrative Area Summary',
    summarySubtitle: 'Descriptive overview of publicly documented filings and judicial outcomes.',
    searchPlaceholder: 'Search ward, district, ID, or category...',
    allCategories: 'All Categories',
    noPredictiveDisclaimer: 'Reported public records generalized to ~500m cells. Does not predict individual danger.',
  },
  bn: {
    emergencyPrefix: 'জরুরি বিজ্ঞপ্তি: ',
    emergencyBody: 'তাৎক্ষণিক বিপদে থাকলে এখনই 112 নম্বরে কল করুন। এটি কোনো জরুরি পরিষেবা অ্যাপ নয়।',
    demoBanner: 'ডেমো ডেটা: এটি পরীক্ষামূলক নমুনা ডেটা, বাস্তব ঘটনার রেকর্ড নয়। অফলাইন ডেটাসেট সক্রিয়।',
    offlineBanner: 'অফলাইন মোড: ডিভাইসে সংরক্ষিত স্থানীয় রেকর্ড দেখানো হচ্ছে। নেটওয়ার্ক সংযোগ নেই।',
    connectedBanner: 'সংযুক্ত মোড: যাচাইকৃত পাবলিক সেফটি ডেটা ফিড সক্রিয়।',
    exploreTab: 'মানচিত্র',
    nightTab: 'রাতের চিত্র',
    summaryTab: 'এলাকা সারসংক্ষেপ',
    sourcesTab: 'উৎসসমূহ',
    offlineTab: 'অফলাইন',
    settingsTab: 'সেটিংস',
    nightTitle: 'রাত্রিকালীন বিশ্লেষণ (রাত ৮টা - ভোর ৫টা IST)',
    nightSubtitle: 'ঘটনার নিশ্চিত সময় (occurred_at) অনুযায়ী সময়ের বিভাজন, প্রকাশের সময় অনুমান করা হয়নি।',
    summaryTitle: 'প্রশাসনিক এলাকার বিবরণমূলক সারসংক্ষেপ',
    summarySubtitle: 'নথিভুক্ত জননিরাপত্তা প্রতিবেদন ও আদালতের কার্যক্রমের নিরপেক্ষ পরিসংখ্যান।',
    searchPlaceholder: 'এলাকা, জেলা বা বিভাগ খুঁজুন...',
    allCategories: 'সকল বিভাগ',
    noPredictiveDisclaimer: 'প্রকাশিত রেকর্ড ~৫০০ মিটার গ্রিডে সাধারণীকৃত। এটি ব্যক্তিগত ঝুঁকি পূর্বাভাস দেয় না।',
  },
};

export function t(lang: AppLanguage, key: string): string {
  return STRINGS[lang]?.[key] || STRINGS.en[key] || key;
}
