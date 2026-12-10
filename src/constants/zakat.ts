import type { IoniconName } from '@/components/common/IconBadge';
import { COLORS } from '@/theme';
import type {
  ZakatAssetType,
  ZakatLiabilityType,
  ZakatRecipientCategory,
} from '@/types';

export const ZAKAT_ASSET_META: Record<
  ZakatAssetType,
  { icon: IoniconName; color: string }
> = {
  cash: { icon: 'cash-outline', color: COLORS.emerald },
  gold: { icon: 'diamond-outline', color: COLORS.amber },
  silver: { icon: 'ellipse-outline', color: COLORS.blueGray },
  investment: { icon: 'trending-up-outline', color: COLORS.blue },
  business_inventory: { icon: 'storefront-outline', color: COLORS.orange },
  receivable: { icon: 'hand-left-outline', color: COLORS.teal },
  personal: { icon: 'home-outline', color: COLORS.violet },
};

export const ZAKAT_LIABILITY_META: Record<
  ZakatLiabilityType,
  { icon: IoniconName; color: string }
> = {
  debt: { icon: 'document-text-outline', color: COLORS.blue },
  loan: { icon: 'business-outline', color: COLORS.indigo },
  installment: { icon: 'calendar-outline', color: COLORS.amber },
  other: { icon: 'ellipsis-horizontal-outline', color: COLORS.blueGray },
};

/**
 * The eight categories of Quran 9:60, with a short explanation in both app
 * languages. The descriptions say who the category covers; they do not imply
 * that a distribution must cover all eight.
 */
export const ZAKAT_RECIPIENT_META: Record<
  ZakatRecipientCategory,
  {
    icon: IoniconName;
    color: string;
    en: { name: string; description: string };
    ar: { name: string; description: string };
  }
> = {
  poor: {
    icon: 'home-outline',
    color: COLORS.emerald,
    en: {
      name: 'The poor (Al-Fuqara)',
      description: 'People who do not own enough to meet their basic needs.',
    },
    ar: {
      name: 'الفقراء',
      description: 'من لا يملكون ما يكفيهم لحاجاتهم الأساسية.',
    },
  },
  needy: {
    icon: 'hand-left-outline',
    color: COLORS.teal,
    en: {
      name: 'The needy (Al-Masakin)',
      description: 'People in hardship who may not ask others for help.',
    },
    ar: {
      name: 'المساكين',
      description: 'من يقعون في شدة وقد لا يسألون الناس.',
    },
  },
  administrators: {
    icon: 'briefcase-outline',
    color: COLORS.blue,
    en: {
      name: 'Zakat administrators',
      description: 'Those appointed to collect, guard and distribute Zakat.',
    },
    ar: {
      name: 'العاملون عليها',
      description: 'من يُوكَّلون بجمع الزكاة وحفظها وتوزيعها.',
    },
  },
  reconciled_hearts: {
    icon: 'heart-outline',
    color: COLORS.rose,
    en: {
      name: 'Those whose hearts are to be reconciled',
      description: 'People whose hearts are softened or reconciled toward Islam.',
    },
    ar: {
      name: 'المؤلفة قلوبهم',
      description: 'من تُتألَّف قلوبهم أو يُرغَّبون في الإسلام.',
    },
  },
  bondage: {
    icon: 'lock-open-outline',
    color: COLORS.violet,
    en: {
      name: 'Freeing those in bondage',
      description: 'Freeing captives or those trapped in bondage.',
    },
    ar: {
      name: 'في الرقاب',
      description: 'تحرير الأسرى أو من وقعوا في الرق.',
    },
  },
  debtors: {
    icon: 'card-outline',
    color: COLORS.orange,
    en: {
      name: 'Those in debt',
      description: 'Debtors who cannot repay a lawful debt they cannot avoid.',
    },
    ar: {
      name: 'الغارمون',
      description: 'المدينون العاجزون عن سداد دين مشروع لا يستطيعون تجنبه.',
    },
  },
  cause_of_allah: {
    icon: 'shield-outline',
    color: COLORS.indigo,
    en: {
      name: 'In the cause of Allah',
      description: 'Supporting the defence and welfare of the Muslim community.',
    },
    ar: {
      name: 'في سبيل الله',
      description: 'دعم الدفاع عن المسلمين ومصالحهم العامة.',
    },
  },
  traveler: {
    icon: 'airplane-outline',
    color: COLORS.cyan,
    en: {
      name: 'The stranded traveler',
      description: 'A traveler who is away from home and left without means.',
    },
    ar: {
      name: 'ابن السبيل',
      description: 'المسافر المنقطع عن بلده وقد نفدت وسيلته.',
    },
  },
};

export const HIJRI_MONTHS: Record<'en' | 'ar', readonly string[]> = {  en: [
    'Muharram',
    'Safar',
    'Rabi al-Awwal',
    'Rabi al-Thani',
    'Jumada al-Ula',
    'Jumada al-Akhirah',
    'Rajab',
    "Sha'ban",
    'Ramadan',
    'Shawwal',
    'Dhu al-Qi\'dah',
    'Dhu al-Hijjah',
  ],
  ar: [
    'محرم',
    'صفر',
    'ربيع الأول',
    'ربيع الآخر',
    'جمادى الأولى',
    'جمادى الآخرة',
    'رجب',
    'شعبان',
    'رمضان',
    'شوال',
    'ذو القعدة',
    'ذو الحجة',
  ],
};

export function hijriDateLabel(
  year: number,
  month: number,
  day: number,
  language: 'en' | 'ar',
): string {
  const name = HIJRI_MONTHS[language][month - 1] ?? String(month);
  return language === 'ar' ? `${day} ${name} ${year}هـ` : `${day} ${name} ${year} AH`;
}

/** The four-month window needed for a full lunar year. */
export const ZAKAT_ANNUAL_REVIEW_DAYS = 354;

