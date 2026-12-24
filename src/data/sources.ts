const OPENSTAX = 'https://openstax.org/books/anatomy-and-physiology-2e/pages/';

export const SOURCES = {
  cardiac: { cite: 'OpenStax Anatomy and Physiology 2e, 19.4: Cardiac physiology', url: OPENSTAX + '19-4-cardiac-physiology' },
  flow: { cite: 'OpenStax Anatomy and Physiology 2e, 20.4: Blood flow by organ', url: OPENSTAX + '20-4-homeostatic-regulation-of-the-vascular-system' },
  heart: { cite: 'OpenStax Anatomy and Physiology 2e, 19.1: Heart anatomy', url: OPENSTAX + '19-1-heart-anatomy' },
  redCells: { cite: 'OpenStax Anatomy and Physiology 2e, 18.3: Red blood cells', url: OPENSTAX + '18-3-erythrocytes' },
  whiteCells: { cite: 'OpenStax Anatomy and Physiology 2e, 18.4: White blood cells', url: OPENSTAX + '18-4-leukocytes-and-platelets' },
  tCells: { cite: 'OpenStax Anatomy and Physiology 2e, 21.3: T cells', url: OPENSTAX + '21-3-the-adaptive-immune-response-t-lymphocytes-and-their-functional-types' },
  cells: { cite: 'Sender, Fuchs and Milo, 2016: Human and bacteria cell counts', url: 'https://journals.plos.org/plosbiology/article?id=10.1371/journal.pbio.1002533' },
  breathing: { cite: 'OpenStax Anatomy and Physiology 2e, 22.3: Breathing', url: OPENSTAX + '22-3-the-process-of-breathing' },
  alveoli: { cite: 'Ochs et al, 2004, in BioNumbers: Alveoli in the lungs', url: 'https://bionumbers.hms.harvard.edu/bionumber.aspx?id=101476' },
  stomach: { cite: 'OpenStax Anatomy and Physiology 2e, 23.4: The stomach', url: OPENSTAX + '23-4-the-stomach' },
  intestines: { cite: 'OpenStax Anatomy and Physiology 2e, 23.5: The intestines', url: OPENSTAX + '23-5-the-small-and-large-intestines' },
  gutArea: { cite: 'Helander and Fändriks, 2014: Surface area of the gut', url: 'https://pubmed.ncbi.nlm.nih.gov/24694282/' },
  liver: { cite: 'OpenStax Anatomy and Physiology 2e, 23.6: Liver, pancreas, gallbladder', url: OPENSTAX + '23-6-accessory-organs-in-digestion-the-liver-pancreas-and-gallbladder' },
  pancreas: { cite: 'OpenStax Anatomy and Physiology 2e, 17.9: The endocrine pancreas', url: OPENSTAX + '17-9-the-endocrine-pancreas' },
  glucoseA: { cite: 'Blood sugar after meals in healthy adults, study 1', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10973852' },
  glucoseB: { cite: 'Blood sugar after meals in healthy adults, study 2', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11097821' },
  glycogen: { cite: 'NCBI Bookshelf: Glycogen, the stored sugar', url: 'https://www.ncbi.nlm.nih.gov/books/NBK539802/' },
  urine: { cite: 'OpenStax Anatomy and Physiology 2e, 25.5: How urine forms', url: OPENSTAX + '25-5-physiology-of-urine-formation' },
  kidneys: { cite: 'NIDDK: Your kidneys and how they work', url: 'https://www.niddk.nih.gov/health-information/kidney-disease/kidneys-how-they-work' },
  bladder: { cite: 'OpenStax Anatomy and Physiology 2e, 25.2: Bladder and urine transport', url: OPENSTAX + '25-2-gross-anatomy-of-urine-transport' },
  neurons: { cite: 'Azevedo et al, 2009: Counting the cells of the human brain', url: 'https://pubmed.ncbi.nlm.nih.gov/19226510/' },
  caffeine: { cite: 'StatPearls: Caffeine', url: 'https://www.statpearls.com/kb/viewarticle/18756' },
  caffeineSleep: { cite: 'Drake et al, 2013: Caffeine 0, 3 or 6 hours before bed', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3805807/' },
  sleepPressure: { cite: 'Borbély et al: The two-process model of sleep', url: 'https://pubmed.ncbi.nlm.nih.gov/26762182/' },
  awake: { cite: 'Dawson and Reid, 1997, in NIOSH training: Tiredness and alcohol', url: 'https://archive.cdc.gov/www_cdc_gov/niosh/emres/longhourstraining/impaired.html' },
  brainWaste: { cite: 'Xie et al, 2013: Sleep and waste clearing in mouse brains', url: 'https://pubmed.ncbi.nlm.nih.gov/24136970/' },
  light: { cite: 'Gooley et al, 2011: Room light and melatonin', url: 'https://academic.oup.com/jcem/article/96/3/E463/2833657' },
  muscle: { cite: 'OpenStax Anatomy and Physiology 2e, 10.3: How muscles contract', url: OPENSTAX + '10-3-muscle-fiber-contraction-and-relaxation' },
  fluSpread: { cite: 'CDC: How flu spreads', url: 'https://www.cdc.gov/flu/spread/index.html' },
  fluSymptoms: { cite: 'CDC: Flu signs and symptoms', url: 'https://www.cdc.gov/flu/signs-symptoms/index.html' },
  fluShot: { cite: 'CDC: Key facts about flu vaccines', url: 'https://www.cdc.gov/flu/vaccines/keyfacts.html' },
  fever: { cite: 'Heart rate and fever', url: 'https://pubmed.ncbi.nlm.nih.gov/2424378/' },
  fluModel: { cite: 'Baccam et al, 2006: The virus model this game runs on', url: 'https://journals.asm.org/doi/10.1128/jvi.01623-05' },
} as const;

export type SourceId = keyof typeof SOURCES;
export const SOURCE_IDS = Object.keys(SOURCES) as SourceId[];

export interface Fact {
  text: string;
  source: SourceId;
}
