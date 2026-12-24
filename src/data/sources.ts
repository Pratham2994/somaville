const OPENSTAX = 'https://openstax.org/books/anatomy-and-physiology-2e/pages/';

export const SOURCES = {
  cardiac: { cite: 'OpenStax Anatomy and Physiology 2e, 19.4: Cardiac physiology', url: OPENSTAX + '19-4-cardiac-physiology' },
  flow: { cite: 'OpenStax Anatomy and Physiology 2e, 20.4: Blood flow by organ', url: OPENSTAX + '20-4-homeostatic-regulation-of-the-vascular-system' },
  stomach: { cite: 'OpenStax Anatomy and Physiology 2e, 23.4: The stomach', url: OPENSTAX + '23-4-the-stomach' },
  glucoseA: { cite: 'Blood sugar after meals in healthy adults, study 1', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10973852' },
  caffeine: { cite: 'StatPearls: Caffeine', url: 'https://www.statpearls.com/kb/viewarticle/18756' },
  caffeineRange: { cite: 'NCBI Bookshelf: Caffeine in the body', url: 'https://www.ncbi.nlm.nih.gov/books/NBK223808/' },
  fatMeal: { cite: 'Fat in a meal, the stomach and blood sugar, 1989', url: 'https://pubmed.ncbi.nlm.nih.gov/2650735/' },
  fluAlarm: { cite: 'Eccles, 2005: Where cold and flu symptoms come from', url: 'https://pubmed.ncbi.nlm.nih.gov/16253889/' },
  caffeineSleep: { cite: 'Drake et al, 2013: Caffeine 0, 3 or 6 hours before bed', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3805807/' },
  sleepPressure: { cite: 'Borbély et al: The two-process model of sleep', url: 'https://pubmed.ncbi.nlm.nih.gov/26762182/' },
  awake: { cite: 'Dawson and Reid, 1997, in NIOSH training: Tiredness and alcohol', url: 'https://archive.cdc.gov/www_cdc_gov/niosh/emres/longhourstraining/impaired.html' },
  fluSpread: { cite: 'CDC: How flu spreads', url: 'https://www.cdc.gov/flu/spread/index.html' },
  fluShot: { cite: 'CDC: Key facts about flu vaccines', url: 'https://www.cdc.gov/flu/vaccines/keyfacts.html' },
} as const;

export type SourceId = keyof typeof SOURCES;
