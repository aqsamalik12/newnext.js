export const PROJECT_CATEGORY_URDU: Record<string, string> = {
  'housing society': 'ہاؤسنگ سوسائٹی',
  'modern home': 'ماڈرن ڈیزائن ہوم',
  'modern design': 'ماڈرن ڈیزائن ہوم',
  'modern style & designer homes': 'ماڈرن اسٹائل اینڈ ڈیزائنر ہومز',
  'classical home': 'کلاسیکل ہومز',
  'classical homes': 'کلاسیکل ہومز',
  'commercial': 'کمرشل پلازہ',
  'modern farmhouse': 'ماڈرن فارم ہاؤس',
  'classical farmhouse': 'کلاسیکل فارم ہاؤس',
  'village house': 'ولیج ہوم',
  'village home': 'ولیج ہوم',
  'farm': 'ایگریکلچرل فارم ہاؤس',
  'agricultural farmhouse': 'ایگریکلچرل فارم ہاؤس',
  'small villa': 'سمال ولا',
  'aluminum & glass': 'ایلومینیم اینڈ گلاس',
};

export function getCategoryUrduName(category: string): string {
  const key = (category || '').trim().toLowerCase();
  if (PROJECT_CATEGORY_URDU[key]) return PROJECT_CATEGORY_URDU[key];
  if (key.includes('modern')) return 'ماڈرن اسٹائل اینڈ ڈیزائنر ہومز';
  if (key.includes('housing')) return 'ہاؤسنگ سوسائٹی';
  if (key.includes('classic')) return 'کلاسیکل ہومز';
  if (key.includes('farm')) return 'فارم ہاؤس';
  if (key.includes('village')) return 'ولیج ہوم';
  if (key.includes('commercial')) return 'کمرشل پلازہ';
  if (key.includes('villa')) return 'سمال ولا';
  if (key.includes('aluminum') || key.includes('glass')) return 'ایلومینیم اینڈ گلاس';
  return 'اسٹیل فیبریکیشن پروجیکٹ';
}

export interface FabricationItemCardInfo {
  id: string;
  title: string;
  urdu: string;
  description: string;
  shopItemQuery: string;
  matchKeywords: string[];
  iconKey: 'gate' | 'entrance' | 'balcony' | 'stair' | 'duct' | 'grill' | 'door' | 'window';
}

export const FABRICATION_ITEM_CARDS: FabricationItemCardInfo[] = [
  {
    id: 'main-gate',
    title: 'Main Gate',
    urdu: 'مین گیٹ',
    description: 'Strong and decorative CNC laser-cut main gates.',
    shopItemQuery: 'Front Gates',
    matchKeywords: ['main gate', 'front gate', 'gate'],
    iconKey: 'gate',
  },
  {
    id: 'front-elevation-entrance',
    title: 'Front Elevation Entrance',
    urdu: 'فرنٹ ایلیویشن انٹرنس',
    description: 'Entry doors and entrance steel structures.',
    shopItemQuery: 'Doors',
    matchKeywords: ['door', 'entrance', 'pivot'],
    iconKey: 'entrance',
  },
  {
    id: 'decorative-balcony-railings',
    title: 'Decorative Balcony Railings',
    urdu: 'بالکونی ریلنگز',
    description: 'Architectural and safety balcony & terrace railings.',
    shopItemQuery: 'Balcony Railing',
    matchKeywords: ['balcony', 'railing'],
    iconKey: 'balcony',
  },
  {
    id: 'indoor-stair-structure',
    title: 'Indoor Stair Structure',
    urdu: 'انڈور سیڑھی ڈھانچہ',
    description: 'Floating and spiral staircase frames & stair railings.',
    shopItemQuery: 'Stair Railing',
    matchKeywords: ['stair', 'spiral'],
    iconKey: 'stair',
  },
  {
    id: 'pipe-duct-cover',
    title: 'Pipe Duct Cover',
    urdu: 'پائپ ڈکٹ کور',
    description: 'Heavy-duty architectural louvers and pipe duct covers.',
    shopItemQuery: 'Grills',
    matchKeywords: ['duct', 'louver', 'pipe', 'grill'],
    iconKey: 'duct',
  },
  {
    id: 'boundary-wall-grills',
    title: 'Boundary Wall Grills',
    urdu: 'باؤنڈری وال گرلز',
    description: 'Perimeter security boundary wall grills and spikes.',
    shopItemQuery: 'Boundary Wall Grills',
    matchKeywords: ['boundary', 'wall grill', 'fence'],
    iconKey: 'grill',
  },
  {
    id: 'window-grills',
    title: 'Window Safety Grills',
    urdu: 'ونڈو سیفٹی گرلز',
    description: 'Modern laser-cut and wrought iron window security grills.',
    shopItemQuery: 'Windows',
    matchKeywords: ['window', 'grill'],
    iconKey: 'window',
  },
];

export interface MaterialSpecTier {
  id: string;
  title: string;
  urdu: string;
  gauge: string;
  finishing: string;
  referenceRatePerSqFt: number;
  badge: string;
}

export const MATERIAL_SPEC_TIERS: MaterialSpecTier[] = [
  {
    id: 'ms-16g-powder',
    title: '16 Gauge Mild Steel (MS) + Powder Coat',
    urdu: '16 گیج مائلڈ اسٹیل + پاؤڈر کوٹ',
    gauge: '16-Gauge MS',
    finishing: 'Electrostatic Powder Coat',
    referenceRatePerSqFt: 1250,
    badge: 'Standard Value',
  },
  {
    id: 'ms-14g-cnc-epoxy',
    title: '14 Gauge Heavy MS + CNC Laser & Epoxy',
    urdu: '14 گیج ہیوی اسٹیل + سی این سی لیزر و ایپوکسی',
    gauge: '14-Gauge Heavy MS',
    finishing: 'CNC Laser + Zinc Epoxy Primer',
    referenceRatePerSqFt: 1450,
    badge: 'Most Popular',
  },
  {
    id: 'ss-304-gold-mirror',
    title: '304 Grade Stainless Steel (Gold / Mirror)',
    urdu: '304 گریڈ اسٹینلیس اسٹیل (گولڈ / مرر)',
    gauge: '16-Gauge SS 304',
    finishing: 'PVD Gold / Mirror Polish',
    referenceRatePerSqFt: 2350,
    badge: 'Luxury Finish',
  },
  {
    id: 'wrought-iron-royal',
    title: 'Solid Wrought Iron + Rust-Proof Royal Coat',
    urdu: 'سالڈ راٹ آئرن + رسٹ پروف رائل کوٹ',
    gauge: 'Solid Forged Bar',
    finishing: 'Rust-Proof Royal Enamel Coat',
    referenceRatePerSqFt: 1850,
    badge: 'Heritage Grade',
  },
];
