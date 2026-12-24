const OPENSTAX = 'https://openstax.org/books/anatomy-and-physiology-2e/pages/';

export const SOURCES = {
  cardiac: { cite: 'OpenStax Anatomy and Physiology 2e, 19.4: Cardiac physiology', url: OPENSTAX + '19-4-cardiac-physiology' },
  flow: { cite: 'OpenStax Anatomy and Physiology 2e, 20.4: Blood flow by organ', url: OPENSTAX + '20-4-homeostatic-regulation-of-the-vascular-system' },
  heart: { cite: 'OpenStax Anatomy and Physiology 2e, 19.1: Heart anatomy', url: OPENSTAX + '19-1-heart-anatomy' },
  breathing: { cite: 'OpenStax Anatomy and Physiology 2e, 22.3: Breathing', url: OPENSTAX + '22-3-the-process-of-breathing' },
  alveoli: { cite: 'Ochs et al, 2004, in BioNumbers: Alveoli in the lungs', url: 'https://bionumbers.hms.harvard.edu/bionumber.aspx?id=101476' },
  stomach: { cite: 'OpenStax Anatomy and Physiology 2e, 23.4: The stomach', url: OPENSTAX + '23-4-the-stomach' },
  intestines: { cite: 'OpenStax Anatomy and Physiology 2e, 23.5: The intestines', url: OPENSTAX + '23-5-the-small-and-large-intestines' },
  liver: { cite: 'OpenStax Anatomy and Physiology 2e, 23.6: Liver, pancreas, gallbladder', url: OPENSTAX + '23-6-accessory-organs-in-digestion-the-liver-pancreas-and-gallbladder' },
  pancreas: { cite: 'OpenStax Anatomy and Physiology 2e, 17.9: The endocrine pancreas', url: OPENSTAX + '17-9-the-endocrine-pancreas' },
  glucoseA: { cite: 'Blood sugar after meals in healthy adults, study 1', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10973852' },
  glycogen: { cite: 'NCBI Bookshelf: Glycogen, the stored sugar', url: 'https://www.ncbi.nlm.nih.gov/books/NBK539802/' },
  urine: { cite: 'OpenStax Anatomy and Physiology 2e, 25.5: How urine forms', url: OPENSTAX + '25-5-physiology-of-urine-formation' },
  kidneys: { cite: 'NIDDK: Your kidneys and how they work', url: 'https://www.niddk.nih.gov/health-information/kidney-disease/kidneys-how-they-work' },
  bladder: { cite: 'OpenStax Anatomy and Physiology 2e, 25.2: Bladder and urine transport', url: OPENSTAX + '25-2-gross-anatomy-of-urine-transport' },
  caffeine: { cite: 'StatPearls: Caffeine', url: 'https://www.statpearls.com/kb/viewarticle/18756' },
  caffeineRange: { cite: 'NCBI Bookshelf: Caffeine in the body', url: 'https://www.ncbi.nlm.nih.gov/books/NBK223808/' },
  fluAlarm: { cite: 'Eccles, 2005: Where cold and flu symptoms come from', url: 'https://pubmed.ncbi.nlm.nih.gov/16253889/' },
  caffeineSleep: { cite: 'Drake et al, 2013: Caffeine 0, 3 or 6 hours before bed', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3805807/' },
  sleepPressure: { cite: 'Borbély et al: The two-process model of sleep', url: 'https://pubmed.ncbi.nlm.nih.gov/26762182/' },
  fluSpread: { cite: 'CDC: How flu spreads', url: 'https://www.cdc.gov/flu/spread/index.html' },
  fluSymptoms: { cite: 'CDC: Flu signs and symptoms', url: 'https://www.cdc.gov/flu/signs-symptoms/index.html' },
  fluModel: { cite: 'Baccam et al, 2006: The virus model this game runs on', url: 'https://journals.asm.org/doi/10.1128/jvi.01623-05' },
  fluImmunity: { cite: 'OpenStax Anatomy and Physiology 2e, 21.3: T cells and memory', url: OPENSTAX + '21-3-the-adaptive-immune-response-t-lymphocytes-and-their-functional-types' },
  drink: { cite: 'NIAAA: What counts as one standard drink', url: 'https://www.niaaa.nih.gov/alcohols-effects-health/overview-alcohol-consumption/what-standard-drink' },
  alcoholRate: { cite: 'Jones, 2010: How fast blood alcohol falls', url: 'https://pubmed.ncbi.nlm.nih.gov/20304569/' },
  alcoholWater: { cite: 'Jones, 2011: Alcohol in the body, and the water it spreads into', url: 'https://pubmed.ncbi.nlm.nih.gov/26231237/' },
  alcoholPeak: { cite: 'Mitchell et al, 2014: Blood alcohol after beer, wine or spirits', url: 'https://pubmed.ncbi.nlm.nih.gov/24655007/' },
  alcoholHeart: { cite: 'Tasnim et al, 2020 (Cochrane): Alcohol, blood pressure and heart rate', url: 'https://pubmed.ncbi.nlm.nih.gov/32609894/' },
  alcoholSkin: { cite: 'Yoda et al, 2005: Alcohol, skin blood flow and body temperature', url: 'https://pubmed.ncbi.nlm.nih.gov/16377461/' },
  alcoholUrine: { cite: 'Hobson and Maughan, 2010: How much extra urine a beer makes', url: 'https://pubmed.ncbi.nlm.nih.gov/20497950/' },
  alcoholSleep: { cite: 'Ebrahim et al, 2013: Alcohol and normal sleep', url: 'https://pubmed.ncbi.nlm.nih.gov/23347102/' },
  alcoholCaffeine: { cite: 'Marczinski and Fillmore, 2014: Caffeine with alcohol', url: 'https://pubmed.ncbi.nlm.nih.gov/25293549/' },
} as const;

export type SourceId = keyof typeof SOURCES;
export const SOURCE_IDS = Object.keys(SOURCES) as SourceId[];

