export const STANDARD_MORPHOLOGY_TEMPLATES = {
  'RBC Morphology': [
    'Normocytic normochromic red cells with normal morphology.',
    'Microcytic hypochromic red blood cells with mild to moderate anisopoikilocytosis.',
    'Macrocytic RBCs with occasional ovalocytes and target cells.',
    'Dimorphic red cell picture with both normocytic and microcytic populations.'
  ],
  'WBC Morphology': [
    'Total and differential counts are within normal limits. Normal mature morphology.',
    'Neutrophilic leukocytosis with mild toxic granulation.',
    'Lymphocytosis with reactive morphology.',
    'Leukopenia with normal cell morphology. No immature or atypical cells seen.'
  ],
  'Platelet Morphology': [
    'Adequate in number on smear examination. Normal morphology and clump formation.',
    'Reduced on smear (Thrombocytopenia). Platelet morphology appears normal.',
    'Abundant in number (Thrombocytosis) with normal granularity and clump formation.',
    'Giant platelets seen occasionally.'
  ]
};

export const WIDAL_DEFAULT_ANTIGENS = [
  'S TYPHI "O"',
  'S TYPHI "H"',
  'S PARATYPHI "AH"',
  'S PARATYPHI "BH"'
];

export const WIDAL_SLIDE_DILUTIONS = ['1/20', '1/40', '1/80', '1/160', '1/320'];
export const WIDAL_TUBE_DILUTIONS = ['1:30', '1:60', '1:120', '1:240', '1:480'];

export const WIDAL_SLIDE_GRID = {
  'S TYPHI "O"': { '1/20': '+', '1/40': '+', '1/80': '+', '1/160': '-', '1/320': '-' },
  'S TYPHI "H"': { '1/20': '+', '1/40': '+', '1/80': '+', '1/160': '-', '1/320': '-' },
  'S PARATYPHI "AH"': { '1/20': '+', '1/40': '+', '1/80': '-', '1/160': '-', '1/320': '-' },
  'S PARATYPHI "BH"': { '1/20': '+', '1/40': '+', '1/80': '-', '1/160': '-', '1/320': '-' }
};

export const WIDAL_TUBE_GRID = {
  'S TYPHI "O"': { '1:30': '+', '1:60': '+', '1:120': '+', '1:240': '-', '1:480': '-' },
  'S TYPHI "H"': { '1:30': '+', '1:60': '+', '1:120': '+', '1:240': '-', '1:480': '-' },
  'S PARATYPHI "AH"': { '1:30': '+', '1:60': '+', '1:120': '-', '1:240': '-', '1:480': '-' },
  'S PARATYPHI "BH"': { '1:30': '+', '1:60': '+', '1:120': '-', '1:240': '-', '1:480': '-' }
};

export const getWidalDilutions = (testName = '') => {
  return String(testName).toLowerCase().includes('tube') ? WIDAL_TUBE_DILUTIONS : WIDAL_SLIDE_DILUTIONS;
};

export const getWidalDefaultGrid = (testName = '') => {
  return String(testName).toLowerCase().includes('tube') ? WIDAL_TUBE_GRID : WIDAL_SLIDE_GRID;
};

export const getWidalNote = (testName = '') => {
  const isTube = String(testName).toLowerCase().includes('tube');
  const cutoff = isTube ? '1:120' : '1:80';
  return `Antibody titre of ${cutoff} or higher suggests infection. A marked rise in the titre to one serotype to (above ${cutoff}) or paired sample collected at 5 to 7 days interval is regarded as diagnostically significant. However persons who have received TAB vaccine may show high titre of antibodies to each of the salmonellae.`;
};

export const getWidalGridFromParams = (paramVals, testName = '') => {
  const fallback = getWidalDefaultGrid(testName);
  if (!paramVals) return fallback;
  if (paramVals['widal_matrix_json']) {
    try {
      const parsed = typeof paramVals['widal_matrix_json'] === 'string'
        ? JSON.parse(paramVals['widal_matrix_json'])
        : paramVals['widal_matrix_json'];
      if (parsed && typeof parsed === 'object') return parsed;
    } catch (e) {}
  }
  return fallback;
};
