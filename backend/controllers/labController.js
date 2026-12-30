const mongoose = require('mongoose');
const LabRequest = require('../models/LabRequest');
const LabTest = require('../models/LabTest');
const LabTestCategory = require('../models/LabTestCategory');
const LabProfile = require('../models/LabProfile');
const LabSignatory = require('../models/LabSignatory');
const LabAssistantProfile = require('../models/LabAssistantProfile');
const DiagnosisTemplate = require('../models/DiagnosisTemplate');
const User = require('../models/User');
const Patient = require('../models/Patient');
const Visit = require('../models/Visit');
const PatientHistory = require('../models/PatientHistory');
const Consultation = require('../models/Consultation');
const LabBill = require('../models/LabBill');
const Billing = require('../models/Billing');
const LabPackage = require('../models/LabPackage');
const IpdAdmission = require('../models/IpdAdmission');
const Hospital = require('../models/Hospital');
const {
  DIAGNOSIS_CATEGORY_NAME,
  DIAGNOSIS_SYSTEM_KEY,
  DIAGNOSIS_TESTS,
  ensureSystemCategoryForHospital,
  ensureDiagnosisTestForHospital
} = require('../seeds/seedDiagnosisCategory');
const generateUhid = require('../utils/generateUhid');
const { isSamePatientName, normalizePatientName } = require('../utils/patientUtils');
const { v2: cloudinary } = require('cloudinary');

cloudinary.config({
  cloudinary_url: process.env.CLOUDINARY_URL || 'cloudinary://772968243941522:hnOybQ01s3e3AfYAmm3fBjF2TPk@df3dcum5n',
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME || 'df3dcum5n',
  api_key: process.env.CLOUDINARY_API_KEY || '772968243941522',
  api_secret: process.env.CLOUDINARY_API_SECRET || 'hnOybQ01s3e3AfYAmm3fBjF2TPk'
});

const STATUS_FLOW = [
  'assigned',
  'on_the_way_to_patient',
  'sample_collected',
  'on_the_way_to_lab',
  'sample_submitted',
  'testing_in_progress',
  'report_ready',
  'delivered'
];

const SAMPLE_FLOW = [
  'Not Collected',
  'Home Sample Assigned',
  'On The Way To Patient',
  'Sample Collected',
  'On The Way To Lab',
  'Sample Submitted',
  'Closed'
];

const REPORT_FLOW = ['Pending', 'In Progress', 'Ready', 'Delivered', 'Closed'];

const sampleToLegacyStatus = {
  'Not Collected': 'pending',
  'Home Sample Assigned': 'assigned',
  'On The Way To Patient': 'on_the_way_to_patient',
  'Sample Collected': 'sample_collected',
  'On The Way To Lab': 'on_the_way_to_lab',
  'Sample Submitted': 'sample_submitted',
  Closed: 'completed'
};

const resolveTargetHospitalId = (req) => {
  const role = String(req.user?.role || '').toLowerCase();
  if (['admin', 'superadmin', 'lab_admin', 'labadmin'].includes(role)) {
    const overrideId = req.query?.hospitalId || req.body?.hospitalId || req.headers?.['x-hospital-id'];
    if (overrideId && mongoose.Types.ObjectId.isValid(overrideId)) {
      return overrideId;
    }
  }
  return req.user?.hospitalId || null;
};

const tenantQuery = (req, extra = {}) => {
  const hid = resolveTargetHospitalId(req);
  return hid ? { ...extra, hospitalId: hid } : extra;
};

const combineAnd = (...clauses) => {
  const active = clauses.filter((clause) => clause && Object.keys(clause).length);
  if (active.length === 0) return {};
  if (active.length === 1) return active[0];
  return { $and: active };
};

const testMasterReadQuery = (req, extra = {}) => {
  const hid = resolveTargetHospitalId(req);
  return hid
    ? combineAnd(
      { $or: [{ hospitalId: hid }, { hospitalId: null }, { hospitalId: { $exists: false } }] },
      extra
    )
    : extra;
};

const hospitalReadScope = (hospitalId) => (
  hospitalId
    ? { $or: [{ hospitalId }, { hospitalId: null }, { hospitalId: { $exists: false } }] }
    : {}
);

const normalizeKey = (value) => String(value || '').trim().toLowerCase();
const DEFAULT_TAX_PERCENTAGE = 0;
const escapeRegex = (value) => String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const calculateBilling = ({ baseAmount, basePrice, taxPercentage = DEFAULT_TAX_PERCENTAGE }) => {
  const base = Number(baseAmount ?? basePrice) || 0;
  const taxRate = Number(taxPercentage) || DEFAULT_TAX_PERCENTAGE;
  const taxAmount = Number(((base * taxRate) / 100).toFixed(2));
  const computedTotal = Number((base + taxAmount).toFixed(2));
  return {
    baseAmount: base,
    taxPercentage: taxRate,
    taxAmount,
    totalAmount: computedTotal,
    isManualTotal: false
  };
};

const calculateTestBilling = (labTest) => calculateBilling({
  basePrice: labTest?.basePrice || 0,
  taxPercentage: labTest?.taxPercentage ?? DEFAULT_TAX_PERCENTAGE
});

const findTestByTitle = (req, title) => LabTest.findOne(testMasterReadQuery(req, {
  $or: [
    { testKey: normalizeKey(title) },
    { title: { $regex: `^${escapeRegex(title)}$`, $options: 'i' } },
    { test: { $regex: `^${escapeRegex(title)}$`, $options: 'i' } }
  ]
}));

const findDiagnosisTestForRequest = async (req, request) => {
  const requestTests = request?.tests || [];
  if (!Array.isArray(requestTests) || requestTests.length === 0) return null;

  const testMasters = await LabTest.find(testMasterReadQuery(req, {
    $or: [
      { testKey: { $in: requestTests.map(normalizeKey) } },
      { title: { $in: requestTests } },
      { test: { $in: requestTests } }
    ]
  })).select('category categoryKey testKey title test');

  return testMasters.find((test) => normalizeKey(test.category) === normalizeKey(DIAGNOSIS_CATEGORY_NAME)) || null;
};

const ensureCategory = async (req, name) => {
  const trimmed = String(name || '').trim();
  if (!trimmed) return null;
  const targetHid = resolveTargetHospitalId(req);
  return LabTestCategory.findOneAndUpdate(
    tenantQuery(req, { nameKey: normalizeKey(trimmed) }),
    { $setOnInsert: { hospitalId: targetHid, name: trimmed, nameKey: normalizeKey(trimmed), status: 'Active' } },
    { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }
  );
};

const provisionedHospitals = new Set();

// Make sure the current hospital always has the system "Diagnosis" category and the
// predefined diagnosis test names configured, plus global standard lab test templates if not yet in DB.
const provisionStandardTemplatesForHospital = async (req) => {
  try {
    const hospitalId = resolveTargetHospitalId(req);

    await ensureSystemCategoryForHospital(hospitalId);
    for (const testName of DIAGNOSIS_TESTS) {
      await ensureDiagnosisTestForHospital(hospitalId, testName);
    }

    // Only ensure global baseline standard tests once globally if DB has no global tests
    if (!provisionedHospitals.has('global_seeded') && Array.isArray(standardTests) && standardTests.length > 0) {
      const globalCount = await LabTest.countDocuments({
        $or: [{ hospitalId: null }, { hospitalId: { $exists: false } }]
      });

      if (globalCount === 0) {
        const toInsert = standardTests.map(t => {
          const key = normalizeKey(t.title || t.test);
          return {
            hospitalId: null,
            category: t.category || 'LAB',
            categoryKey: normalizeKey(t.category || 'LAB'),
            department: t.department || 'BIOCHEMISTRY',
            test: t.test || t.title,
            testKey: key,
            title: t.title || t.test,
            description: t.description || '',
            notes: t.notes || '',
            interpretation: t.interpretation || '',
            basePrice: Number(t.basePrice) || 0,
            taxPercentage: Number(t.taxPercentage) || 0,
            totalAmount: Number(t.basePrice) || 0,
            sampleType: t.sampleType || 'Blood',
            turnaroundTime: t.turnaroundTime || 'Same Day',
            isManualTotal: false,
            parameters: t.parameters || [],
            status: 'Active'
          };
        });

        await LabTest.insertMany(toInsert, { ordered: false }).catch(err => {
          console.warn('Standard global tests insertion notice:', err.message);
        });
      }
      provisionedHospitals.add('global_seeded');
    }

    if (!provisionedHospitals.has('urine_cs_seeded')) {
      const antibioticsList = [
        'AMOXYCLAV (AMC)', 'AMIKACIN (AK)', 'AMPICILLIN (AMP)', 'AMPICILLIN / SULBACTUM ( A/S)',
        'AZITHROMYCIN (AZM)', 'AZTREONAM (AT)', 'BACITRACIN (B)', 'CEFADROXIL (CFR)',
        'CEFAZOLIN (CZ)', 'CEFEPIME (CPM)', 'CEFOPERAZONE (CPZ)', 'CEFUROXIME (CXM)',
        'CEPHALOTHIN (CEP)', 'CHLORAMPHENICOL (C)', 'CIPROFLOXACIN (CIP)', 'CLINDAMYCIN (CD)',
        'CO - TRIMOXAZOLE (COT)', 'DOXYCYCLINE HYDROCHORIDE (DO)', 'ERTRAPENEM (ETP)', 'ERYTHROMYCIN (E)',
        'FAROPENEM (FAR)', 'GENTAMICIN (GEN)', 'IMIPENEM (IPM)', 'LEVOFLOXACIN (LE)',
        'LINEZOLIN (LZ)', 'MEROPENEM (MRP)', 'METHICILLIN (MET)', 'MOXIFLOXACIN (MO)',
        'MUPIROCIN (MUP)', 'NALIDIXIC ACID (NA)', 'NETILLIN (NET)', 'NITROFURANTOIN (NIT)',
        'NORFLOXACIN (NX)', 'OFLOXACIN (OF)', 'PIPERACILLIN /TAZOBACTAM (PIT)', 'RIFAMPICIN (RIF)',
        'TEICOPLANIN (TEI)', 'TETRACYCLINE (TE)', 'VANCOMYCIN (VA)'
      ];
      const urineCsHtml = `<div style="font-family: inherit; font-size: 13px; color: #1e293b;">
<div style="text-align:center; font-weight:700; font-size:15px; letter-spacing:0.04em;">MICROBIOLOGY</div>
<div style="text-align:center; font-weight:700; font-size:13px; margin-bottom:10px;">Culture and Sensitivity</div>
<p>Sterile after 48 Hours. Incubation at 37&deg;C.</p>
<p>Date of Sample Collection: <br/>Date of Reporting: </p>
<p>Sample Type: <br/>Organism Isolated: <br/>Colony Count: &lt;count&gt; Cfu/ml.</p>
<table style="width:100%; border-collapse:collapse; margin-top:8px;">
<thead>
<tr>
<th style="border:1px solid #cbd5e1; padding:6px 8px; text-align:left; width:60px;">S. No.</th>
<th style="border:1px solid #cbd5e1; padding:6px 8px; text-align:left;">Antibiotic</th>
<th style="border:1px solid #cbd5e1; padding:6px 8px; text-align:left; width:180px;">Sensitivity</th>
</tr>
</thead>
<tbody>
${antibioticsList.map((a, i) => `<tr><td style="border:1px solid #cbd5e1; padding:5px 8px;">${i + 1}</td><td style="border:1px solid #cbd5e1; padding:5px 8px;">${a}</td><td style="border:1px solid #cbd5e1; padding:5px 8px;"></td></tr>`).join('\n')}
</tbody>
</table>
</div>`;

      const existingUrineCs = await LabTest.findOne({
        categoryKey: 'lab',
        $or: [
          { testKey: 'urine c/s' },
          { title: /^urine c\/s$/i },
          { test: /^urine c\/s$/i }
        ]
      });

      if (!existingUrineCs) {
        await LabTest.create({
          hospitalId: null,
          category: 'LAB',
          categoryKey: 'lab',
          test: 'Urine c/s',
          testKey: 'urine c/s',
          title: 'Urine c/s',
          description: 'Microbiological urine culture, colony count, organism identification, and 39-antibiotic sensitivity testing.',
          interpretation: urineCsHtml,
          notes: urineCsHtml,
          basePrice: 600,
          taxPercentage: 0,
          totalAmount: 600,
          isManualTotal: false,
          parameters: [
            { name: 'Incubation Status', displayName: 'Incubation Status', referenceRange: 'Sterile after 48 Hours. Incubation at 37°C.', unit: '', fieldType: 'Text', gender: 'Both', valueOptions: ['Sterile after 48 Hours. Incubation at 37°C.', 'Sterile after 24 Hours. Incubation at 37°C.', 'Growth Seen after 24 Hours.', 'Growth Seen after 48 Hours.'].map(v => ({ value: v, isAbnormal: v.startsWith('Growth') })) },
            { name: 'Date of Sample Collection', displayName: 'Date of Sample Collection', referenceRange: '', unit: '', fieldType: 'Text', gender: 'Both', valueOptions: [] },
            { name: 'Date of Reporting', displayName: 'Date of Reporting', referenceRange: '', unit: '', fieldType: 'Text', gender: 'Both', valueOptions: [] },
            { name: 'Sample Type', displayName: 'Sample Type', referenceRange: 'Urine', unit: '', fieldType: 'Select', gender: 'Both', valueOptions: ['Midstream Clean-Catch Urine', 'Urine', 'Catheterized Urine', 'Suprapubic Aspirate Urine'].map(v => ({ value: v, isAbnormal: false })) },
            { name: 'Organism Isolated', displayName: 'Organism Isolated', referenceRange: 'No Growth / Sterile', unit: '', fieldType: 'Text', gender: 'Both', valueOptions: ['No Growth', 'Sterile', 'Escherichia coli', 'Klebsiella pneumoniae', 'Pseudomonas aeruginosa', 'Proteus mirabilis', 'Enterococcus faecalis', 'Staphylococcus aureus', 'Staphylococcus saprophyticus', 'Acinetobacter baumannii', 'Candida albicans'].map(v => ({ value: v, isAbnormal: v !== 'No Growth' && v !== 'Sterile' })) },
            { name: 'Colony Count', displayName: 'Colony Count', referenceRange: '<count> Cfu/ml.', unit: 'Cfu/ml', fieldType: 'Text', gender: 'Both', valueOptions: ['No Growth', '< 10^3 Cfu/ml', '10^4 - 10^5 Cfu/ml', '> 10^5 Cfu/ml'].map(v => ({ value: v, isAbnormal: v.includes('10^5') })) },
            ...antibioticsList.map((abx, idx) => ({
              name: `${idx + 1}. ${abx}`,
              displayName: `${idx + 1}. ${abx}`,
              referenceRange: 'Sensitive',
              unit: '',
              fieldType: 'Select',
              gender: 'Both',
              valueOptions: ['Sensitive', 'Resistant', 'Intermediate', 'Moderate Sensitive', 'Not Tested', '—'].map(v => ({ value: v, isAbnormal: v === 'Resistant' }))
            }))
          ],
          status: 'Active'
        }).catch(err => console.warn('Urine c/s seed notice:', err.message));
      } else if (!existingUrineCs.interpretation || !String(existingUrineCs.interpretation).includes('<table')) {
        await LabTest.updateOne(
          { _id: existingUrineCs._id },
          { $set: { interpretation: urineCsHtml, notes: urineCsHtml } }
        ).catch(() => { });
      }
      provisionedHospitals.add('urine_cs_seeded');
    }

    if (!provisionedHospitals.has('tb_gold_seeded')) {
      const existingTbGold = await LabTest.findOne({
        categoryKey: 'lab',
        $or: [
          { testKey: 'tb gold, interferon gamma release assay' },
          { testKey: 'tb gold' },
          { title: /tb gold/i },
          { test: /tb gold/i }
        ]
      });

      if (!existingTbGold) {
        await LabTest.create({
          hospitalId: null,
          category: 'LAB',
          categoryKey: 'lab',
          test: 'TB Gold',
          testKey: 'tb gold',
          title: 'TB Gold',
          description: 'Interferon Gamma Release Assay (IGRA) for detection of Mycobacterium tuberculosis infection.',
          interpretation: '',
          notes: '',
          basePrice: 2200,
          taxPercentage: 0,
          totalAmount: 2200,
          isManualTotal: false,
          parameters: [
            { name: 'Gamma Interferon, Antigen tube', displayName: 'Gamma Interferon, Antigen tube', referenceRange: '', unit: 'IU/mL', fieldType: 'Number', gender: 'Both', valueOptions: [] },
            { name: 'Gamma Interferon, Nil tube', displayName: 'Gamma Interferon, Nil tube', referenceRange: '< 8.0', unit: 'IU/mL', fieldType: 'Number', gender: 'Both', valueOptions: [] },
            {
              name: 'Final Result',
              displayName: 'Final Result',
              referenceRange: 'Negative',
              unit: '',
              fieldType: 'Select',
              gender: 'Both',
              valueOptions: [
                { value: 'Negative', isAbnormal: false },
                { value: 'Borderline Negative', isAbnormal: false },
                { value: 'Positive', isAbnormal: true },
                { value: 'Strong Positive', isAbnormal: true },
                { value: 'Indeterminate', isAbnormal: true }
              ]
            }
          ],
          status: 'Active'
        }).catch(err => console.warn('TB GOLD seed notice:', err.message));
      } else if (existingTbGold.interpretation || existingTbGold.notes) {
        await LabTest.updateOne(
          { _id: existingTbGold._id },
          { $set: { interpretation: '', notes: '' } }
        ).catch(() => { });
      }
      provisionedHospitals.add('tb_gold_seeded');
    }

    if (!provisionedHospitals.has('troponin_t_seeded')) {
      const existingTroponinT = await LabTest.findOne({
        categoryKey: 'lab',
        $or: [
          { testKey: 'troponin t' },
          { title: /^troponin t$/i },
          { test: /^troponin t$/i }
        ]
      }).select('_id');

      if (!existingTroponinT) {
        const tropComments = `Comments :\nTroponin T is only released following damage to the myocardial cells. In normal person test is negative.\nTroponin T first start to be released in to the blood 2 to 8 hour after myocardial damage has occurred, though some time it start later.\nTest has a diagnostic window that extends from 2 hour to 14 days. In a negative test if myocardial infarction is still suspected a repeat test at appropriate intervals is advised.`;
        await LabTest.create({
          hospitalId: null,
          category: 'LAB',
          categoryKey: 'lab',
          test: 'Troponin T',
          testKey: 'troponin t',
          title: 'Troponin T',
          description: 'HAEMATOLOGY - TROPONIN T (TROP T)',
          interpretation: tropComments,
          notes: tropComments,
          basePrice: 800,
          taxPercentage: 0,
          totalAmount: 800,
          isManualTotal: false,
          parameters: [
            {
              name: 'TROPONIN T (TROP T)',
              displayName: 'TROPONIN T (TROP T)',
              description: 'Method: Card',
              referenceRange: 'NEGATIVE',
              unit: '',
              fieldType: 'Select',
              gender: 'Both',
              valueOptions: [
                { value: 'NEGATIVE', isAbnormal: false },
                { value: 'POSITIVE', isAbnormal: true },
                { value: 'WEAK POSITIVE', isAbnormal: true },
                { value: 'INVALID', isAbnormal: true }
              ]
            }
          ],
          status: 'Active'
        }).catch(err => console.warn('Troponin T seed notice:', err.message));
      }
      provisionedHospitals.add('troponin_t_seeded');
    }

    if (!provisionedHospitals.has('blood_cs_seeded')) {
      const existingBloodCs = await LabTest.findOne({
        categoryKey: 'lab',
        $or: [
          { testKey: 'blood c/s' },
          { title: /^blood c\/s$/i },
          { test: /^blood c\/s$/i }
        ]
      }).select('_id');

      if (!existingBloodCs) {
        const antibioticsList = [
          'AMOXYCLAV (AMC)', 'AMIKACIN (AK)', 'AMPICILLIN (AMP)', 'AMPICILLIN / SULBACTUM ( A/S)',
          'AZITHROMYCIN (AZM)', 'AZTREONAM (AT)', 'BACITRACIN (B)', 'CEFADROXIL (CFR)',
          'CEFAZOLIN (CZ)', 'CEFEPIME (CPM)', 'CEFOPERAZONE (CPZ)', 'CEFUROXIME (CXM)',
          'CEPHALOTHIN (CEP)', 'CHLORAMPHENICOL (C)', 'CIPROFLOXACIN (CIP)', 'CLINDAMYCIN (CD)',
          'CO - TRIMOXAZOLE (COT)', 'DOXYCYCLINE HYDROCHORIDE (DO)', 'ERTRAPENEM (ETP)', 'ERYTHROMYCIN (E)',
          'FAROPENEM (FAR)', 'GENTAMICIN (GEN)', 'IMIPENEM (IPM)', 'LEVOFLOXACIN (LE)',
          'LINEZOLIN (LZ)', 'MEROPENEM (MRP)', 'METHICILLIN (MET)', 'MOXIFLOXACIN (MO)',
          'MUPIROCIN (MUP)', 'NALIDIXIC ACID (NA)', 'NETILLIN (NET)', 'NITROFURANTOIN (NIT)',
          'NORFLOXACIN (NX)', 'OFLOXACIN (OF)', 'PIPERACILLIN /TAZOBACTAM (PIT)', 'RIFAMPICIN (RIF)',
          'TEICOPLANIN (TEI)', 'TETRACYCLINE (TE)', 'VANCOMYCIN (VA)'
        ];
        const bloodCsHtml = `<div style="font-family: inherit; font-size: 13px; color: #1e293b;">
<div style="text-align:center; font-weight:700; font-size:15px; letter-spacing:0.04em;">MICROBIOLOGY</div>
<div style="text-align:center; font-weight:700; font-size:13px; margin-bottom:10px;">Culture and Sensitivity</div>
<p>Sterile after 48 Hours. Incubation at 37&deg;C.</p>
<p>Date of Sample Collection: <br/>Date of Reporting: </p>
<p>Sample Type: <br/>Organism Isolated: <br/>Colony Count: &lt;count&gt; Cfu/ml.</p>
<table style="width:100%; border-collapse:collapse; margin-top:8px;">
<thead>
<tr>
<th style="border:1px solid #cbd5e1; padding:6px 8px; text-align:left; width:60px;">S. No.</th>
<th style="border:1px solid #cbd5e1; padding:6px 8px; text-align:left;">Antibiotic</th>
<th style="border:1px solid #cbd5e1; padding:6px 8px; text-align:left; width:180px;">Sensitivity</th>
</tr>
</thead>
<tbody>
${antibioticsList.map((a, i) => `<tr><td style="border:1px solid #cbd5e1; padding:5px 8px;">${i + 1}</td><td style="border:1px solid #cbd5e1; padding:5px 8px;">${a}</td><td style="border:1px solid #cbd5e1; padding:5px 8px;"></td></tr>`).join('\n')}
</tbody>
</table>
</div>`;
        await LabTest.create({
          hospitalId: null,
          category: 'LAB',
          categoryKey: 'lab',
          test: 'Blood c/s',
          testKey: 'blood c/s',
          title: 'Blood c/s',
          description: 'Microbiological blood culture, organism identification, colony count, and 39-antibiotic sensitivity testing.',
          interpretation: bloodCsHtml,
          notes: bloodCsHtml,
          basePrice: 850,
          taxPercentage: 0,
          totalAmount: 850,
          isManualTotal: false,
          parameters: [
            { name: 'Incubation Status', displayName: 'Incubation Status', referenceRange: 'Sterile after 48 Hours. Incubation at 37°C.', unit: '', fieldType: 'Text', gender: 'Both', valueOptions: ['Sterile after 48 Hours. Incubation at 37°C.', 'Sterile after 24 Hours. Incubation at 37°C.', 'Growth Seen after 24 Hours.', 'Growth Seen after 48 Hours.'].map(v => ({ value: v, isAbnormal: v.startsWith('Growth') })) },
            { name: 'Date of Sample Collection', displayName: 'Date of Sample Collection', referenceRange: '', unit: '', fieldType: 'Text', gender: 'Both', valueOptions: [] },
            { name: 'Date of Reporting', displayName: 'Date of Reporting', referenceRange: '', unit: '', fieldType: 'Text', gender: 'Both', valueOptions: [] },
            { name: 'Sample Type', displayName: 'Sample Type', referenceRange: 'Blood', unit: '', fieldType: 'Select', gender: 'Both', valueOptions: ['Venous Blood', 'Aerobic Blood Culture Bottle', 'Anaerobic Blood Culture Bottle', 'Blood'].map(v => ({ value: v, isAbnormal: false })) },
            { name: 'Organism Isolated', displayName: 'Organism Isolated', referenceRange: 'No Growth / Sterile', unit: '', fieldType: 'Text', gender: 'Both', valueOptions: ['No Growth', 'Sterile', 'Staphylococcus aureus', 'Methicillin-Resistant Staphylococcus aureus (MRSA)', 'Escherichia coli', 'Klebsiella pneumoniae', 'Pseudomonas aeruginosa', 'Salmonella typhi', 'Acinetobacter baumannii', 'Enterococcus faecalis', 'Streptococcus pneumoniae', 'Candida albicans'].map(v => ({ value: v, isAbnormal: v !== 'No Growth' && v !== 'Sterile' })) },
            { name: 'Colony Count', displayName: 'Colony Count', referenceRange: '<count> Cfu/ml.', unit: 'Cfu/ml', fieldType: 'Text', gender: 'Both', valueOptions: ['No Growth', '< 10^3 Cfu/ml', '10^4 - 10^5 Cfu/ml', '> 10^5 Cfu/ml'].map(v => ({ value: v, isAbnormal: v.includes('10^5') })) },
            ...antibioticsList.map((abx, idx) => ({
              name: `${idx + 1}. ${abx}`,
              displayName: `${idx + 1}. ${abx}`,
              referenceRange: 'Sensitive',
              unit: '',
              fieldType: 'Select',
              gender: 'Both',
              valueOptions: ['Sensitive', 'Resistant', 'Intermediate', 'Moderate Sensitive', 'Not Tested', '—'].map(v => ({ value: v, isAbnormal: v === 'Resistant' }))
            }))
          ],
          status: 'Active'
        }).catch(err => console.warn('Blood c/s seed notice:', err.message));
      }
      provisionedHospitals.add('blood_cs_seeded');
    }

    if (!provisionedHospitals.has('crp_seeded')) {
      const existingCrp = await LabTest.findOne({
        categoryKey: 'lab',
        $or: [
          { testKey: 'crp' },
          { title: /^crp$/i },
          { test: /^crp$/i }
        ]
      }).select('_id');

      if (!existingCrp) {
        const crpInterpretation = `Interpretation
- Produced in the liver and migrates in Y region, where it can produce a small pseudo paraprotein.
- A marker of systemic inflammation
- High Sensitivity CRP (hs CRP) assay may indicate cardiovascular risk
- Seasonal variations with highest levels in winter.

Note:
1. CRP is an acute phase reactant which is used in inflammatory disorders for monitoring course and effect of therapy.
2. It is most useful as an indicator of activity in Rheumatoid arthritis, Rheumatic fever, tissue injury or necrosis and infections
3. As compared to ESR, CRP shows an earlier rise in inflammatory disorders which begins in 4-6 hrs, the intensity of the rise being higher than ESR and the recovery being earlier than ESR.
4. Unlike ESR, CRP levels are not influenced by hematologic conditions like Anemia, Polycythemia etc.`;
        await LabTest.create({
          hospitalId: null,
          category: 'LAB',
          categoryKey: 'lab',
          test: 'CRP',
          testKey: 'crp',
          title: 'CRP',
          description: 'Quantitative determination of C-Reactive Protein (CRP) in serum.',
          interpretation: crpInterpretation,
          notes: crpInterpretation,
          basePrice: 400,
          taxPercentage: 0,
          totalAmount: 400,
          isManualTotal: false,
          parameters: [
            {
              name: 'C-Reactive Protein, CRP (Quantitative)',
              displayName: 'C-Reactive Protein, CRP (Quantitative)',
              referenceRange: '< 6 mg/L',
              unit: 'mg/L',
              fieldType: 'Number',
              gender: 'Both',
              valueOptions: []
            }
          ],
          status: 'Active'
        }).catch(err => console.warn('CRP seed notice:', err.message));
      }
      provisionedHospitals.add('crp_seeded');
    }

    if (!provisionedHospitals.has('mountoux_seeded')) {
      const existingMountoux = await LabTest.findOne({
        categoryKey: 'lab',
        $or: [
          { testKey: 'mountoux' },
          { testKey: 'montoux' },
          { title: /^m[ou]ntoux$/i },
          { test: /^m[ou]ntoux$/i }
        ]
      }).select('_id');

      if (!existingMountoux) {
        const mountouxInterpretation = `INTERPRETATION :\nPOSITIVE   : Induration more than 10 mm.\nDOUGHTFULL : Induration of 05 - 09 mm\nNEGATIVE   : Induration less than 05 mm`;
        await LabTest.create({
          hospitalId: null,
          category: 'LAB',
          categoryKey: 'lab',
          test: 'MOUNTOUX',
          testKey: 'mountoux',
          title: 'MOUNTOUX',
          description: 'MICROBIOLOGY - *MONTOUX* (Tuberculin Skin Test)',
          interpretation: mountouxInterpretation,
          notes: mountouxInterpretation,
          basePrice: 200,
          taxPercentage: 0,
          totalAmount: 200,
          isManualTotal: false,
          parameters: [
            {
              name: 'INDURATION',
              displayName: 'INDURATION',
              referenceRange: '5-10 MM',
              unit: 'MM',
              fieldType: 'Number',
              gender: 'Both',
              valueOptions: []
            },
            {
              name: 'ERYTHEMA',
              displayName: 'ERYTHEMA',
              referenceRange: '5-10 MM',
              unit: 'MM',
              fieldType: 'Number',
              gender: 'Both',
              valueOptions: []
            },
            {
              name: 'RESULT',
              displayName: 'RESULT',
              referenceRange: 'NEGATIVE',
              unit: '',
              fieldType: 'Select',
              gender: 'Both',
              valueOptions: [
                { value: 'NEGATIVE', isAbnormal: false },
                { value: 'POSITIVE', isAbnormal: true },
                { value: 'DOUBTFUL', isAbnormal: true }
              ]
            }
          ],
          status: 'Active'
        }).catch(err => console.warn('MOUNTOUX seed notice:', err.message));
      }
      provisionedHospitals.add('mountoux_seeded');
    }

    if (!provisionedHospitals.has('esr_westergren_seeded')) {
      const existingEsr = await LabTest.findOne({
        categoryKey: 'lab',
        $or: [
          { testKey: 'e.s.r. (westergren method)' },
          { title: /^e\.s\.r\.\s*\(westergren method\)$/i },
          { test: /^e\.s\.r\.\s*\(westergren method\)$/i }
        ]
      }).select('_id');

      if (!existingEsr) {
        const esrNote = `Reference Sedimentation rate (mm in 1 hour 20(+&-3 degree C)\nMen                     Women\n17-50 yr   10 or<       17 - 50yr   12 or<\n51-60 yr   12 or<       51-60 yr    19 or<\n61-70 yr   14 or<       61-70yr     20 or<\n>70 yr     30 or<       >70 yr      35 or<`;
        await LabTest.create({
          hospitalId: null,
          category: 'LAB',
          categoryKey: 'lab',
          test: 'E.S.R. (Westergren Method)',
          testKey: 'e.s.r. (westergren method)',
          title: 'E.S.R. (Westergren Method)',
          description: 'Erythrocyte Sedimentation Rate (Westergren Method).',
          interpretation: esrNote,
          notes: esrNote,
          basePrice: 150,
          taxPercentage: 0,
          totalAmount: 150,
          isManualTotal: false,
          parameters: [
            {
              name: 'E.S.R. (Westergren Method)',
              displayName: 'E.S.R. (Westergren Method)',
              referenceRange: '0-10',
              unit: 'mm',
              fieldType: 'Number',
              gender: 'Both',
              valueOptions: []
            }
          ],
          status: 'Active'
        }).catch(err => console.warn('ESR Westergren seed notice:', err.message));
      }
      provisionedHospitals.add('esr_westergren_seeded');
    }

    if (!provisionedHospitals.has('cbc_seeded')) {
      const existingCbc = await LabTest.findOne({
        categoryKey: 'lab',
        $or: [
          { testKey: 'cbc' },
          { title: /^cbc$/i },
          { test: /^cbc$/i }
        ]
      }).select('_id');

      if (!existingCbc) {
        await LabTest.create({
          hospitalId: null,
          category: 'LAB',
          categoryKey: 'lab',
          test: 'CBC',
          testKey: 'cbc',
          title: 'CBC',
          description: 'HAEMATOLOGY - Complete Blood Count (CBC).',
          interpretation: '',
          notes: '',
          basePrice: 300,
          taxPercentage: 0,
          totalAmount: 300,
          isManualTotal: false,
          parameters: [
            { name: 'HAEMOGLOBIN', displayName: 'HAEMOGLOBIN', referenceRange: '11 - 16', unit: 'gm%', fieldType: 'Number', gender: 'Both', valueOptions: [] },
            { name: 'TOTAL LEUCOCYTE COUNT', displayName: 'TOTAL LEUCOCYTE COUNT', referenceRange: '4000 - 10000', unit: '/Cu mm', fieldType: 'Number', gender: 'Both', valueOptions: [] },
            { name: 'Neutrophils', displayName: 'Neutrophils', referenceRange: '40-75', unit: '%', fieldType: 'Number', gender: 'Both', valueOptions: [] },
            { name: 'Lymphocytes', displayName: 'Lymphocytes', referenceRange: '20-40', unit: '%', fieldType: 'Number', gender: 'Both', valueOptions: [] },
            { name: 'Eosinophils', displayName: 'Eosinophils', referenceRange: '01-06', unit: '%', fieldType: 'Number', gender: 'Both', valueOptions: [] },
            { name: 'Monocytes', displayName: 'Monocytes', referenceRange: '02-08', unit: '%', fieldType: 'Number', gender: 'Both', valueOptions: [] },
            { name: 'Basophils', displayName: 'Basophils', referenceRange: '0-1', unit: '%', fieldType: 'Number', gender: 'Both', valueOptions: [] },
            { name: 'TOTAL R.B.C. COUNT', displayName: 'TOTAL R.B.C. COUNT', referenceRange: '3.80 - 5.00', unit: 'Million/cu m', fieldType: 'Number', gender: 'Both', valueOptions: [] },
            { name: 'PLATELET COUNT', displayName: 'PLATELET COUNT', referenceRange: '1.50 - 4.50', unit: 'lac/cu mm', fieldType: 'Number', gender: 'Both', valueOptions: [] },
            { name: 'P.C.V/ Haematocrit Value', displayName: 'P.C.V/ Haematocrit Value', referenceRange: '30 - 45', unit: '%', fieldType: 'Number', gender: 'Both', valueOptions: [] },
            { name: 'M C V', displayName: 'M C V', referenceRange: '70 - 100', unit: 'fL', fieldType: 'Number', gender: 'Both', valueOptions: [] },
            { name: 'M C H', displayName: 'M C H', referenceRange: '24 - 32', unit: 'Pg', fieldType: 'Number', gender: 'Both', valueOptions: [] },
            { name: 'M C H C', displayName: 'M C H C', referenceRange: '33 - 37', unit: 'g/dl', fieldType: 'Number', gender: 'Both', valueOptions: [] }
          ],
          status: 'Active'
        }).catch(err => console.warn('CBC seed notice:', err.message));
      }
      provisionedHospitals.add('cbc_seeded');
    }

    if (!provisionedHospitals.has('urine_examination_seeded')) {
      const existingUrineExam = await LabTest.findOne({
        categoryKey: 'lab',
        $or: [
          { testKey: 'urine examination' },
          { title: /^urine examination$/i },
          { test: /^urine examination$/i }
        ]
      }).select('_id');

      if (!existingUrineExam) {
        await LabTest.create({
          hospitalId: null,
          category: 'LAB',
          categoryKey: 'lab',
          test: 'URINE EXAMINATION',
          testKey: 'urine examination',
          title: 'URINE EXAMINATION',
          description: 'URINE EXAMINATION REPORT — Physical, Biochemical, and Microscopic Examination.',
          interpretation: '',
          notes: '',
          basePrice: 150,
          taxPercentage: 0,
          totalAmount: 150,
          isManualTotal: false,
          parameters: [
            { group: 'PHYSICAL EXAMINATION', name: 'Volume', displayName: 'Volume', referenceRange: '', unit: 'ML', fieldType: 'Text', gender: 'Both', valueOptions: [] },
            { group: 'PHYSICAL EXAMINATION', name: 'Colour', displayName: 'Colour', referenceRange: '', unit: '', fieldType: 'Text', gender: 'Both', valueOptions: [{ value: 'YELLOW', isAbnormal: false }, { value: 'PALE YELLOW', isAbnormal: false }, { value: 'STRAW', isAbnormal: false }, { value: 'CLEAR', isAbnormal: false }, { value: 'AMBER', isAbnormal: true }, { value: 'RED', isAbnormal: true }] },
            { group: 'PHYSICAL EXAMINATION', name: 'Appearance', displayName: 'Appearance', referenceRange: 'Clear', unit: '', fieldType: 'Text', gender: 'Both', valueOptions: [{ value: 'CLEAR', isAbnormal: false }, { value: 'SLIGHTLY TURBID', isAbnormal: true }, { value: 'TURBID', isAbnormal: true }, { value: 'HAZY', isAbnormal: true }] },
            { group: 'BIOCHEMICAL EXAMINATION', name: 'PH', displayName: 'PH', referenceRange: '', unit: '', fieldType: 'Number', gender: 'Both', valueOptions: [] },
            { group: 'BIOCHEMICAL EXAMINATION', name: 'Specific Gravity', displayName: 'Specific Gravity', referenceRange: '1.005 -1.030', unit: '', fieldType: 'Number', gender: 'Both', valueOptions: [] },
            { group: 'BIOCHEMICAL EXAMINATION', name: 'Blood', displayName: 'Blood', referenceRange: '', unit: '', fieldType: 'Select', gender: 'Both', valueOptions: [{ value: 'NIL', isAbnormal: false }, { value: 'TRACE', isAbnormal: true }, { value: '+', isAbnormal: true }, { value: '++', isAbnormal: true }, { value: '+++', isAbnormal: true }] },
            { group: 'BIOCHEMICAL EXAMINATION', name: 'Sugar', displayName: 'Sugar', referenceRange: 'NIL', unit: '', fieldType: 'Select', gender: 'Both', valueOptions: [{ value: 'NIL', isAbnormal: false }, { value: 'TRACE', isAbnormal: true }, { value: '+', isAbnormal: true }, { value: '++', isAbnormal: true }, { value: '+++', isAbnormal: true }, { value: '++++', isAbnormal: true }] },
            { group: 'BIOCHEMICAL EXAMINATION', name: 'Albumin', displayName: 'Albumin', referenceRange: 'NIL', unit: '', fieldType: 'Select', gender: 'Both', valueOptions: [{ value: 'NIL', isAbnormal: false }, { value: 'TRACE', isAbnormal: true }, { value: '+', isAbnormal: true }, { value: '++', isAbnormal: true }, { value: '+++', isAbnormal: true }, { value: '++++', isAbnormal: true }] },
            { group: 'MICROSCOPIC EXAMINATION', name: 'Pus Cells', displayName: 'Pus Cells', referenceRange: '0 - 5', unit: '/H.P.F.', fieldType: 'Text', gender: 'Both', valueOptions: [] },
            { group: 'MICROSCOPIC EXAMINATION', name: 'Epithelial Cells', displayName: 'Epithelial Cells', referenceRange: '0 - 5', unit: '/H.P.F.', fieldType: 'Text', gender: 'Both', valueOptions: [] },
            { group: 'MICROSCOPIC EXAMINATION', name: 'Red Blood Cells', displayName: 'Red Blood Cells', referenceRange: 'NIL', unit: '/H.P.F.', fieldType: 'Text', gender: 'Both', valueOptions: [] },
            { group: 'MICROSCOPIC EXAMINATION', name: 'Crystals', displayName: 'Crystals', referenceRange: 'NIL', unit: '', fieldType: 'Text', gender: 'Both', valueOptions: [{ value: 'NIL', isAbnormal: false }] },
            { group: 'MICROSCOPIC EXAMINATION', name: 'Casts', displayName: 'Casts', referenceRange: 'NIL', unit: '', fieldType: 'Text', gender: 'Both', valueOptions: [{ value: 'NIL', isAbnormal: false }] },
            { group: 'MICROSCOPIC EXAMINATION', name: 'Bacteria', displayName: 'Bacteria', referenceRange: 'NIL', unit: '', fieldType: 'Text', gender: 'Both', valueOptions: [{ value: 'NIL', isAbnormal: false }] },
            { group: 'MICROSCOPIC EXAMINATION', name: 'Other', displayName: 'Other', referenceRange: '', unit: '', fieldType: 'Text', gender: 'Both', valueOptions: [{ value: 'NIL', isAbnormal: false }] }
          ],
          status: 'Active'
        }).catch(err => console.warn('Urine Examination seed notice:', err.message));
      }
      provisionedHospitals.add('urine_examination_seeded');
    }

    if (!provisionedHospitals.has('prothrombin_time_seeded')) {
      const existingPt = await LabTest.findOne({
        categoryKey: 'lab',
        $or: [
          { testKey: 'prothrombin time' },
          { title: /^prothrombin time$/i },
          { test: /^prothrombin time$/i }
        ]
      }).select('_id');

      if (!existingPt) {
        const ptInterpretation = `NOTE:\n1. INR is the parameter of choice in monitoring adequacy of oral anticoagulant therapy. Appropriate therapeutic range varies with disease and treatment intensity.\n2. Prolonged INR suggests potential bleeding disorder/bleeding complications.\n3. Results should be clinically correlated.\n4. Test conducted on Citrated plasma.\n\nRecommended Therapeutic range for Oral Anticoagulant therapy\nINR 2.0-3.0\n* Treatment of Venous thrombosis and pulmonary embolism\n* Prophylaxis of Venous thrombosis (High risk surgery)\n* Prevention of systemic embolism in tissue heart valves, AMI, Valvular heart disease & Atrial fibrillation\n* Bileaflet mechanical valve in aortic position.\n\nINR 2.5-3.5 :\n* Mechanical prosthetic valves\n* Systemic recurrent emboli\n\nComments: Prothrombin time measures the extrinsic coagulation pathway which consists of activated factor VII (VIIa), Tissue factor and proteins of the common pathway (Factors X, V, II & Fibrinogen). This assay is used to control long term oral anticoagulant therapy, evaluation of liver function & to evaluate coagulation disorders specially factors involved in the extrinsic pathway like factors V, VII, X, Prothrombin & Fibrinogen.`;
        await LabTest.create({
          hospitalId: null,
          category: 'LAB',
          categoryKey: 'lab',
          test: 'PROTHROMBIN TIME',
          testKey: 'prothrombin time',
          title: 'PROTHROMBIN TIME',
          description: 'Coagulation assay — Prothrombin Time (PT) & International Normalized Ratio (INR).',
          interpretation: ptInterpretation,
          notes: ptInterpretation,
          basePrice: 300,
          taxPercentage: 0,
          totalAmount: 300,
          isManualTotal: false,
          parameters: [
            { group: 'PROTHROMBIN TIME', name: 'On Patients Blood', displayName: 'On Patients Blood', referenceRange: '11.0 - 16.0', unit: 'Seconds', fieldType: 'Number', gender: 'Both', valueOptions: [] },
            { group: 'PROTHROMBIN TIME', name: 'Prothrombin Control', displayName: 'Prothrombin Control', referenceRange: '', unit: '', fieldType: 'Number', gender: 'Both', valueOptions: [] },
            { group: 'PROTHROMBIN TIME', name: 'International Normalized Ratio (INR)', displayName: 'International Normalized Ratio (INR)', referenceRange: '', unit: '', fieldType: 'Number', gender: 'Both', valueOptions: [] }
          ],
          status: 'Active'
        }).catch(err => console.warn('Prothrombin Time seed notice:', err.message));
      }
      provisionedHospitals.add('prothrombin_time_seeded');
    }

    if (!provisionedHospitals.has('hiv_hbsag_seeded')) {
      const existingHiv12 = await LabTest.findOne({
        categoryKey: 'lab',
        $or: [{ testKey: 'hiv 1 & 2' }, { title: /^hiv\s*1\s*&\s*2$/i }, { test: /^hiv\s*1\s*&\s*2$/i }]
      }).select('_id');

      if (!existingHiv12) {
        const hivInterp = `COMMENTS: Non reactive results indicate that antibodies to HIV I/II have not been detected in the sample. This implies either non exposure to HIV I/II or that the individual might be in the Window Period, that is, prior to the development of detectable level of Antibodies. Therefore, a non-reactive result does not exclude the possibility of a persisting HIV infection. Reactive samples must be confirmed by using HIV Western Blot as some degree of cross reactivity for HIV antibodies has been noted with certain other naturally occurring antibodies and also antibodies formed in response to other bacterial and viral infections, and in certain autoimmune disorders. Post test counseling will be done by the concerned referring doctor. The sensitivity and specificity of this test has been determined by National HIV Reference Centers of Govt. of India and WHO collaborating center, using various other test panels.\nADVICE:- HIV should be confirmed by ELISA method`;
        await LabTest.create({
          hospitalId: null,
          category: 'LAB',
          categoryKey: 'lab',
          test: 'HIV 1 & 2',
          testKey: 'hiv 1 & 2',
          title: 'HIV 1 & 2',
          description: 'SEROLOGY - HIV 1 & 2 screening test.',
          interpretation: hivInterp,
          notes: hivInterp,
          basePrice: 350,
          taxPercentage: 0,
          totalAmount: 350,
          isManualTotal: false,
          parameters: [
            {
              group: 'SEROLOGY',
              name: 'HIV 1 & 2',
              displayName: 'HIV 1 & 2',
              referenceRange: 'NON REACTIVE',
              unit: '',
              fieldType: 'Select',
              gender: 'Both',
              valueOptions: [
                { value: 'NON REACTIVE', isAbnormal: false },
                { value: 'REACTIVE', isAbnormal: true },
                { value: 'INDETERMINATE', isAbnormal: true }
              ]
            }
          ],
          status: 'Active'
        }).catch(err => console.warn('HIV 1 & 2 seed notice:', err.message));
      }

      const existingHbsagExact = await LabTest.findOne({
        categoryKey: 'lab',
        $or: [{ testKey: 'hbsag' }, { title: /^hbsag$/i }, { test: /^hbsag$/i }]
      }).select('_id');

      if (!existingHbsagExact) {
        const hbsagInterp = `NORMAL RANGE : NEGATIVE  : < 0.90\n               EQUIVOCAL : 0.90-1.10\n               POSITIVE  : >1.10\n\nCOMMENT:\nThis assay detects the first serological marker of Hepatitis B as early as 4-16 weeks after exposure.\nIt persists during acute illness and disappears 12-20 week after onset of symptoms.\nThe titres during the period of viral replication and is frequently associated with infectivity.\nPersistence of HBsAg for more than 6 months indicates development of carrier state or chronic liver disease.\n\nMETHOD: CLIA.`;
        await LabTest.create({
          hospitalId: null,
          category: 'LAB',
          categoryKey: 'lab',
          test: 'HBSAG',
          testKey: 'hbsag',
          title: 'HBSAG',
          description: 'SEROLOGY - Hepatitis B Surface Antigen (HBsAg) CLIA.',
          interpretation: hbsagInterp,
          notes: hbsagInterp,
          basePrice: 350,
          taxPercentage: 0,
          totalAmount: 350,
          isManualTotal: false,
          parameters: [
            {
              group: 'SEROLOGY',
              name: 'HBSAG',
              displayName: 'HBSAG',
              referenceRange: 'NEGATIVE (< 0.90)',
              unit: 'AI',
              fieldType: 'Select',
              gender: 'Both',
              valueOptions: [
                { value: 'NEGATIVE', isAbnormal: false },
                { value: 'EQUIVOCAL', isAbnormal: true },
                { value: 'POSITIVE', isAbnormal: true }
              ]
            }
          ],
          status: 'Active'
        }).catch(err => console.warn('HBSAG seed notice:', err.message));
      }

      provisionedHospitals.add('hiv_hbsag_seeded');
    }

    if (!provisionedHospitals.has('tft_seeded')) {
      const tftInterp = `NORMAL RANGE:\nPremature babies (TSH is measured 3-4 days after birth): Between 0.8 to 6.9 uIU/mL.\nNormal newborn infants (TSH measured 4 days after birth): Between 1.3 to 16 uIU/mL.\nBabies (1-11months): 0.9 to 7.7 uIU/mL.\nKids (1 year till the onset of puberty): 0.6 to 5.5 uIU/mL.\nADULT : 0.21-4.2 uIU/mL.\n\nTSH(Thyroid stimulating hormone: Thyrotropin) is a hormone secreted by the anterior pituitary. It is a recommended initial test for the screening and diagnosis of hyperthyroidism and hypothyroidism. It is especially useful in early or subclinical hypothyroidism before the patient develops clinical findings, goiter, or abnormalities of other thyroid tests.\n\nThyroxine, (Total T4 Assay) Is a hormone secreted by the thyroid gland which is predominantly bound to carrier proteins, (99%). it is used in the diagnosis of hyperthyroidism when it is increased. It is found decreased in hypothyroidism and hypoproteinemia. Its values are not affected by nonthyroidal iodine.\n\nTriiodothyronine (Total T3 Assay) Is a hormone produced by the thyroid gland (20%) and also from the peripheral deiodination mechanism which converts T4 to T3. As T3 is physiologically more active it plays an important part in maintaining euthyroidism. It is used in T3 thyrotoxicosis, monitoring the course of hyperthyroidism.\n\nMethod : Chemiluminescence Immuno Assays.`;
      const existingTft = await LabTest.findOne({
        categoryKey: 'lab',
        $or: [
          { testKey: 'thyroid function test (tft)' },
          { title: /^thyroid function test \(tft\)$/i },
          { test: /^thyroid function test \(tft\)$/i }
        ]
      }).select('_id');

      if (!existingTft) {
        await LabTest.create({
          hospitalId: null,
          category: 'LAB',
          categoryKey: 'lab',
          test: 'THYROID FUNCTION TEST (TFT)',
          testKey: 'thyroid function test (tft)',
          title: 'THYROID FUNCTION TEST (TFT)',
          description: 'HORMONE - Thyroid Function Test (T3, T4, TSH).',
          interpretation: tftInterp,
          notes: tftInterp,
          basePrice: 550,
          taxPercentage: 0,
          totalAmount: 550,
          isManualTotal: false,
          parameters: [
            { group: 'HORMONE', name: 'Triiodothyronine (T3)', displayName: 'Triiodothyronine (T3)', referenceRange: '0.69-2.15', unit: 'ng/ml', fieldType: 'Number', gender: 'Both', valueOptions: [] },
            { group: 'HORMONE', name: 'Thyroxine (T4)', displayName: 'Thyroxine (T4)', referenceRange: '5.2-12.7', unit: 'ug/dl', fieldType: 'Number', gender: 'Both', valueOptions: [] },
            { group: 'HORMONE', name: 'THYROID STIMULATING HORMONE [TSH.]', displayName: 'THYROID STIMULATING HORMONE [TSH.]', referenceRange: '0.3-4.5', unit: 'uIU/mL.', fieldType: 'Number', gender: 'Both', valueOptions: [] }
          ],
          status: 'Active'
        }).catch(err => console.warn('TFT seed notice:', err.message));
      }
      provisionedHospitals.add('tft_seeded');
    }

    if (!provisionedHospitals.has('vdrl_seeded')) {
      const vdrlInterp = 'The Venereal Disease Research Laboratory (VDRL) test is a blood test that screens for syphilis, a sexually transmitted infection (STI). The VDRL test measures antibodies produced by the body in response to the bacteria that causes syphilis.';
      const existingVdrl = await LabTest.findOne({
        categoryKey: 'lab',
        $or: [
          { testKey: 'vdrl' },
          { title: /^vdrl$/i },
          { test: /^vdrl$/i }
        ]
      }).select('_id');

      if (!existingVdrl) {
        await LabTest.create({
          hospitalId: null,
          category: 'LAB',
          categoryKey: 'lab',
          test: 'VDRL',
          testKey: 'vdrl',
          title: 'VDRL',
          description: 'SEROLOGY - Venereal Disease Research Laboratory (VDRL) test.',
          interpretation: vdrlInterp,
          notes: vdrlInterp,
          basePrice: 200,
          taxPercentage: 0,
          totalAmount: 200,
          isManualTotal: false,
          parameters: [
            {
              group: 'SEROLOGY',
              name: 'VDRL',
              displayName: 'VDRL',
              referenceRange: 'NEGATIVE',
              unit: '',
              fieldType: 'Select',
              gender: 'Both',
              valueOptions: [
                { value: 'NEGATIVE', isAbnormal: false },
                { value: 'POSITIVE', isAbnormal: true },
                { value: 'REACTIVE', isAbnormal: true },
                { value: 'WEAKLY REACTIVE', isAbnormal: true }
              ]
            }
          ],
          status: 'Active'
        }).catch(err => console.warn('VDRL seed notice:', err.message));
      }
      provisionedHospitals.add('vdrl_seeded');
    }

    if (!provisionedHospitals.has('vitamin_b12_seeded')) {
      const b12Interp = `Vitamin B12 and folate are critical to normal DNA synthesis, which in turn affects erythrocyte maturation.\nVitamin B12 is also necessary for myelin sheath formation and maintenance. Pernicious anemia is a macrocytic anemia caused by vitamin B12 deficiency that is due to lack of intrinsic factor. Low vitamin B12 intake, gastrectomy, diseases of small intestine, malabsorption and trans-cobalamine deficiency can also cause vitamin B12 deficiency.\n\nMETHOD : CLIA`;
      const existingB12 = await LabTest.findOne({
        categoryKey: 'lab',
        $or: [
          { testKey: 'serum vitamin b 12' },
          { testKey: 'vitamin b12' },
          { title: /^(serum\s+)?vitamin\s*b\s*12$/i },
          { test: /^(serum\s+)?vitamin\s*b\s*12$/i }
        ]
      }).select('_id');

      if (!existingB12) {
        await LabTest.create({
          hospitalId: null,
          category: 'LAB',
          categoryKey: 'lab',
          test: 'SERUM VITAMIN B 12',
          testKey: 'serum vitamin b 12',
          title: 'SERUM VITAMIN B 12',
          description: 'HORMONE - Serum Vitamin B12 (CLIA).',
          interpretation: b12Interp,
          notes: b12Interp,
          basePrice: 800,
          taxPercentage: 0,
          totalAmount: 800,
          isManualTotal: false,
          parameters: [
            {
              group: 'HORMONE',
              name: 'SERUM VITAMIN B 12',
              displayName: 'SERUM VITAMIN B 12',
              referenceRange: '211 - 911',
              unit: 'pg/ml',
              fieldType: 'Number',
              gender: 'Both',
              valueOptions: []
            }
          ],
          status: 'Active'
        }).catch(err => console.warn('Vitamin B12 seed notice:', err.message));
      }
      provisionedHospitals.add('vitamin_b12_seeded');
    }

    if (!provisionedHospitals.has('chikungunya_remarks_seeded')) {
      const chikRemarks = `REMARKS:\nChikungunya virus (CHIKV) is an insect-borne virus, of the genus Alphavirus, that is transmitted to humans by virus-carrying Aedes mosquitoes. There have been recent breakouts of CHIKV associated with severe illness. CHIKV causes an illness with symptoms similar to dengue fever. CHIKV manifests itself with an acute febrile phase of the illness lasting only two to five days, followed by a prolonged arthralgic disease that affects the joints of the extremities. The pain associated with CHIKV infection of the joints persists for weeks or months, or in some cases years. As clinical symptoms & signs of this infection resemble those of many other infectious diseases including dengue fever, clinical findings need to be confirmed by laboratory diagnostic techniques.`;
      await LabTest.updateMany(
        { categoryKey: 'lab', $or: [{ testKey: 'chikungunya' }, { title: /^chikungunya$/i }, { test: /^chikungunya$/i }] },
        { $set: { interpretation: chikRemarks, notes: chikRemarks } }
      ).catch(() => { });
      provisionedHospitals.add('chikungunya_remarks_seeded');
    }
  } catch (error) {
    console.error('Provision standard templates error:', error.message);
  }
};

const sanitizePatientName = (name) => {
  if (!name) return 'Patient';
  return String(name).trim().replace(/[^a-zA-Z0-9\s]/g, '').replace(/\s+/g, '_').replace(/^_|_$/g, '') || 'Patient';
};

const createBillOnTheFly = async (labReq, httpUser) => {
  const testDetails = [];
  let baseAmount = 0;
  let taxAmount = 0;
  let totalAmount = 0;

  for (const testTitle of labReq.tests || []) {
    const labTest = await LabTest.findOne(combineAnd(
      hospitalReadScope(labReq.hospitalId),
      {
        $or: [
          { testKey: normalizeKey(testTitle) },
          { title: { $regex: `^${escapeRegex(testTitle)}$`, $options: 'i' } },
          { test: { $regex: `^${escapeRegex(testTitle)}$`, $options: 'i' } }
        ]
      }
    ));
    if (labTest) {
      const billing = calculateTestBilling(labTest);
      testDetails.push({
        name: labTest.title,
        category: labTest.category,
        basePrice: billing.baseAmount,
        taxPercentage: billing.taxPercentage,
        taxAmount: billing.taxAmount,
        totalAmount: billing.totalAmount
      });
      baseAmount += billing.baseAmount;
      taxAmount += billing.taxAmount;
      totalAmount += billing.totalAmount;
    } else {
      const billing = calculateBilling(labReq.billing || {});
      testDetails.push({
        name: testTitle,
        category: 'General',
        basePrice: billing.baseAmount,
        taxPercentage: billing.taxPercentage,
        taxAmount: billing.taxAmount,
        totalAmount: billing.totalAmount
      });
      baseAmount += billing.baseAmount;
      taxAmount += billing.taxAmount;
      totalAmount += billing.totalAmount;
    }
  }

  // Resolve Doctor ID with fallbacks to avoid schema validation failure
  let resolvedDoctorId = labReq.doctorId?._id || labReq.doctorId;
  if (!resolvedDoctorId) {
    const fallbackDoc = await User.findOne({ hospitalId: labReq.hospitalId, role: { $in: ['doctor', 'admin'] } });
    resolvedDoctorId = fallbackDoc?._id || httpUser?._id;
  }

  // Resolve Patient ID
  const resolvedPatientId = labReq.patientId?._id || labReq.patientId;

  // Resolve Created By
  const resolvedCreatedBy = httpUser?._id || resolvedDoctorId;

  // Final validation fallbacks
  const finalDoctorId = resolvedDoctorId || new mongoose.Types.ObjectId();
  const finalPatientId = resolvedPatientId || new mongoose.Types.ObjectId();
  const finalCreatedBy = resolvedCreatedBy || finalDoctorId;

  const bill = new LabBill({
    hospitalId: labReq.hospitalId,
    labRequestId: labReq._id,
    labId: labReq.labId,
    patientId: finalPatientId,
    doctorId: finalDoctorId,
    testDetails,
    baseAmount,
    taxPercentage: testDetails.length === 1 ? testDetails[0].taxPercentage : DEFAULT_TAX_PERCENTAGE,
    taxAmount,
    totalAmount,
    paidAmount: 0,
    dueAmount: totalAmount,
    paymentStatus: 'Unpaid',
    payments: [],
    createdBy: finalCreatedBy
  });

  await bill.save();
  return bill;
};

const uploadToCloudinary = async (dataUri, folder) => {
  if (!dataUri) return null;
  const hasCloudinaryConfig = Boolean(
    process.env.CLOUDINARY_URL ||
    process.env.CLOUDINARY_API_KEY ||
    process.env.CLOUDINARY_CLOUD_NAME ||
    process.env.CLOUDINARY_API_SECRET
  );
  if (!hasCloudinaryConfig) {
    return { url: dataUri, publicId: '' };
  }

  try {
    const uploaded = await cloudinary.uploader.upload(dataUri, {
      folder,
      resource_type: 'image'
    });
    return { url: uploaded.secure_url, publicId: uploaded.public_id };
  } catch (err) {
    console.error('Cloudinary Upload Warning (using dataUri fallback):', err.message || err);
    if (typeof dataUri === 'string' && dataUri.startsWith('data:image/')) {
      return { url: dataUri, publicId: '' };
    }
    throw err;
  }
};

const uploadCloudinaryImage = async (req, res) => {
  try {
    const { imageData, image, file, folder = 'hms/uploads' } = req.body;
    const dataToUpload = imageData || image || file;
    if (!dataToUpload) return res.status(400).json({ message: 'Image file is required' });

    const uploaded = await uploadToCloudinary(dataToUpload, folder);
    res.status(201).json(uploaded);
  } catch (error) {
    console.error('Cloudinary Upload Error:', error);
    res.status(500).json({ message: error.message || 'Cloudinary upload failed' });
  }
};

const deleteCloudinaryImage = async (req, res) => {
  try {
    const { publicId } = req.body;
    if (!publicId) return res.status(400).json({ message: 'publicId is required' });

    await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
    res.json({ ok: true });
  } catch (error) {
    console.error('Cloudinary Delete Error:', error);
    res.status(500).json({ message: error.message || 'Cloudinary delete failed' });
  }
};

// Diagnosis Report Template Designer APIs
const getDiagnosisTemplateForTest = async (req, res) => {
  try {
    const test = await LabTest.findOne(testMasterReadQuery(req, { _id: req.params.testId })).select('category title test');
    if (!test) return res.status(404).json({ message: 'Diagnosis test not found' });
    if (normalizeKey(test.category) !== normalizeKey(DIAGNOSIS_CATEGORY_NAME)) {
      return res.status(400).json({ message: 'Templates can be managed only for Diagnosis tests' });
    }

    const template = await DiagnosisTemplate.findOne(tenantQuery(req, { testId: test._id })).sort({ updatedAt: -1 });
    res.json(template || null);
  } catch (error) {
    console.error('Get Diagnosis Template Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

const saveDiagnosisTemplateForTest = async (req, res) => {
  try {
    const isLabUser = req.user?.role === 'lab' || req.user?.moduleAccess?.includes(4);
    if (!(req.user.role === 'admin' || isLabUser)) {
      return res.status(403).json({ message: 'Access denied. Only authorized lab users can manage diagnosis templates.' });
    }

    const test = await LabTest.findOne(testMasterReadQuery(req, { _id: req.params.testId })).select('category title test');
    if (!test) return res.status(404).json({ message: 'Diagnosis test not found' });
    if (normalizeKey(test.category) !== normalizeKey(DIAGNOSIS_CATEGORY_NAME)) {
      return res.status(400).json({ message: 'Templates can be saved only for Diagnosis tests' });
    }

    const { templateName, templateStructure, isActive = true } = req.body;
    if (!templateName || !String(templateName).trim()) {
      return res.status(400).json({ message: 'Template name is required' });
    }
    if (!Array.isArray(templateStructure)) {
      return res.status(400).json({ message: 'templateStructure must be an array' });
    }

    const filter = tenantQuery(req, { testId: test._id });
    const update = {
      hospitalId: req.user.hospitalId || null,
      testId: test._id,
      templateName: String(templateName).trim(),
      templateStructure,
      isActive: Boolean(isActive),
      updatedBy: req.user._id
    };

    const saved = await DiagnosisTemplate.findOneAndUpdate(
      filter,
      { $set: update, $setOnInsert: { createdBy: req.user._id } },
      { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }
    );

    res.json(saved);
  } catch (error) {
    console.error('Save Diagnosis Template Error:', error);
    if (String(error?.code) === '11000') {
      return res.status(409).json({ message: 'A template already exists for this test' });
    }
    if (error.name === 'ValidationError' || error.name === 'CastError') {
      return res.status(400).json({ message: error.message || 'Invalid template data' });
    }
    res.status(500).json({ message: 'Server error' });
  }
};

const getAssistantLabel = async (userId) => {
  if (!userId) return {};
  const profile = await LabAssistantProfile.findOne({ userId }).select('name employeeId');
  if (profile) return { assistantName: `${profile.name} (${profile.employeeId})` };
  const user = await User.findById(userId).select('username doctorName');
  return user ? { assistantName: user.doctorName || user.username } : {};
};

const getDashboard = async (req, res) => {
  try {
    const query = tenantQuery(req);

    // Apply date filtering
    const filter = req.query.filter; // today | week | month | custom
    if (filter) {
      const now = new Date();
      if (filter === 'today') {
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        query.createdAt = { $gte: startOfToday };
      } else if (filter === 'week') {
        const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
        query.createdAt = { $gte: startOfWeek };
      } else if (filter === 'month') {
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        query.createdAt = { $gte: startOfMonth };
      } else if (filter === 'custom' && (req.query.startDate || req.query.endDate)) {
        query.createdAt = {};
        if (req.query.startDate) query.createdAt.$gte = new Date(req.query.startDate);
        if (req.query.endDate) {
          const end = new Date(req.query.endDate);
          end.setHours(23, 59, 59, 999);
          query.createdAt.$lte = end;
        }
      }
    }

    const [
      totalRequests,
      uniquePatientIds,
      totalSampleCollected,
      pendingSampleCollection,
      totalReportsGenerated,
      totalReportsDelivered,
      closedRequests,
      homeSampleRequests,
      tests,
      assistants
    ] = await Promise.all([
      LabRequest.countDocuments(query),
      LabRequest.distinct('patientId', query),
      LabRequest.countDocuments({ ...query, sampleStatus: { $in: ['Sample Collected', 'Sample Submitted'] } }),
      LabRequest.countDocuments({ ...query, sampleStatus: { $in: ['Not Collected', 'Home Sample Assigned', 'On The Way To Patient'] } }),
      LabRequest.countDocuments({ ...query, reportStatus: { $in: ['Completed', 'Ready'] } }),
      LabRequest.countDocuments({ ...query, reportStatus: 'Delivered' }),
      LabRequest.countDocuments({ ...query, $or: [{ status: 'completed' }, { sampleStatus: 'Closed' }, { reportStatus: 'Closed' }] }),
      LabRequest.countDocuments({ ...query, collectionType: 'Home Sample Collection' }),
      LabTest.countDocuments(tenantQuery(req)),
      LabAssistantProfile.countDocuments({ ...tenantQuery(req), status: 'Active' })
    ]);

    // Compute Billing metrics
    const billQuery = tenantQuery(req);
    if (filter) {
      const now = new Date();
      if (filter === 'today') {
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        billQuery.createdAt = { $gte: startOfToday };
      } else if (filter === 'week') {
        const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
        billQuery.createdAt = { $gte: startOfWeek };
      } else if (filter === 'month') {
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        billQuery.createdAt = { $gte: startOfMonth };
      } else if (filter === 'custom' && (req.query.startDate || req.query.endDate)) {
        billQuery.createdAt = {};
        if (req.query.startDate) billQuery.createdAt.$gte = new Date(req.query.startDate);
        if (req.query.endDate) {
          const end = new Date(req.query.endDate);
          end.setHours(23, 59, 59, 999);
          billQuery.createdAt.$lte = end;
        }
      }
    }

    const bills = await LabBill.find(billQuery);
    let totalRevenue = 0;
    let todayCollection = 0;
    let monthlyCollection = 0;
    let unpaidBills = 0;
    let partialPayments = 0;
    let paidBills = 0;

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    bills.forEach(bill => {
      totalRevenue += bill.paidAmount || 0;
      if (bill.paymentStatus === 'Unpaid') unpaidBills++;
      else if (bill.paymentStatus === 'Partial') partialPayments++;
      else if (bill.paymentStatus === 'Paid') paidBills++;

      (bill.payments || []).forEach(pmt => {
        const pmtDate = new Date(pmt.date);
        if (pmtDate >= todayStart) {
          todayCollection += pmt.amount;
        }
        if (pmtDate >= monthStart) {
          monthlyCollection += pmt.amount;
        }
      });
    });

    res.json({
      totalRequests,
      totalPatients: uniquePatientIds.length,
      totalSampleCollected,
      pendingSampleCollection,
      totalReportsGenerated,
      totalReportsDelivered,
      closedRequests,
      homeSampleRequests,
      tests,
      assistants,
      billingSummary: {
        totalRevenue,
        todayCollection,
        monthlyCollection,
        unpaidBills,
        partialPayments,
        paidBills
      }
    });
  } catch (error) {
    console.error('Get Dashboard Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

const getLabRequests = async (req, res) => {
  const query = tenantQuery(req);
  if (req.query.status) query.status = req.query.status;
  if (req.query.sampleStatus) query.sampleStatus = req.query.sampleStatus;
  if (req.query.reportStatus) query.reportStatus = req.query.reportStatus;
  if (req.query.collectionType) query.collectionType = req.query.collectionType;
  if (req.query.homeOnly === 'true') query.collectionType = 'Home Sample Collection';

  if (req.query.startDate || req.query.endDate) {
    query.createdAt = {};
    if (req.query.startDate) query.createdAt.$gte = new Date(req.query.startDate);
    if (req.query.endDate) {
      const end = new Date(req.query.endDate);
      end.setHours(23, 59, 59, 999);
      query.createdAt.$lte = end;
    }
  }

  if (req.query.q) {
    const patients = await Patient.find({
      $or: [
        { uhid: { $regex: req.query.q, $options: 'i' } },
        { patientName: { $regex: req.query.q, $options: 'i' } },
        { mobile: { $regex: req.query.q, $options: 'i' } }
      ]
    }).select('_id');
    const patientIds = patients.map(p => p._id);

    query.$or = [
      { labId: { $regex: req.query.q, $options: 'i' } },
      { tests: { $regex: req.query.q, $options: 'i' } },
      { patientId: { $in: patientIds } }
    ];
  }

  const requests = await LabRequest.find(query)
    .populate('patientId', 'uhid patientName mobile gender dob address department appointmentDate slot')
    .populate('doctorId', 'doctorName username department')
    .populate('assignedAssistantId', 'username doctorName mobile')
    .populate('collectedBy', 'username doctorName mobile')
    .populate('cancelledBy', 'username doctorName mobile')
    .populate('report.signatoryId', 'name designation qualification signatureImageUrl roleType')
    .populate('report.technicianId', 'name designation qualification signatureImageUrl roleType')
    .sort({ createdAt: -1 });

  const missingLabIds = requests.filter((request) => !request.labId);
  if (missingLabIds.length) {
    await Promise.all(missingLabIds.map((request) => request.save()));
  }

  // Lookup active IPD admissions for all patients in the list so admitted patients show IPD instead of OPD
  const reqPatientIds = requests.map(r => r.patientId?._id || r.patientId).filter(Boolean);
  const activeIpdAdmissions = reqPatientIds.length > 0
    ? await IpdAdmission.find(tenantQuery(req, {
      patientId: { $in: reqPatientIds },
      status: { $ne: 'Discharged' }
    })).select('patientId ipdNumber').lean()
    : [];
  const activeIpdMap = new Map();
  activeIpdAdmissions.forEach((adm) => {
    if (adm.patientId) activeIpdMap.set(String(adm.patientId), adm.ipdNumber || true);
  });

  const populatedRequests = await Promise.all(
    requests.map(async (reqDoc) => {
      const reqObj = reqDoc.toObject();
      const pIdStr = reqDoc.patientId?._id ? String(reqDoc.patientId._id) : (reqDoc.patientId ? String(reqDoc.patientId) : '');
      const ipdNum = pIdStr ? activeIpdMap.get(pIdStr) : null;
      reqObj.isIpd = Boolean(ipdNum || reqObj.ipdAdmissionId || (reqObj.remarks && reqObj.remarks.toLowerCase().includes('ipd')));
      if (typeof ipdNum === 'string') reqObj.ipdNumber = ipdNum;
      let bill = await LabBill.findOne({ labRequestId: reqDoc._id })
        .populate('payments.receivedBy', 'username doctorName');
      if (!bill) {
        bill = await createBillOnTheFly(reqDoc, req.user);
      }
      reqObj.billingRecord = bill;
      return reqObj;
    })
  );

  res.json(populatedRequests);
};

const updateLabRequest = async (req, res) => {
  const request = await LabRequest.findOne(tenantQuery(req, { _id: req.params.id }));
  if (!request) return res.status(404).json({ message: 'Lab request not found' });

  if (req.body.status || req.body.sampleStatus || req.body.reportStatus) {
    const nextSampleStatus = req.body.sampleStatus || request.sampleStatus;
    const nextReportStatus = req.body.reportStatus || request.reportStatus;
    if ((nextSampleStatus === 'Closed' || nextReportStatus === 'Closed') && !req.body.cancellationReason && !request.cancellationReason) {
      return res.status(400).json({ message: 'Cancellation reason / remarks is required before closing a lab request' });
    }

    if (req.body.status) request.status = req.body.status;
    if (req.body.sampleStatus) {
      request.sampleStatus = req.body.sampleStatus;
      request.status = sampleToLegacyStatus[req.body.sampleStatus] || request.status;
    }
    if (req.body.reportStatus) request.reportStatus = req.body.reportStatus;

    const assistantId = req.body.assistantId || (req.user.role === 'lab' ? req.user._id : request.assignedAssistantId);
    const label = await getAssistantLabel(assistantId);
    request.statusHistory.push({
      status: req.body.status || `${nextSampleStatus} / ${nextReportStatus}`,
      assistantId,
      ...label,
      notes: req.body.notes || ''
    });
  }

  if (req.body.assignedAssistantId) {
    request.assignedAssistantId = req.body.assignedAssistantId;
    request.assignedAt = new Date();
    if (request.collectionType === 'Home Sample Collection') {
      request.sampleStatus = 'Home Sample Assigned';
      request.reportStatus = 'Pending';
      request.status = 'assigned';
      const label = await getAssistantLabel(req.body.assignedAssistantId);
      request.statusHistory.push({
        status: 'Home Sample Assigned',
        assistantId: req.body.assignedAssistantId,
        ...label,
        notes: req.body.notes || 'Home sample assigned'
      });
    }
  }
  if (req.body.collectionTime !== undefined) request.collectionTime = req.body.collectionTime;
  if (req.body.collectionType) request.collectionType = req.body.collectionType;
  if (req.body.bookingDate) request.bookingDate = req.body.bookingDate;
  if (req.body.remarks !== undefined) request.remarks = req.body.remarks;
  if (req.body.expectedCollectionDate) request.expectedCollectionDate = req.body.expectedCollectionDate;
  if (req.body.collectionDate) request.collectionDate = req.body.collectionDate;
  if (req.body.collectedBy) request.collectedBy = req.body.collectedBy;
  if (req.body.collectedByName !== undefined) request.collectedByName = req.body.collectedByName;
  if (req.body.markCollectedNow) {
    request.sampleStatus = 'Sample Collected';
    request.reportStatus = 'Pending';
    request.status = 'sample_collected';
    request.collectionDate = req.body.collectionDate || new Date();
    request.collectionTime = req.body.collectionTime || new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    request.collectedBy = req.user._id;
    request.collectedByName = req.user.doctorName || req.user.username;
    request.statusHistory.push({
      status: 'Sample Collected',
      assistantId: req.user._id,
      assistantName: request.collectedByName,
      notes: req.body.notes || 'Same day sample collected'
    });
  }
  if (req.body.cancellationReason) {
    request.sampleStatus = 'Closed';
    request.reportStatus = 'Closed';
    request.status = 'completed';
    request.cancellationReason = req.body.cancellationReason;
    request.cancellationRemarks = req.body.cancellationRemarks || req.body.remarks || '';
    request.cancelledAt = new Date();
    request.cancelledBy = req.user._id;
    request.statusHistory.push({
      status: 'Closed',
      assistantId: req.user._id,
      assistantName: req.user.doctorName || req.user.username,
      notes: `${req.body.cancellationReason}${request.cancellationRemarks ? ` - ${request.cancellationRemarks}` : ''}`
    });
  }
  if (Array.isArray(req.body.tests)) {
    const cleanTests = [...new Set(req.body.tests.map(t => String(t || '').trim()).filter(Boolean))];
    if (cleanTests.length === 0) {
      return res.status(400).json({ message: 'At least one lab test is required' });
    }
    request.tests = cleanTests;

    const existingBill = await LabBill.findOne(tenantQuery(req, {
      $or: [{ labRequestId: request._id }, { labId: request.labId }]
    }));
    const existingItemMap = new Map(
      (existingBill?.items || []).map(it => [normalizeKey(it.testName), it])
    );
    const matchedTestDocs = await LabTest.find(testMasterReadQuery(req, {
      $or: [
        { testKey: { $in: cleanTests.map(normalizeKey) } },
        { title: { $in: cleanTests } },
        { test: { $in: cleanTests } }
      ]
    }));
    const resolvedHid = resolveTargetHospitalId(req);
    const priceByKey = new Map();
    matchedTestDocs.forEach(doc => {
      const k = normalizeKey(doc.title || doc.test || doc.testKey);
      const prev = priceByKey.get(k);
      if (!prev || (resolvedHid && doc.hospitalId && String(doc.hospitalId) === String(resolvedHid))) {
        priceByKey.set(k, doc);
      }
    });

    const nextItems = cleanTests.map(tName => {
      const k = normalizeKey(tName);
      const prevItem = existingItemMap.get(k);
      if (prevItem) return prevItem;
      const doc = priceByKey.get(k);
      const price = Number(doc?.totalAmount || doc?.basePrice || 0);
      return {
        testId: doc?._id || undefined,
        testName: tName,
        category: doc?.category || 'LAB',
        basePrice: Number(doc?.basePrice || price),
        taxPercentage: Number(doc?.taxPercentage || 0),
        taxAmount: 0,
        totalAmount: price
      };
    });
    const nextSubtotal = nextItems.reduce((sum, it) => sum + Number(it.totalAmount || it.basePrice || 0), 0);
    request.billing = calculateBilling({ baseAmount: nextSubtotal });

    if (existingBill) {
      const discountAmt = Number(existingBill.discountAmount || 0);
      const nextTotal = Math.max(0, nextSubtotal - discountAmt);
      const paidAmt = Number(existingBill.paidAmount || 0);
      const nextDue = Math.max(0, nextTotal - paidAmt);
      existingBill.items = nextItems;
      existingBill.subtotal = nextSubtotal;
      existingBill.totalAmount = nextTotal;
      existingBill.dueAmount = nextDue;
      existingBill.paymentStatus = nextDue <= 0 ? 'Paid' : (paidAmt > 0 ? 'Partial' : 'Unpaid');
      await existingBill.save();
    }

    await PatientHistory.findOneAndUpdate(
      { labId: request.labId },
      { testName: cleanTests.join(', ') }
    ).catch(() => { });
  }
  if (req.body.billing) request.billing = calculateBilling(req.body.billing);
  if (req.body.report) {
    request.report = { ...request.report?.toObject?.(), ...req.body.report, generatedAt: req.body.report.generatedAt || new Date() };
    request.reportStatus = req.body.reportStatus || 'Ready';
    request.status = 'report_ready';
  }

  await request.save();
  const populated = await request.populate([
    { path: 'patientId', select: 'uhid patientName mobile gender dob address department appointmentDate slot' },
    { path: 'doctorId', select: 'doctorName username department' },
    { path: 'assignedAssistantId', select: 'username doctorName mobile' },
    { path: 'collectedBy', select: 'username doctorName mobile' },
    { path: 'cancelledBy', select: 'username doctorName mobile' },
    { path: 'report.signatoryId', select: 'name designation qualification signatureImageUrl roleType' },
    { path: 'report.technicianId', select: 'name designation qualification signatureImageUrl roleType' }
  ]);
  res.json(populated);
};

const listTests = async (req, res) => {
  await provisionStandardTemplatesForHospital(req);
  const query = testMasterReadQuery(req);
  if (req.query.category) query.category = req.query.category;
  if (req.query.q) {
    query.$or = [
      { title: { $regex: req.query.q, $options: 'i' } },
      { test: { $regex: req.query.q, $options: 'i' } },
      { category: { $regex: req.query.q, $options: 'i' } }
    ];
  }
  const tests = await LabTest.find(query).sort({ category: 1, test: 1, title: 1 });

  const tenantMap = new Map();
  const resolvedHid = resolveTargetHospitalId(req);
  const userHospitalId = resolvedHid ? String(resolvedHid) : null;

  tests.forEach((t) => {
    const rawName = t.title || t.test || t.testKey || '';
    const normName = normalizeKey(rawName);
    if (!normName) return;

    const catKey = t.categoryKey || normalizeKey(t.category) || 'lab';
    const key = `${catKey}#${normName}`;

    const existing = tenantMap.get(key);
    if (!existing) {
      tenantMap.set(key, t);
    } else {
      if (userHospitalId && t.hospitalId && String(t.hospitalId) === userHospitalId) {
        tenantMap.set(key, t);
      } else if (!userHospitalId && existing.hospitalId && !t.hospitalId) {
        tenantMap.set(key, t);
      } else if (!existing.hospitalId && !t.hospitalId && (t.parameters?.length || 0) > (existing.parameters?.length || 0)) {
        tenantMap.set(key, t);
      }
    }
  });

  res.json(Array.from(tenantMap.values()));
};

const listTestCategories = async (req, res) => {
  await provisionStandardTemplatesForHospital(req);
  const [savedCategories, testCategories] = await Promise.all([
    LabTestCategory.find(tenantQuery(req, { status: 'Active' })).sort({ name: 1 }),
    LabTest.distinct('category', testMasterReadQuery(req))
  ]);

  const categoryMap = new Map();
  savedCategories.forEach((category) => {
    categoryMap.set(normalizeKey(category.name), {
      _id: category._id,
      name: category.name,
      status: category.status,
      isSystem: Boolean(category.isSystem),
      systemKey: category.systemKey || '',
      source: 'category'
    });
  });
  testCategories.filter(Boolean).forEach((name) => {
    const key = normalizeKey(name);
    if (!categoryMap.has(key)) {
      const isSystem = key === normalizeKey(DIAGNOSIS_CATEGORY_NAME);
      categoryMap.set(key, {
        name,
        isSystem,
        systemKey: isSystem ? DIAGNOSIS_SYSTEM_KEY : '',
        source: 'test'
      });
    }
  });

  // Always include the Diagnosis system category even if the hospital has
  // not yet created any custom diagnosis tests.
  const diagnosisKey = normalizeKey(DIAGNOSIS_CATEGORY_NAME);
  if (!categoryMap.has(diagnosisKey)) {
    categoryMap.set(diagnosisKey, {
      name: DIAGNOSIS_CATEGORY_NAME,
      isSystem: true,
      systemKey: DIAGNOSIS_SYSTEM_KEY,
      source: 'system'
    });
  }

  res.json(Array.from(categoryMap.values()).sort((a, b) => a.name.localeCompare(b.name)));
};

const saveTestCategory = async (req, res) => {
  const name = String(req.body.name || req.body.category || '').trim();
  if (!name) return res.status(400).json({ message: 'Category name is required' });

  // The Diagnosis category is a system category. Make sure it is always
  // available and never duplicated.
  if (normalizeKey(name) === normalizeKey(DIAGNOSIS_CATEGORY_NAME)) {
    const category = await ensureSystemCategoryForHospital(resolveTargetHospitalId(req));
    return res.status(200).json(category);
  }

  try {
    const category = await ensureCategory(req, name);
    res.status(201).json(category);
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'Category already exists' });
    }
    throw error;
  }
};

const deleteTestCategory = async (req, res) => {
  const name = String(req.params.name || '').trim();
  if (!name) return res.status(400).json({ message: 'Category name is required' });

  const deleted = await LabTestCategory.findOneAndDelete(tenantQuery(req, { nameKey: normalizeKey(name) }));
  if (!deleted) {
    // If it is a preset category that wasn't explicitly saved in LabTestCategory yet,
    // we can still return success as we will no longer show it.
    return res.json({ message: 'Category deleted successfully' });
  }
  res.json({ message: 'Category deleted successfully' });
};

const saveTest = async (req, res) => {
  if (req.params.id && !mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ message: 'Invalid test ID format' });
  }
  const body = req.body;
  if (!body.category || !body.title) return res.status(400).json({ message: 'Category and test title are required' });
  const category = String(body.category).trim();
  const testName = String(body.test || body.title).trim();
  const title = String(body.title || testName).trim();

  let existing = null;
  if (req.params.id) {
    existing = await LabTest.findOne(testMasterReadQuery(req, { _id: req.params.id }));
    if (!existing) {
      return res.status(404).json({ message: 'Lab test not found' });
    }
  }

  const targetHospitalId = resolveTargetHospitalId(req);
  const dupFilter = {
    hospitalId: targetHospitalId,
    $and: [
      {
        $or: [
          { categoryKey: normalizeKey(category) },
          { category: { $regex: `^${escapeRegex(category)}$`, $options: 'i' } }
        ]
      },
      {
        $or: [
          { testKey: normalizeKey(testName) },
          { test: { $regex: `^${escapeRegex(testName)}$`, $options: 'i' } },
          { title: { $regex: `^${escapeRegex(testName)}$`, $options: 'i' } }
        ]
      }
    ],
    ...(req.params.id ? { _id: { $ne: req.params.id } } : {})
  };

  const duplicate = await LabTest.findOne(dupFilter);
  const existingCatKey = existing ? (existing.categoryKey || normalizeKey(existing.category)) : '';
  const existingTestKey = existing ? (existing.testKey || normalizeKey(existing.test || existing.title)) : '';
  const dupCatKey = duplicate ? (duplicate.categoryKey || normalizeKey(duplicate.category)) : '';
  const dupTestKey = duplicate ? (duplicate.testKey || normalizeKey(duplicate.test || duplicate.title)) : '';
  const isSameAsTemplateBeingCopied = Boolean(
    existing &&
    duplicate &&
    (
      (targetHospitalId && (!existing.hospitalId || String(existing.hospitalId) !== String(targetHospitalId))) ||
      (!targetHospitalId && existing.hospitalId && !duplicate.hospitalId)
    ) &&
    ((dupCatKey === existingCatKey && dupTestKey === existingTestKey) ||
      (dupCatKey === normalizeKey(category) && dupTestKey === normalizeKey(testName)))
  );
  if (duplicate && !isSameAsTemplateBeingCopied) {
    return res.status(409).json({ message: 'Test already exists in this category' });
  }

  const sanitizeParameters = (params) => {
    if (!Array.isArray(params)) return [];
    return params
      .filter((p) => p && typeof p === 'object' && String(p.name || '').trim())
      .map((p) => {
        const rawOpts = Array.isArray(p.valueOptions) ? p.valueOptions : [];
        const normalizedOpts = rawOpts
          .map((opt) => {
            if (typeof opt === 'string' || typeof opt === 'number') {
              const v = String(opt).trim();
              return v ? { value: v, isAbnormal: false } : null;
            }
            if (opt && typeof opt === 'object') {
              const v = String(opt.value ?? opt.label ?? opt.name ?? '').trim();
              return v ? { value: v, isAbnormal: Boolean(opt.isAbnormal) } : null;
            }
            return null;
          })
          .filter(Boolean);
        const cleaned = {
          ...p,
          name: String(p.name).trim(),
          valueOptions: normalizedOpts,
          referenceRules: Array.isArray(p.referenceRules) ? p.referenceRules : []
        };
        if (cleaned._id && !mongoose.Types.ObjectId.isValid(String(cleaned._id))) {
          delete cleaned._id;
        }
        return cleaned;
      });
  };

  await ensureCategory(req, category);
  const billing = calculateBilling({ basePrice: body.basePrice, taxPercentage: body.taxPercentage });
  const payload = {
    hospitalId: targetHospitalId,
    category,
    categoryKey: normalizeKey(category),
    test: testName,
    testKey: normalizeKey(testName),
    title,
    department: body.department !== undefined ? String(body.department).trim() : '',
    reportTitle: body.reportTitle !== undefined ? String(body.reportTitle).trim() : '',
    description: body.description || '',
    notes: body.notes || body.interpretation || '',
    interpretation: body.interpretation !== undefined ? body.interpretation : (body.notes || ''),
    customSections: Array.isArray(body.customSections) ? body.customSections : [],
    basePrice: body.basePrice !== undefined ? Number(body.basePrice) : billing.baseAmount,
    taxPercentage: billing.taxPercentage,
    totalAmount: body.totalAmount !== undefined ? Number(body.totalAmount) : (body.basePrice !== undefined ? Number(body.basePrice) : billing.totalAmount),
    revenueShare: body.revenueShare !== undefined ? Number(body.revenueShare) : 0,
    forGender: body.forGender || 'Both',
    isManualTotal: false,
    parameters: sanitizeParameters(body.parameters),
    signatoryId: body.signatoryId || null,
    status: body.status || 'Active'
  };

  let test;
  if (req.params.id && existing) {
    if (targetHospitalId) {
      // If the template belongs to system (null) or a different hospital, perform tenant copy-on-write
      if (!existing.hospitalId || String(existing.hospitalId) !== String(targetHospitalId)) {
        let tenantCopy = await LabTest.findOne({
          hospitalId: targetHospitalId,
          categoryKey: existing.categoryKey || normalizeKey(existing.category),
          testKey: existing.testKey || normalizeKey(existing.test || existing.title)
        }) || duplicate;

        if (tenantCopy) {
          test = await LabTest.findByIdAndUpdate(tenantCopy._id, payload, { returnDocument: 'after', runValidators: true });
        } else {
          // If no parameters are passed in payload, preserve parameters from global template
          if ((!payload.parameters || payload.parameters.length === 0) && existing.parameters && existing.parameters.length > 0) {
            payload.parameters = existing.parameters;
          }
          if (body.interpretation === undefined && existing.interpretation) {
            payload.interpretation = existing.interpretation;
          }
          if (body.department === undefined && existing.department) {
            payload.department = existing.department;
          }
          if (body.reportTitle === undefined && existing.reportTitle) {
            payload.reportTitle = existing.reportTitle;
          }
          test = await LabTest.create(payload);
        }
      } else {
        // Belongs to their hospital, safe to update in place
        test = await LabTest.findByIdAndUpdate(existing._id, payload, { returnDocument: 'after', runValidators: true });
      }
    } else {
      // Superadmin, safe to update global in place (avoid duplicate key if existing was hospital-scoped and a global copy exists)
      const targetGlobalId = (duplicate && !duplicate.hospitalId) ? duplicate._id : existing._id;
      test = await LabTest.findByIdAndUpdate(targetGlobalId, payload, { returnDocument: 'after', runValidators: true });
    }
  } else {
    // New test creation
    test = await LabTest.create(payload);
  }

  res.status(req.params.id ? 200 : 201).json(test);
};

const deleteTest = async (req, res) => {
  const deleted = await LabTest.findOneAndDelete(testMasterReadQuery(req, { _id: req.params.id }));
  if (!deleted) return res.status(404).json({ message: 'Lab test not found' });
  res.json({ message: 'Lab test deleted' });
};

const updateTestPrice = async (req, res) => {
  try {
    const { testName, title, newTitle, category, price, testId } = req.body;
    const newPrice = Number(price);
    if (isNaN(newPrice) || newPrice < 0) {
      return res.status(400).json({ message: 'Valid positive price is required' });
    }
    const normalizedCategory = String(category || 'LAB').trim().toUpperCase();
    const normalizedTitle = String(title || testName || '').trim();
    const cleanNewTitle = String(newTitle || '').trim();

    if (!normalizedTitle) {
      return res.status(400).json({ message: 'Test title or name is required' });
    }

    let testDoc = null;
    if (testId && mongoose.Types.ObjectId.isValid(testId)) {
      testDoc = await LabTest.findOne(testMasterReadQuery(req, { _id: testId }));
    }

    if (!testDoc) {
      const categoryClause = req.body.category
        ? {
          $or: [
            { categoryKey: normalizeKey(normalizedCategory) },
            { category: { $regex: `^${escapeRegex(normalizedCategory)}$`, $options: 'i' } }
          ]
        }
        : {};
      testDoc = await LabTest.findOne(testMasterReadQuery(req, combineAnd(categoryClause, {
        $or: [
          { testKey: normalizeKey(normalizedTitle) },
          { title: { $regex: `^${escapeRegex(normalizedTitle)}$`, $options: 'i' } },
          { test: { $regex: `^${escapeRegex(normalizedTitle)}$`, $options: 'i' } }
        ]
      })));
    }

    if (testDoc) {
      if (req.user.hospitalId && (!testDoc.hospitalId || String(testDoc.hospitalId) !== String(req.user.hospitalId))) {
        // Copy-on-write for hospital
        let tenantCopy = await LabTest.findOne({
          hospitalId: req.user.hospitalId,
          $or: [
            { testKey: testDoc.testKey },
            { title: { $regex: `^${escapeRegex(testDoc.title)}$`, $options: 'i' } }
          ]
        });

        if (tenantCopy) {
          if (cleanNewTitle) {
            tenantCopy.title = cleanNewTitle;
            tenantCopy.test = cleanNewTitle;
            tenantCopy.testKey = normalizeKey(cleanNewTitle);
          }
          tenantCopy.basePrice = newPrice;
          tenantCopy.totalAmount = newPrice;
          await tenantCopy.save();
          return res.json({ message: 'Test updated successfully in master', test: tenantCopy });
        } else {
          const resolvedTitle = cleanNewTitle || testDoc.title || normalizedTitle;
          const newTest = await LabTest.create({
            hospitalId: req.user.hospitalId,
            category: testDoc.category || normalizedCategory,
            categoryKey: normalizeKey(testDoc.category || normalizedCategory),
            test: resolvedTitle,
            testKey: normalizeKey(resolvedTitle),
            title: resolvedTitle,
            basePrice: newPrice,
            totalAmount: newPrice,
            parameters: testDoc.parameters || [],
            status: 'Active'
          });
          return res.json({ message: 'Test updated successfully in master', test: newTest });
        }
      } else {
        if (cleanNewTitle) {
          testDoc.title = cleanNewTitle;
          testDoc.test = cleanNewTitle;
          testDoc.testKey = normalizeKey(cleanNewTitle);
        }
        testDoc.basePrice = newPrice;
        testDoc.totalAmount = newPrice;
        await testDoc.save();
        return res.json({ message: 'Test updated successfully in master', test: testDoc });
      }
    } else {
      // Create new test entry in test master
      const newTest = await LabTest.create({
        hospitalId: req.user.hospitalId,
        category: normalizedCategory,
        categoryKey: normalizeKey(normalizedCategory),
        test: normalizedTitle,
        testKey: normalizeKey(normalizedTitle),
        title: normalizedTitle,
        basePrice: newPrice,
        totalAmount: newPrice,
        status: 'Active'
      });
      return res.json({ message: 'Price updated successfully in master', test: newTest });
    }
  } catch (err) {
    console.error('Update test price error:', err);
    res.status(500).json({ message: 'Failed to update test price', error: err.message });
  }
};

const listProfiles = async (req, res) => {
  res.json(await LabProfile.find(tenantQuery(req)).sort({ createdAt: -1 }));
};

const saveProfile = async (req, res) => {
  const payload = { ...req.body, hospitalId: req.user.hospitalId };
  if (payload.logoImageData) {
    const uploaded = await uploadToCloudinary(payload.logoImageData, 'hms/lab-logos');
    payload.logoUrl = uploaded.url;
    delete payload.logoImageData;
  }
  const profile = req.params.id
    ? await LabProfile.findOneAndUpdate(tenantQuery(req, { _id: req.params.id }), payload, { returnDocument: 'after', runValidators: true })
    : await LabProfile.create(payload);
  if (!profile) return res.status(404).json({ message: 'Lab details not found' });
  res.status(req.params.id ? 200 : 201).json(profile);
};

const deleteProfile = async (req, res) => {
  const deleted = await LabProfile.findOneAndDelete(tenantQuery(req, { _id: req.params.id }));
  if (!deleted) return res.status(404).json({ message: 'Lab details not found' });
  res.json({ message: 'Lab details deleted' });
};

const listSignatories = async (req, res) => {
  res.json(await LabSignatory.find(tenantQuery(req)).sort({ createdAt: -1 }));
};

const saveSignatory = async (req, res) => {
  const payload = { ...req.body, hospitalId: req.user.hospitalId };
  if (payload.signatureImageData) {
    const uploaded = await uploadToCloudinary(payload.signatureImageData, 'hms/lab-signatures');
    payload.signatureImageUrl = uploaded.url;
    payload.cloudinaryPublicId = uploaded.publicId;
    delete payload.signatureImageData;
  }
  const signatory = req.params.id
    ? await LabSignatory.findOneAndUpdate(tenantQuery(req, { _id: req.params.id }), payload, { returnDocument: 'after', runValidators: true })
    : await LabSignatory.create(payload);
  if (!signatory) return res.status(404).json({ message: 'Signatory not found' });
  res.status(req.params.id ? 200 : 201).json(signatory);
};

const deleteSignatory = async (req, res) => {
  const deleted = await LabSignatory.findOneAndDelete(tenantQuery(req, { _id: req.params.id }));
  if (!deleted) return res.status(404).json({ message: 'Signatory not found' });
  res.json({ message: 'Signatory deleted' });
};

const listAssistants = async (req, res) => {
  const query = tenantQuery(req);
  if (req.query.q) {
    query.$or = [
      { name: { $regex: req.query.q, $options: 'i' } },
      { employeeId: { $regex: req.query.q, $options: 'i' } },
      { mobile: { $regex: req.query.q, $options: 'i' } }
    ];
  }
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 10, 1), 50);
  const [items, total] = await Promise.all([
    LabAssistantProfile.find(query).populate('userId', 'username isActive mobile').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    LabAssistantProfile.countDocuments(query)
  ]);
  res.json({ items, total, page, pages: Math.ceil(total / limit) || 1 });
};

const saveAssistant = async (req, res) => {
  const { employeeId, name, mobile, username, password, workRole, status = 'Active' } = req.body;
  if (!employeeId || !name || !mobile || !username || !workRole) {
    return res.status(400).json({ message: 'Employee ID, name, mobile, username, and work role are required' });
  }

  let user;
  if (req.params.id) {
    const profile = await LabAssistantProfile.findOne(tenantQuery(req, { _id: req.params.id }));
    if (!profile) return res.status(404).json({ message: 'Assistant not found' });
    user = await User.findById(profile.userId);
    user.username = username.toLowerCase().trim();
    user.mobile = mobile;
    user.doctorName = name;
    user.isActive = status === 'Active';
    if (password) user.password = password;
    await user.save();
    profile.employeeId = employeeId;
    profile.name = name;
    profile.mobile = mobile;
    profile.workRole = workRole;
    profile.status = status;
    await profile.save();
    return res.json(await profile.populate('userId', 'username isActive mobile'));
  }

  user = await User.create({
    hospitalId: req.user.hospitalId,
    username: username.toLowerCase().trim(),
    password: password || employeeId,
    role: 'lab',
    moduleAccess: [4],
    doctorName: name,
    mobile,
    isActive: status === 'Active'
  });

  const profile = await LabAssistantProfile.create({
    hospitalId: req.user.hospitalId,
    userId: user._id,
    employeeId,
    name,
    mobile,
    workRole,
    status
  });
  res.status(201).json(await profile.populate('userId', 'username isActive mobile'));
};

const deleteAssistant = async (req, res) => {
  const profile = await LabAssistantProfile.findOneAndDelete(tenantQuery(req, { _id: req.params.id }));
  if (!profile) return res.status(404).json({ message: 'Assistant not found' });
  await User.findByIdAndUpdate(profile.userId, { isActive: false });
  res.json({ message: 'Assistant deleted' });
};

const saveReportDraft = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid lab request ID format' });
    }
    const request = await LabRequest.findOne(tenantQuery(req, { _id: req.params.id }));
    if (!request) return res.status(404).json({ message: 'Lab request not found' });

    if (request.sampleStatus !== 'Sample Collected' && request.sampleStatus !== 'Sample Submitted') {
      request.sampleStatus = 'Sample Collected';
      if (!request.sampleCollectionDate) {
        request.sampleCollectionDate = new Date();
      }
    }

    if (request.report?.isLocked) {
      return res.status(400).json({ message: 'Report is generated and locked. Ask an admin to unlock it.' });
    }

    const { notes, remarks, advice, interpretation, testInterpretations, testHeadingPrintMap, notesLabel, remarksLabel, adviceLabel, interpretationLabel, customSections, printInterpretation, parameters, signatoryId, technicianId, dynamicFields, dynamicTemplateId, collectedDate, collectedTime, receivedDate, receivedTime, reportedDate, reportedTime, registeredDate, registeredTime, referredBy, patientUpdates } = req.body;

    if (patientUpdates && request.patientId) {
      const pSet = {};
      if (patientUpdates.patientName && String(patientUpdates.patientName).trim()) {
        pSet.patientName = String(patientUpdates.patientName).trim();
      }
      if (patientUpdates.gender && ['Male', 'Female', 'Other'].includes(patientUpdates.gender)) {
        pSet.gender = patientUpdates.gender;
      }
      if (patientUpdates.age !== undefined && patientUpdates.age !== '' && !isNaN(Number(patientUpdates.age))) {
        const yrs = Math.max(0, Math.min(125, Number(patientUpdates.age)));
        const birthYear = new Date().getFullYear() - yrs;
        pSet.dob = new Date(birthYear, 0, 1);
      }
      if (Object.keys(pSet).length > 0) {
        await Patient.findByIdAndUpdate(request.patientId, { $set: pSet });
      }
    }
    if (referredBy !== undefined) {
      const refStr = String(referredBy || '').trim();
      request.remarks = refStr ? `Referred by: ${refStr}` : '';
    }

    const diagnosisTest = await findDiagnosisTestForRequest(req, request);
    const isDiagnosis = Boolean(diagnosisTest);

    let resolvedSigId = signatoryId !== undefined ? signatoryId : request.report?.signatoryId;
    if (!resolvedSigId) {
      const defaultSig = await LabSignatory.findOne(tenantQuery(req, { roleType: { $ne: 'technician' } })).sort({ createdAt: 1 })
        || await LabSignatory.findOne(tenantQuery(req, {})).sort({ createdAt: 1 });
      if (defaultSig) resolvedSigId = defaultSig._id;
    }
    const resolvedTechId = technicianId !== undefined ? (technicianId || null) : request.report?.technicianId;

    request.report = {
      ...request.report,
      notes: notes !== undefined ? notes : request.report?.notes,
      remarks: remarks !== undefined ? remarks : request.report?.remarks,
      advice: advice !== undefined ? advice : request.report?.advice,
      interpretation: interpretation !== undefined ? interpretation : request.report?.interpretation,
      testInterpretations: testInterpretations !== undefined ? testInterpretations : request.report?.testInterpretations,
      testHeadingPrintMap: testHeadingPrintMap !== undefined ? testHeadingPrintMap : request.report?.testHeadingPrintMap,
      printInterpretation: printInterpretation !== undefined ? Boolean(printInterpretation) : request.report?.printInterpretation,
      notesLabel: notesLabel !== undefined ? notesLabel : request.report?.notesLabel,
      remarksLabel: remarksLabel !== undefined ? remarksLabel : request.report?.remarksLabel,
      adviceLabel: adviceLabel !== undefined ? adviceLabel : request.report?.adviceLabel,
      interpretationLabel: interpretationLabel !== undefined ? interpretationLabel : request.report?.interpretationLabel,
      customSections: customSections !== undefined ? customSections : request.report?.customSections,
      parameters: parameters !== undefined ? parameters : request.report?.parameters,
      dynamicFields: isDiagnosis
        ? (dynamicFields !== undefined ? dynamicFields : request.report?.dynamicFields)
        : request.report?.dynamicFields,
      dynamicTemplateId: isDiagnosis
        ? (dynamicTemplateId !== undefined ? dynamicTemplateId : request.report?.dynamicTemplateId)
        : request.report?.dynamicTemplateId,
      signatoryId: resolvedSigId,
      technicianId: resolvedTechId,
      collectedDate: collectedDate !== undefined ? collectedDate : request.report?.collectedDate,
      collectedTime: collectedTime !== undefined ? collectedTime : request.report?.collectedTime,
      receivedDate: receivedDate !== undefined ? receivedDate : request.report?.receivedDate,
      receivedTime: receivedTime !== undefined ? receivedTime : request.report?.receivedTime,
      reportedDate: reportedDate !== undefined ? reportedDate : request.report?.reportedDate,
      reportedTime: reportedTime !== undefined ? reportedTime : request.report?.reportedTime,
      registeredDate: registeredDate !== undefined ? registeredDate : request.report?.registeredDate,
      registeredTime: registeredTime !== undefined ? registeredTime : request.report?.registeredTime,
      updatedBy: req.user._id,
      updatedAt: new Date(),
      createdBy: request.report?.createdBy || req.user._id
    };

    request.reportStatus = 'In Progress';
    request.status = 'testing_in_progress';

    await request.save();

    const populated = await request.populate([
      { path: 'patientId', select: 'uhid patientName mobile gender dob address department appointmentDate slot' },
      { path: 'doctorId', select: 'doctorName username department' },
      { path: 'assignedAssistantId', select: 'username doctorName mobile' },
      { path: 'collectedBy', select: 'username doctorName mobile' },
      { path: 'cancelledBy', select: 'username doctorName mobile' },
      { path: 'report.signatoryId', select: 'name designation qualification signatureImageUrl roleType' },
      { path: 'report.technicianId', select: 'name designation qualification signatureImageUrl roleType' }
    ]);
    res.json(populated);
  } catch (error) {
    console.error('Save Draft Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

const generateReport = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid lab request ID format' });
    }
    const request = await LabRequest.findOne(tenantQuery(req, { _id: req.params.id }))
      .populate('patientId')
      .populate('report.signatoryId')
      .populate('report.technicianId');
    if (!request) return res.status(404).json({ message: 'Lab request not found' });

    if (request.sampleStatus !== 'Sample Collected' && request.sampleStatus !== 'Sample Submitted') {
      request.sampleStatus = 'Sample Collected';
      if (!request.sampleCollectionDate) {
        request.sampleCollectionDate = new Date();
      }
    }

    const { notes, remarks, advice, interpretation, testInterpretations, testHeadingPrintMap, notesLabel, remarksLabel, adviceLabel, interpretationLabel, customSections, printInterpretation, parameters, signatoryId, technicianId, dynamicFields, dynamicTemplateId, collectedDate, collectedTime, receivedDate, receivedTime, reportedDate, reportedTime, registeredDate, registeredTime, referredBy, patientUpdates } = req.body;

    if (patientUpdates && request.patientId) {
      const pId = request.patientId._id || request.patientId;
      const pSet = {};
      if (patientUpdates.patientName && String(patientUpdates.patientName).trim()) {
        pSet.patientName = String(patientUpdates.patientName).trim();
        if (request.patientId && typeof request.patientId === 'object') request.patientId.patientName = pSet.patientName;
      }
      if (patientUpdates.gender && ['Male', 'Female', 'Other'].includes(patientUpdates.gender)) {
        pSet.gender = patientUpdates.gender;
        if (request.patientId && typeof request.patientId === 'object') request.patientId.gender = pSet.gender;
      }
      if (patientUpdates.age !== undefined && patientUpdates.age !== '' && !isNaN(Number(patientUpdates.age))) {
        const yrs = Math.max(0, Math.min(125, Number(patientUpdates.age)));
        const birthYear = new Date().getFullYear() - yrs;
        pSet.dob = new Date(birthYear, 0, 1);
        if (request.patientId && typeof request.patientId === 'object') request.patientId.dob = pSet.dob;
      }
      if (Object.keys(pSet).length > 0) {
        await Patient.findByIdAndUpdate(pId, { $set: pSet });
      }
    }
    if (referredBy !== undefined) {
      const refStr = String(referredBy || '').trim();
      request.remarks = refStr ? `Referred by: ${refStr}` : '';
    }

    const diagnosisTest = await findDiagnosisTestForRequest(req, request);
    const isDiagnosis = Boolean(diagnosisTest);

    let resolvedDynamicFields = dynamicFields !== undefined ? dynamicFields : request.report?.dynamicFields;
    let resolvedParameters = parameters;
    let resolvedTemplate = null;

    if (isDiagnosis) {
      resolvedTemplate = dynamicTemplateId
        ? await DiagnosisTemplate.findOne(tenantQuery(req, { _id: dynamicTemplateId }))
        : await DiagnosisTemplate.findOne(tenantQuery(req, { testId: diagnosisTest._id }));

      if (!resolvedTemplate || !resolvedTemplate.isActive) {
        return res.status(400).json({ message: 'No active diagnosis template found for this test.' });
      }

      if (!resolvedDynamicFields || typeof resolvedDynamicFields !== 'object') {
        return res.status(400).json({ message: 'Diagnosis report data is missing.' });
      }

      // Diagnosis reports do not require parameter-based results.
      if (!Array.isArray(resolvedParameters)) {
        resolvedParameters = Array.isArray(request.report?.parameters) ? request.report.parameters : [];
      }
    } else {
      if (!resolvedParameters || !Array.isArray(resolvedParameters) || resolvedParameters.length === 0) {
        resolvedParameters = Array.isArray(request.report?.parameters) ? request.report.parameters : [];
      }

      resolvedParameters = resolvedParameters.map(param => ({
        ...param,
        value: (param.value !== undefined && param.value !== null && param.value.toString().trim() !== '') ? param.value : '-'
      }));
    }

    let signatoryObj = null;
    let sigId = signatoryId || request.report?.signatoryId;
    if (!sigId) {
      const defaultSig = await LabSignatory.findOne(tenantQuery(req, { roleType: { $ne: 'technician' } })).sort({ createdAt: 1 })
        || await LabSignatory.findOne(tenantQuery(req, {})).sort({ createdAt: 1 });
      if (defaultSig) {
        sigId = defaultSig._id;
      }
    }
    if (sigId) {
      signatoryObj = await LabSignatory.findById(sigId);
    }
    const techId = technicianId !== undefined ? (technicianId || null) : request.report?.technicianId;

    const now = new Date();
    const completionDate = now;
    const completionTime = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

    request.report = {
      ...request.report,
      notes: notes !== undefined ? notes : request.report?.notes,
      remarks: remarks !== undefined ? remarks : request.report?.remarks,
      advice: advice !== undefined ? advice : request.report?.advice,
      interpretation: interpretation !== undefined ? interpretation : request.report?.interpretation,
      testInterpretations: testInterpretations !== undefined ? testInterpretations : request.report?.testInterpretations,
      testHeadingPrintMap: testHeadingPrintMap !== undefined ? testHeadingPrintMap : request.report?.testHeadingPrintMap,
      printInterpretation: printInterpretation !== undefined ? Boolean(printInterpretation) : request.report?.printInterpretation,
      notesLabel: notesLabel !== undefined ? notesLabel : request.report?.notesLabel,
      remarksLabel: remarksLabel !== undefined ? remarksLabel : request.report?.remarksLabel,
      adviceLabel: adviceLabel !== undefined ? adviceLabel : request.report?.adviceLabel,
      interpretationLabel: interpretationLabel !== undefined ? interpretationLabel : request.report?.interpretationLabel,
      customSections: customSections !== undefined ? customSections : request.report?.customSections,
      parameters: isDiagnosis ? resolvedParameters : resolvedParameters,
      dynamicFields: isDiagnosis ? resolvedDynamicFields : request.report?.dynamicFields,
      dynamicTemplateId: isDiagnosis ? resolvedTemplate?._id : request.report?.dynamicTemplateId,
      signatoryId: sigId,
      technicianId: techId,
      collectedDate: collectedDate !== undefined ? collectedDate : request.report?.collectedDate,
      collectedTime: collectedTime !== undefined ? collectedTime : request.report?.collectedTime,
      receivedDate: receivedDate !== undefined ? receivedDate : request.report?.receivedDate,
      receivedTime: receivedTime !== undefined ? receivedTime : request.report?.receivedTime,
      reportedDate: reportedDate !== undefined ? reportedDate : request.report?.reportedDate,
      reportedTime: reportedTime !== undefined ? reportedTime : request.report?.reportedTime,
      registeredDate: registeredDate !== undefined ? registeredDate : request.report?.registeredDate,
      registeredTime: registeredTime !== undefined ? registeredTime : request.report?.registeredTime,
      generatedBy: req.user._id,
      generatedAt: now,
      isLocked: true,
      completionDate,
      completionTime,
      createdBy: request.report?.createdBy || req.user._id,
      updatedBy: req.user._id,
      updatedAt: now
    };

    request.reportStatus = req.body.reportStatus || 'Completed';
    request.status = 'completed';

    request.statusHistory.push({
      status: request.reportStatus,
      assistantId: req.user._id,
      assistantName: req.user.doctorName || req.user.username,
      notes: request.reportStatus === 'Signed off' ? 'Report signed off and locked.' : 'Report generated and locked.'
    });

    await request.save();

    const patient = request.patientId;

    const requestTests = request.tests || [];
    const testMasters = await LabTest.find(tenantQuery(req, {
      $or: [
        { testKey: { $in: requestTests.map(normalizeKey) } },
        { title: { $in: requestTests } },
        { test: { $in: requestTests } }
      ]
    }));
    const testMasterByKey = new Map(testMasters.map((test) => [test.testKey, test]));
    const testCategory = requestTests
      .map((testName) => testMasterByKey.get(normalizeKey(testName))?.category)
      .filter(Boolean)
      .filter((category, index, list) => list.indexOf(category) === index)
      .join(', ');

    const pdfFileName = `${sanitizePatientName(patient.patientName)}_${request.labId}.pdf`;

    const historyPayload = {
      hospitalId: req.user.hospitalId,
      patientId: patient._id,
      uhid: patient.uhid,
      labId: request.labId,
      testName: requestTests.join(', '),
      testCategory: testCategory,
      reportData: {
        parameters: request.report.parameters || [],
        dynamicFields: request.report.dynamicFields,
        dynamicTemplateId: request.report.dynamicTemplateId,
        remarks: request.report.remarks || '',
        notes: request.report.notes || '',
        interpretation: request.report.interpretation || '',
        signatory: signatoryObj ? {
          name: signatoryObj.name,
          designation: signatoryObj.designation,
          qualification: signatoryObj.qualification,
          signatureImageUrl: signatoryObj.signatureImageUrl
        } : undefined
      },
      generatedBy: req.user._id,
      generatedByName: req.user.doctorName || req.user.username,
      generatedDate: completionDate,
      generatedTime: completionTime,
      pdfFileRef: pdfFileName,
      reportStatus: 'Completed'
    };

    await PatientHistory.deleteMany({ labId: request.labId });
    await new PatientHistory(historyPayload).save();

    // Store pdfFileRef on the request.report for future reference (backward compatible)
    request.report = request.report || {};
    request.report.pdfFileRef = pdfFileName;
    await request.save();

    const populated = await request.populate([
      { path: 'patientId', select: 'uhid patientName mobile gender dob address department appointmentDate slot' },
      { path: 'doctorId', select: 'doctorName username department' },
      { path: 'assignedAssistantId', select: 'username doctorName mobile' },
      { path: 'collectedBy', select: 'username doctorName mobile' },
      { path: 'cancelledBy', select: 'username doctorName mobile' },
      { path: 'report.signatoryId', select: 'name designation qualification signatureImageUrl roleType' },
      { path: 'report.technicianId', select: 'name designation qualification signatureImageUrl roleType' }
    ]);
    res.json(populated);
  } catch (error) {
    console.error('Generate Report Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

const deliverReport = async (req, res) => {
  try {
    const request = await LabRequest.findOne(tenantQuery(req, { _id: req.params.id }));
    if (!request) return res.status(404).json({ message: 'Lab request not found' });

    if (request.reportStatus !== 'Completed') {
      return res.status(400).json({ message: 'Report must be completed/generated before marking as delivered.' });
    }

    const now = new Date();
    const deliveryDate = now;
    const deliveryTime = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

    request.reportStatus = 'Delivered';
    request.status = 'completed';

    request.report = {
      ...request.report,
      deliveredBy: req.user._id,
      deliveredAt: now,
      deliveryDate,
      deliveryTime
    };

    request.statusHistory.push({
      status: 'Delivered',
      assistantId: req.user._id,
      assistantName: req.user.doctorName || req.user.username,
      notes: 'Report marked as delivered.'
    });

    await request.save();

    await PatientHistory.findOneAndUpdate(
      { labId: request.labId },
      { reportStatus: 'Delivered' }
    );

    const populated = await request.populate([
      { path: 'patientId', select: 'uhid patientName mobile gender dob address department appointmentDate slot' },
      { path: 'doctorId', select: 'doctorName username department' },
      { path: 'assignedAssistantId', select: 'username doctorName mobile' },
      { path: 'collectedBy', select: 'username doctorName mobile' },
      { path: 'cancelledBy', select: 'username doctorName mobile' },
      { path: 'report.signatoryId', select: 'name designation qualification signatureImageUrl roleType' },
      { path: 'report.technicianId', select: 'name designation qualification signatureImageUrl roleType' }
    ]);
    res.json(populated);
  } catch (error) {
    console.error('Deliver Report Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

const unlockReport = async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Access denied. Only admin can unlock reports.' });
    }

    const request = await LabRequest.findOne(tenantQuery(req, { _id: req.params.id }));
    if (!request) return res.status(404).json({ message: 'Lab request not found' });

    request.report = {
      ...request.report,
      isLocked: false
    };

    request.statusHistory.push({
      status: 'Unlocked',
      assistantId: req.user._id,
      assistantName: req.user.doctorName || req.user.username,
      notes: 'Report unlocked by admin.'
    });

    await request.save();

    const populated = await request.populate([
      { path: 'patientId', select: 'uhid patientName mobile gender dob address department appointmentDate slot' },
      { path: 'doctorId', select: 'doctorName username department' },
      { path: 'assignedAssistantId', select: 'username doctorName mobile' },
      { path: 'collectedBy', select: 'username doctorName mobile' },
      { path: 'cancelledBy', select: 'username doctorName mobile' },
      { path: 'report.signatoryId', select: 'name designation qualification signatureImageUrl roleType' },
      { path: 'report.technicianId', select: 'name designation qualification signatureImageUrl roleType' }
    ]);
    res.json(populated);
  } catch (error) {
    console.error('Unlock Report Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

const getPatientHistory = async (req, res) => {
  try {
    const query = tenantQuery(req);

    if (req.query.q) {
      const patients = await Patient.find({
        $or: [
          { uhid: { $regex: req.query.q, $options: 'i' } },
          { patientName: { $regex: req.query.q, $options: 'i' } },
          { mobile: { $regex: req.query.q, $options: 'i' } }
        ]
      }).select('_id');
      const patientIds = patients.map(p => p._id);
      query.$or = [
        { labId: { $regex: req.query.q, $options: 'i' } },
        { patientId: { $in: patientIds } }
      ];
    }

    const histories = await PatientHistory.find(query)
      .populate('patientId')
      .populate('generatedBy', 'username doctorName')
      .sort({ createdAt: -1 });

    res.json(histories);
  } catch (error) {
    console.error('Get Patient History Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

const collectReport = async (req, res) => {
  try {
    const request = await LabRequest.findOne(tenantQuery(req, { _id: req.params.id }));
    if (!request) return res.status(404).json({ message: 'Lab request not found' });

    if (request.reportStatus !== 'Completed' && request.reportStatus !== 'Delivered') {
      return res.status(400).json({ message: 'Report must be completed/generated before marking as collected.' });
    }

    const now = new Date();
    const collectedDate = now;
    const collectedTime = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

    request.report.collectionStatus = 'Collected';
    request.report.collectedBy = req.user._id;
    request.report.collectedAt = now;
    request.report.collectedDate = collectedDate;
    request.report.collectedTime = collectedTime;

    request.reportStatus = 'Delivered';
    request.status = 'completed';

    request.statusHistory.push({
      status: 'Report Collected',
      assistantId: req.user._id,
      assistantName: req.user.doctorName || req.user.username,
      notes: 'Report collected by patient.'
    });

    await request.save();

    await PatientHistory.findOneAndUpdate(
      { labId: request.labId },
      {
        reportStatus: 'Delivered',
        reportCollectionStatus: 'Collected',
        reportCollectedBy: req.user._id,
        reportCollectedByName: req.user.doctorName || req.user.username,
        reportCollectedAt: now,
        reportCollectedTime: collectedTime
      }
    );

    const populated = await request.populate([
      { path: 'patientId', select: 'uhid patientName mobile gender dob address department appointmentDate slot' },
      { path: 'doctorId', select: 'doctorName username department' },
      { path: 'assignedAssistantId', select: 'username doctorName mobile' },
      { path: 'collectedBy', select: 'username doctorName mobile' },
      { path: 'cancelledBy', select: 'username doctorName mobile' },
      { path: 'report.signatoryId', select: 'name designation qualification signatureImageUrl roleType' },
      { path: 'report.technicianId', select: 'name designation qualification signatureImageUrl roleType' }
    ]);
    res.json(populated);
  } catch (error) {
    console.error('Collect Report Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

const createDirectLabRequest = async (req, res) => {
  try {
    const {
      patientId,
      tests,
      collectionType,
      bookingDate,
      remarks,
      paymentMode,
      discountPercent,
      discountAmount: rawDiscountAmount,
      amountReceived,
      doctorId
    } = req.body;

    if (!patientId) {
      return res.status(400).json({ message: 'Patient ID is required' });
    }

    const testList = Array.isArray(tests) ? tests : (tests ? [tests] : []);
    if (testList.length === 0) {
      return res.status(400).json({ message: 'At least one test must be selected' });
    }

    let expandedTestList = [];
    let itemizedEntries = [];
    let baseTotal = 0;
    const targetHospitalId = resolveTargetHospitalId(req);

    for (const testName of testList) {
      const pkgFilter = {
        $or: [
          { name: { $regex: `^${escapeRegex(testName)}$`, $options: 'i' } },
          { code: { $regex: `^${escapeRegex(testName)}$`, $options: 'i' } }
        ]
      };
      const pkg = (targetHospitalId
        ? await LabPackage.findOne({ hospitalId: targetHospitalId, ...pkgFilter })
        : null) || await LabPackage.findOne(combineAnd(hospitalReadScope(targetHospitalId), pkgFilter));

      if (pkg && Array.isArray(pkg.tests) && pkg.tests.length > 0) {
        const pkgPrice = Number(pkg.price || 0);
        baseTotal += pkgPrice;
        itemizedEntries.push({
          name: pkg.name || testName,
          category: 'Package',
          basePrice: pkgPrice,
          taxPercentage: 0,
          taxAmount: 0,
          totalAmount: pkgPrice
        });
        pkg.tests.forEach(pt => {
          const ptName = pt.testName || pt.name || pt.title;
          if (ptName && !expandedTestList.includes(ptName)) {
            expandedTestList.push(ptName);
          }
        });
      } else {
        expandedTestList.push(testName);
        const nameFilter = {
          $or: [
            { title: { $regex: `^${escapeRegex(testName)}$`, $options: 'i' } },
            { test: { $regex: `^${escapeRegex(testName)}$`, $options: 'i' } }
          ]
        };
        const testDoc = (targetHospitalId
          ? await LabTest.findOne({ hospitalId: targetHospitalId, ...nameFilter })
          : null) || await LabTest.findOne(combineAnd(hospitalReadScope(targetHospitalId), nameFilter));

        const itemPrice = testDoc ? Number(testDoc.basePrice ?? testDoc.totalAmount ?? 0) : 0;
        baseTotal += itemPrice;
        itemizedEntries.push({
          name: testDoc?.title || testName,
          category: testDoc?.category || 'Lab',
          basePrice: itemPrice,
          taxPercentage: 0,
          taxAmount: 0,
          totalAmount: itemPrice
        });
      }
    }

    if (expandedTestList.length === 0) {
      expandedTestList = testList;
    }

    // Robust Patient Resolution
    let patient = null;
    const rawPatientId = patientId || req.body.patientId || req.body.id;
    const expectedName = (req.body.patientName || `${req.body.firstName || ''} ${req.body.lastName || ''}`).trim();
    const pMobile = (req.body.patientMobile || req.body.mobile || '').trim();
    const pUhid = (req.body.uhid || '').trim();
    const pAadhaar = (req.body.aadhaar || '').trim();

    if (rawPatientId && mongoose.Types.ObjectId.isValid(rawPatientId)) {
      const directPatient = await Patient.findById(rawPatientId);
      if (directPatient && (!expectedName || isSamePatientName(directPatient.patientName, expectedName))) {
        patient = directPatient;
      } else if (!directPatient) {
        // Check if rawPatientId is a Visit ID
        const visit = await Visit.findById(rawPatientId);
        if (visit && visit.patientId) {
          const visitPatient = await Patient.findById(visit.patientId);
          if (visitPatient && (!expectedName || isSamePatientName(visitPatient.patientName, expectedName))) {
            patient = visitPatient;
          }
        }
      }
    }

    if (!patient && pUhid) {
      const uhidPatient = await Patient.findOne({ uhid: pUhid });
      if (uhidPatient && (!expectedName || isSamePatientName(uhidPatient.patientName, expectedName))) {
        patient = uhidPatient;
      }
    }

    if (!patient && pMobile && pMobile.length >= 4) {
      const mobileQuery = { mobile: pMobile };
      if (req.user?.hospitalId) mobileQuery.hospitalId = req.user.hospitalId;
      const candidates = await Patient.find(mobileQuery).sort({ createdAt: -1 });
      if (candidates.length > 0) {
        if (expectedName) {
          patient = candidates.find(c => isSamePatientName(c.patientName, expectedName)) || null;
        } else {
          patient = candidates[0];
        }
      }
    }

    // If still not found and patient name is provided, auto-create a brand new patient record with a newly generated UHID
    if (!patient && expectedName) {
      const genUhid = await generateUhid(pAadhaar);
      let cleanDob = req.body.dob ? new Date(req.body.dob) : null;
      if (!cleanDob || isNaN(cleanDob.getTime())) {
        const ageNum = parseInt(req.body.age || req.body.ageYears, 10) || 30;
        const birthYear = new Date().getFullYear() - ageNum;
        cleanDob = new Date(`${birthYear}-01-01`);
      }

      patient = await Patient.create({
        hospitalId: req.user?.hospitalId,
        uhid: genUhid,
        patientName: expectedName,
        gender: req.body.gender || 'Male',
        dob: cleanDob,
        mobile: pMobile || '9999999999',
        email: req.body.email || '',
        address: req.body.address || 'Not specified',
        aadhaar: pAadhaar || '',
        createdBy: req.user?._id
      });
    }

    if (!patient) {
      return res.status(404).json({ message: 'Patient record not found. Please verify patient registration.' });
    }

    const resolvedPatientId = patient._id;
    const resolvedDoctorId = doctorId || req.user._id;

    let labReq;
    if (req.body.labRequestId) {
      labReq = await LabRequest.findById(req.body.labRequestId);
    }

    if (labReq) {
      labReq.tests = expandedTestList;
      if (remarks) labReq.remarks = remarks;
      await labReq.save();
    } else {
      // Create LabRequest document
      labReq = new LabRequest({
        hospitalId: req.user.hospitalId || patient.hospitalId,
        patientId: resolvedPatientId,
        doctorId: resolvedDoctorId,
        tests: expandedTestList,
        collectionType: collectionType === 'Home Sample Collection' ? 'Home Sample Collection' : 'Lab Visit',
        bookingDate: bookingDate ? new Date(bookingDate) : new Date(),
        remarks: remarks || '',
        sampleStatus: 'Not Collected',
        reportStatus: 'Pending',
        status: 'pending'
      });

      await labReq.save();
    }

    // Detect if patient is currently admitted in IPD
    const IpdAdmission = require('../models/IpdAdmission');
    const activeAdmission = await IpdAdmission.findOne({
      ...(req.user?.hospitalId ? { hospitalId: req.user.hospitalId } : {}),
      ...(req.body.ipdAdmissionId ? { _id: req.body.ipdAdmissionId } : { patientId: patient._id, status: 'Admitted' })
    }).select('_id ipdNumber status').lean();
    const isIpdPatient = Boolean(req.body.isIpd || req.body.ipdAdmissionId || activeAdmission);

    // Map Payment Mode string to schema enum
    let mappedPaymentMethod = 'Cash';
    if (paymentMode === 'Card') mappedPaymentMethod = 'Credit Card';
    else if (paymentMode === 'Bank Transfer') mappedPaymentMethod = 'Net Banking';
    else if (['Cash', 'UPI', 'Credit Card', 'Debit Card', 'Net Banking', 'Cheque'].includes(paymentMode)) {
      mappedPaymentMethod = paymentMode;
    }

    const explicitDiscAmt = rawDiscountAmount !== undefined && rawDiscountAmount !== null && rawDiscountAmount !== ''
      ? Math.min(baseTotal, Math.max(0, Number(rawDiscountAmount) || 0))
      : null;
    const discPct = explicitDiscAmt !== null
      ? (baseTotal > 0 ? Number(((explicitDiscAmt / baseTotal) * 100).toFixed(6)) : 0)
      : (Number(discountPercent) || 0);
    const discountAmount = explicitDiscAmt !== null ? explicitDiscAmt : (baseTotal * discPct) / 100;
    const netTotal = Math.max(0, baseTotal - discountAmount);

    // Default IPD lab bills to Credit (Unpaid, paid = 0) unless an explicit amountReceived > 0 is provided
    const hasExplicitReceived = amountReceived !== undefined && amountReceived !== null && amountReceived !== '';
    let paid = hasExplicitReceived ? Math.max(0, Number(amountReceived) || 0) : (isIpdPatient ? 0 : netTotal);
    if (paymentMode === 'Credit' && !hasExplicitReceived) {
      paid = 0;
    }
    paid = Math.min(netTotal, paid);
    const due = Math.max(0, Number((netTotal - paid).toFixed(2)));
    const paymentStatus = due <= 0 ? 'Paid' : (paid > 0 ? 'Partial' : 'Unpaid');

    let bill;
    try {
      bill = await LabBill.create({
        hospitalId: req.user.hospitalId || patient.hospitalId,
        labRequestId: labReq._id,
        labId: labReq.labId,
        patientId: resolvedPatientId,
        doctorId: resolvedDoctorId,
        createdBy: req.user._id,
        testDetails: itemizedEntries,
        baseAmount: baseTotal,
        taxPercentage: 0,
        taxAmount: 0,
        totalAmount: netTotal,
        paidAmount: paid,
        dueAmount: due,
        paymentStatus,
        isIpd: isIpdPatient,
        admissionId: activeAdmission?._id || req.body.ipdAdmissionId || null,
        ipdNumber: activeAdmission?.ipdNumber || req.body.ipdNumber || '',
        payments: paid > 0 ? [{
          amount: paid,
          paymentMethod: mappedPaymentMethod,
          receivedBy: req.user._id,
          receivedByName: req.user.doctorName || req.user.username || 'Staff',
          date: new Date()
        }] : []
      });

      // Synchronize into Hospital Billing Module (Billing Invoices)
      if (bill) {
        try {
          const billingItems = (itemizedEntries.length > 0
            ? itemizedEntries
            : (expandedTestList && expandedTestList.length > 0 ? expandedTestList : ['Lab Test Investigation']).map(n => ({
              name: n,
              totalAmount: Math.round(baseTotal / (expandedTestList.length || 1))
            }))
          ).map(entry => {
            const itemPrice = Number(entry.totalAmount ?? entry.basePrice ?? 0);
            return {
              category: 'Lab',
              date: new Date().toLocaleDateString('en-GB'),
              description: `Lab Test: ${entry.name}`,
              price: itemPrice,
              quantity: 1,
              total: itemPrice,
              sourceId: bill._id,
              sourceModel: 'LabBill'
            };
          });

          const patientAge = patient.age || (patient.dob ? Math.floor((new Date() - new Date(patient.dob)) / (365.25 * 24 * 60 * 60 * 1000)) : undefined);

          const syncedBilling = new Billing({
            hospitalId: req.user.hospitalId || patient.hospitalId,
            patientId: patient._id,
            uhid: patient.uhid,
            patientName: patient.patientName || '',
            patientMobile: patient.mobile || '',
            patientGender: patient.gender || '',
            patientAge,
            doctorName: req.user.doctorName || req.user.username || 'Lab Specialist',
            billType: 'Lab',
            items: billingItems,
            subtotal: baseTotal,
            gstPercentage: 0,
            gstAmount: 0,
            discountPercentage: discPct,
            discountAmount: discountAmount,
            grandTotal: netTotal,
            paymentMode: (paid <= 0 && due > 0) ? 'Credit' : (mappedPaymentMethod || 'Cash'),
            remarks: remarks || `Lab Invoice for ${labReq.labId}`,
            amountPaid: paid,
            dueAmount: due,
            paymentStatus: paymentStatus === 'Paid' ? 'Paid' : (paid > 0 ? 'Partially Paid' : 'Unpaid'),
            status: 'Final',
            invoiceNo: bill.billNo || labReq.labId,
            billNo: bill.billNo || labReq.labId,
            payments: paid > 0 ? [{
              paymentNo: 'PMT-1',
              amount: paid,
              paymentMode: mappedPaymentMethod || 'Cash',
              paidAt: new Date(),
              receivedBy: req.user._id,
              receivedByName: req.user.doctorName || req.user.username || 'Staff',
              dueBeforePayment: netTotal,
              dueAfterPayment: due,
              remarks: 'Direct Lab payment'
            }] : [],
            auditTrail: [{
              action: 'Finalized',
              performedBy: req.user._id,
              performedByName: req.user.username || 'Staff',
              timestamp: new Date(),
              remarks: `Lab bill created (${paymentStatus}). Paid: ₹${paid}, Due: ₹${due}`
            }],
            createdBy: req.user._id,
            updatedBy: req.user._id
          });

          await syncedBilling.save();
        } catch (syncErr) {
          console.warn('Billing sync notice:', syncErr.message);
        }
      }
    } catch (billErr) {
      console.warn('Bill creation notice:', billErr);
    }

    // Synchronize Visit record for Patient List in Reception module
    try {
      const today = new Date();
      const todayStr = today.toISOString().split('T')[0];
      const datePart = todayStr.replace(/-/g, '');
      const prefix = `REG-${datePart}-`;
      const lastVisit = await Visit.findOne({
        ...(req.user?.hospitalId ? { hospitalId: req.user.hospitalId } : {}),
        registrationNumber: { $regex: `^${prefix}` }
      }).sort({ registrationNumber: -1 });

      let seq = 1;
      if (lastVisit && lastVisit.registrationNumber) {
        const lastSeq = parseInt(lastVisit.registrationNumber.split('-').pop(), 10);
        if (!isNaN(lastSeq)) seq = lastSeq + 1;
      }
      const regNumber = `${prefix}${String(seq).padStart(4, '0')}`;

      const visitCount = await Visit.countDocuments({
        patientId: patient._id,
        ...(req.user?.hospitalId ? { hospitalId: req.user.hospitalId } : {})
      });

      const visitPaymentMode = (paid <= 0 && due > 0)
        ? 'Credit'
        : (['Cash', 'UPI', 'Card', 'Credit Card', 'Debit Card', 'Net Banking', 'Split', 'Mixed Payment'].includes(mappedPaymentMethod)
            ? mappedPaymentMethod
            : 'Cash');
      const visitPaymentStatus = due <= 0 ? 'Paid' : (paid > 0 ? 'Partial' : 'Not Paid');

      const labFee = typeof netTotal === 'number' && !isNaN(netTotal) ? netTotal : (baseTotal || 0);
      const labGross = typeof baseTotal === 'number' && !isNaN(baseTotal) ? baseTotal : labFee;
      const labDiscount = typeof discountAmount === 'number' && !isNaN(discountAmount) ? discountAmount : 0;
      const labBillNumber = bill?.billNo || labReq?.labId || null;

      const existingPendingLabVisit = await Visit.findOne({
        ...(req.user?.hospitalId ? { hospitalId: req.user.hospitalId } : {}),
        patientId: patient._id,
        visitType: 'Lab',
        $or: [{ billNumber: null }, { billNumber: '' }, { billNumber: { $exists: false } }]
      }).sort({ createdAt: -1 });

      if (existingPendingLabVisit) {
        existingPendingLabVisit.consultationStatus = 'completed';
        existingPendingLabVisit.opdFee = labFee;
        existingPendingLabVisit.grossOpdFee = labGross;
        existingPendingLabVisit.discountAmount = labDiscount;
        existingPendingLabVisit.discountType = labDiscount > 0 ? (discPct > 0 ? 'percent' : 'amount') : 'none';
        existingPendingLabVisit.discountValue = labDiscount > 0 ? (discPct > 0 ? discPct : labDiscount) : 0;
        existingPendingLabVisit.netOpdFee = labFee;
        existingPendingLabVisit.paidAmount = paid;
        existingPendingLabVisit.dueAmount = due;
        existingPendingLabVisit.paymentStatus = visitPaymentStatus;
        existingPendingLabVisit.paymentMode = visitPaymentMode;
        existingPendingLabVisit.billNumber = labBillNumber;
        await existingPendingLabVisit.save();
      } else {
        const labVisit = new Visit({
          hospitalId: req.user?.hospitalId || patient.hospitalId,
          patientId: patient._id,
          uhid: patient.uhid,
          registrationNumber: regNumber,
          registrationDate: new Date(),
          visitType: 'Lab',
          department: 'Laboratory',
          doctorId: resolvedDoctorId,
          doctorName: req.user?.doctorName || req.user?.username || '',
          appointmentDate: todayStr,
          slot: 'Lab Walk-in',
          appointmentNumber: 1,
          appointmentDateSeq: todayStr,
          appointmentDept: 'Laboratory',
          appointmentDoctorId: resolvedDoctorId,
          consultationStatus: 'completed',
          visitNumber: visitCount + 1,
          createdBy: req.user?._id,
          opdFee: labFee,
          grossOpdFee: labGross,
          discountAmount: labDiscount,
          discountType: labDiscount > 0 ? (discPct > 0 ? 'percent' : 'amount') : 'none',
          discountValue: labDiscount > 0 ? (discPct > 0 ? discPct : labDiscount) : 0,
          netOpdFee: labFee,
          paidAmount: paid,
          dueAmount: due,
          paymentStatus: visitPaymentStatus,
          paymentMode: visitPaymentMode,
          billNumber: labBillNumber
        });

        await labVisit.save();
      }
    } catch (visitErr) {
      console.warn('Lab visit creation notice:', visitErr.message);
    }

    res.status(201).json({
      message: 'Lab request generated successfully',
      requestId: labReq._id,
      labId: labReq.labId,
      billNo: bill ? bill.billNo : labReq.labId,
      request: labReq,
      bill
    });
  } catch (error) {
    console.error('Create Direct Lab Request Error:', error);
    res.status(500).json({ message: error.message || 'Server error' });
  }
};

const getRecommendedTests = async (req, res) => {
  try {
    const { patientId } = req.params;
    const latestConsultation = await Consultation.findOne(tenantQuery(req, { patientId }))
      .sort({ createdAt: -1 })
      .populate('doctorId', 'doctorName username department');

    if (!latestConsultation) {
      return res.json({ recommendedTests: [], consultation: null });
    }

    res.json({
      recommendedTests: latestConsultation.tests || [],
      consultation: {
        _id: latestConsultation._id,
        doctorId: latestConsultation.doctorId?._id,
        doctorName: latestConsultation.doctorId?.doctorName || latestConsultation.doctorId?.username,
        department: latestConsultation.doctorId?.department,
        createdAt: latestConsultation.createdAt
      }
    });
  } catch (error) {
    console.error('Get Recommended Tests Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

const getBills = async (req, res) => {
  try {
    const query = tenantQuery(req);
    if (req.query.paymentStatus) query.paymentStatus = req.query.paymentStatus;

    if (req.query.startDate || req.query.endDate) {
      query.createdAt = {};
      if (req.query.startDate) query.createdAt.$gte = new Date(req.query.startDate);
      if (req.query.endDate) {
        const end = new Date(req.query.endDate);
        end.setHours(23, 59, 59, 999);
        query.createdAt.$lte = end;
      }
    }

    if (req.query.q) {
      const patients = await Patient.find({
        $or: [
          { uhid: { $regex: req.query.q, $options: 'i' } },
          { patientName: { $regex: req.query.q, $options: 'i' } },
          { mobile: { $regex: req.query.q, $options: 'i' } }
        ]
      }).select('_id');
      const patientIds = patients.map(p => p._id);

      query.$or = [
        { billNo: { $regex: req.query.q, $options: 'i' } },
        { labId: { $regex: req.query.q, $options: 'i' } },
        { patientId: { $in: patientIds } }
      ];
    }

    const bills = await LabBill.find(query)
      .populate('patientId', 'uhid patientName mobile gender dob address')
      .populate('doctorId', 'doctorName username department mobile')
      .populate('labRequestId', 'tests labId')
      .populate('payments.receivedBy', 'username doctorName')
      .sort({ createdAt: -1 });

    res.json(bills);
  } catch (error) {
    console.error('Get Bills Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

const receivePayment = async (req, res) => {
  try {
    const { amount, paymentMethod, transactionRef, remarks } = req.body;
    if (amount === undefined || amount === null || Number(amount) <= 0) {
      return res.status(400).json({ message: 'Payment amount must be greater than zero.' });
    }
    if (!paymentMethod) {
      return res.status(400).json({ message: 'Payment method is required.' });
    }

    const bill = await LabBill.findOne(tenantQuery(req, { _id: req.params.id }));
    if (!bill) {
      return res.status(404).json({ message: 'Billing record not found.' });
    }

    const receiveAmt = Number(amount);
    if (receiveAmt > bill.dueAmount) {
      return res.status(400).json({ message: `Cannot receive Rs. ${receiveAmt}. Max due amount is Rs. ${bill.dueAmount}.` });
    }

    const now = new Date();
    const paymentTime = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

    bill.payments.push({
      amount: receiveAmt,
      paymentMethod,
      transactionRef: transactionRef || '',
      remarks: remarks || '',
      receivedBy: req.user._id,
      receivedByName: req.user.doctorName || req.user.username,
      date: now,
      time: paymentTime
    });

    bill.paidAmount = Number((bill.paidAmount + receiveAmt).toFixed(2));
    bill.dueAmount = Number((bill.totalAmount - bill.paidAmount).toFixed(2));

    if (bill.dueAmount === 0) {
      bill.paymentStatus = 'Paid';
    } else if (bill.paidAmount > 0) {
      bill.paymentStatus = 'Partial';
    } else {
      bill.paymentStatus = 'Unpaid';
    }

    bill.updatedBy = req.user._id;
    await bill.save();

    // Sync payment to Billing invoice & Reception Visit record
    try {
      const billNos = [bill.billNo, bill.labId].filter(Boolean);
      const syncedBilling = await Billing.findOne(tenantQuery(req, {
        $or: [{ billNo: { $in: billNos } }, { invoiceNo: { $in: billNos } }],
        billType: 'Lab'
      }));
      if (syncedBilling) {
        const dueBefore = Number(syncedBilling.dueAmount || bill.totalAmount || 0);
        syncedBilling.amountPaid = bill.paidAmount;
        syncedBilling.dueAmount = bill.dueAmount;
        syncedBilling.paymentStatus = bill.dueAmount <= 0 ? 'Paid' : (bill.paidAmount > 0 ? 'Partially Paid' : 'Unpaid');
        syncedBilling.paymentMode = paymentMethod;
        syncedBilling.payments.push({
          paymentNo: `PMT-${(syncedBilling.payments?.length || 0) + 1}`,
          amount: receiveAmt,
          paymentMode: paymentMethod,
          paidAt: now,
          receivedBy: req.user._id,
          receivedByName: req.user.doctorName || req.user.username || 'Staff',
          dueBeforePayment: dueBefore,
          dueAfterPayment: bill.dueAmount,
          remarks: remarks || 'Credit collection'
        });
        syncedBilling.updatedBy = req.user._id;
        await syncedBilling.save();
      }

      const syncedVisit = await Visit.findOne(tenantQuery(req, {
        billNumber: { $in: billNos },
        visitType: 'Lab'
      }));
      if (syncedVisit) {
        syncedVisit.paidAmount = bill.paidAmount;
        syncedVisit.dueAmount = bill.dueAmount;
        syncedVisit.paymentStatus = bill.dueAmount <= 0 ? 'Paid' : (bill.paidAmount > 0 ? 'Partial' : 'Not Paid');
        syncedVisit.paymentMode = paymentMethod;
        await syncedVisit.save();
      }
    } catch (syncErr) {
      console.warn('Lab receivePayment sync notice:', syncErr.message);
    }

    const populated = await LabBill.findById(bill._id)
      .populate('patientId', 'uhid patientName mobile gender dob address')
      .populate('doctorId', 'doctorName username department mobile')
      .populate('payments.receivedBy', 'username doctorName');

    res.json(populated);
  } catch (error) {
    console.error('Receive Payment Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};



const listPackages = async (req, res) => {
  try {
    const query = tenantQuery(req);
    if (req.query.category) {
      query.category = { $regex: `^${escapeRegex(req.query.category.trim())}$`, $options: 'i' };
    }
    let packages = await LabPackage.find(query).sort({ createdAt: -1 });

    // Auto-seed default packages if database has 0 packages for this hospital
    if (packages.length === 0 && !req.query.category) {
      const totalCount = await LabPackage.countDocuments(tenantQuery(req));
      if (totalCount === 0) {
        const defaultPkgs = [
          {
            hospitalId: req.user?.hospitalId,
            name: 'Executive Health Checkup',
            code: 'PKG-EHC',
            category: 'LAB',
            price: 1499,
            originalPrice: 2150,
            forGender: 'Both',
            turnaroundTime: 'Same Day',
            description: 'Comprehensive vital organ screening including CBC, Lipid Profile, Liver & Kidney function tests.',
            status: 'Active',
            tests: [
              { testName: 'Complete Blood Count (CBC)', department: 'PATHOLOGY', price: 350 },
              { testName: 'Lipid Profile', department: 'PATHOLOGY', price: 550 },
              { testName: 'Liver Function Test (LFT)', department: 'PATHOLOGY', price: 650 },
              { testName: 'Kidney Function Test (KFT)', department: 'PATHOLOGY', price: 600 }
            ]
          },
          {
            hospitalId: req.user?.hospitalId,
            name: 'Diabetic Care Profile',
            code: 'PKG-DCP',
            category: 'LAB',
            price: 799,
            originalPrice: 1130,
            forGender: 'Both',
            turnaroundTime: 'Same Day',
            description: 'Fasting Glucose, HbA1c screening, and Urine Routine examination.',
            status: 'Active',
            tests: [
              { testName: 'Fasting Blood Sugar (FBS)', department: 'PATHOLOGY', price: 80 },
              { testName: 'Glucose Tolerance Test (GTT)', department: 'PATHOLOGY', price: 350 },
              { testName: 'Lipid Profile', department: 'PATHOLOGY', price: 550 },
              { testName: 'Urine Routine Examination', department: 'PATHOLOGY', price: 150 }
            ]
          },
          {
            hospitalId: req.user?.hospitalId,
            name: 'Fever & Infection Panel',
            code: 'PKG-FIP',
            category: 'LAB',
            price: 899,
            originalPrice: 1300,
            forGender: 'Both',
            turnaroundTime: 'Same Day',
            description: 'Complete CBC, Dengue NS1 Antigen, and Widal test.',
            status: 'Active',
            tests: [
              { testName: 'Complete Blood Count (CBC)', department: 'PATHOLOGY', price: 350 },
              { testName: 'Dengue NS1 Antigen', department: 'PATHOLOGY', price: 600 },
              { testName: 'Widal Slide & Tube Test', department: 'PATHOLOGY', price: 350 }
            ]
          }
        ];

        try {
          packages = await LabPackage.insertMany(defaultPkgs);
          // Sync default package templates to LabTest as well
          for (const dp of defaultPkgs) {
            await LabTest.findOneAndUpdate(
              tenantQuery(req, { title: dp.name, category: dp.category }),
              {
                hospitalId: req.user?.hospitalId,
                title: dp.name,
                test: dp.name,
                category: dp.category,
                basePrice: dp.price,
                totalAmount: dp.price,
                entryType: 'Package',
                status: 'Active'
              },
              { upsert: true, new: true }
            );
          }
        } catch (seedErr) {
          console.warn('Default packages auto-seed error:', seedErr);
        }
      }
    }

    res.json(packages);
  } catch (error) {
    console.error('List packages error:', error);
    res.status(500).json({ message: 'Failed to load packages' });
  }
};

const savePackage = async (req, res) => {
  try {
    const body = req.body || {};
    const name = body.name?.trim();
    if (!name) return res.status(400).json({ message: 'Package name is required' });
    if (!Array.isArray(body.tests) || body.tests.length === 0) {
      return res.status(400).json({ message: 'Please select at least one test for the package' });
    }

    const category = (body.category || 'LAB').toUpperCase().trim();

    const payload = {
      hospitalId: req.user.hospitalId,
      name,
      code: body.code?.trim() || '',
      category,
      price: Number(body.price) || 0,
      originalPrice: Number(body.originalPrice) || 0,
      tests: body.tests.map(t => ({
        testId: t.testId || t.id || t._id,
        testName: t.testName || t.title || t.name || t.test,
        department: t.department || (category === 'LAB' ? 'PATHOLOGY' : category),
        price: Number(t.price || t.basePrice || t.totalAmount) || 0
      })),
      forGender: body.forGender || 'Both',
      sampleType: body.sampleType || (category === 'LAB' ? 'Blood / Serum / Urine' : 'N/A / Scan'),
      turnaroundTime: body.turnaroundTime || 'Same Day',
      description: body.description || '',
      status: body.status || 'Active'
    };

    let pkg;
    if (req.params.id) {
      pkg = await LabPackage.findOneAndUpdate(
        tenantQuery(req, { _id: req.params.id }),
        payload,
        { returnDocument: 'after', runValidators: true }
      );
      if (!pkg) return res.status(404).json({ message: 'Package not found' });
    } else {
      pkg = await LabPackage.create(payload);
    }

    // Also sync as a LabTest template in that category so it shows in test searches seamlessly
    try {
      const packageTestPayload = {
        hospitalId: req.user.hospitalId,
        category: payload.category,
        categoryKey: normalizeKey(payload.category),
        test: name,
        testKey: normalizeKey(name),
        title: name,
        description: payload.description || `Package containing: ${payload.tests.map(t => t.testName).join(', ')}`,
        notes: '',
        interpretation: '',
        basePrice: payload.price,
        taxPercentage: 0,
        totalAmount: payload.price,
        revenueShare: 0,
        forGender: payload.forGender,
        isManualTotal: false,
        status: payload.status
      };
      await LabTest.findOneAndUpdate(
        tenantQuery(req, { testKey: normalizeKey(name) }),
        packageTestPayload,
        { upsert: true, returnDocument: 'after' }
      );
    } catch (syncErr) {
      console.warn('Package sync to LabTest warning:', syncErr);
    }

    res.status(req.params.id ? 200 : 201).json(pkg);
  } catch (error) {
    console.error('Save package error:', error);
    res.status(500).json({ message: error.message || 'Failed to save package' });
  }
};

const deletePackage = async (req, res) => {
  try {
    const pkg = await LabPackage.findOneAndDelete(tenantQuery(req, { _id: req.params.id }));
    if (!pkg) return res.status(404).json({ message: 'Package not found' });

    // Also remove from LabTest if present
    await LabTest.findOneAndDelete(tenantQuery(req, { testKey: normalizeKey(pkg.name) })).catch(() => { });

    res.json({ message: 'Package deleted successfully' });
  } catch (error) {
    console.error('Delete package error:', error);
    res.status(500).json({ message: 'Failed to delete package' });
  }
};

const listHospitalsForLabAdmin = async (req, res) => {
  try {
    const role = String(req.user?.role || '').toLowerCase();
    if (['admin', 'superadmin', 'lab_admin', 'labadmin'].includes(role)) {
      const hospitals = await Hospital.find({ isActive: { $ne: false } })
        .select('name loginId code isActive')
        .sort({ name: 1 })
        .lean();
      return res.json({ hospitals });
    }
    if (req.user?.hospitalId) {
      const h = await Hospital.findById(req.user.hospitalId)
        .select('name loginId code isActive')
        .lean();
      return res.json({ hospitals: h ? [h] : [] });
    }
    return res.json({ hospitals: [] });
  } catch (err) {
    return res.status(500).json({ message: err.message || 'Failed to load hospitals' });
  }
};

module.exports = {
  STATUS_FLOW,
  listHospitalsForLabAdmin,
  SAMPLE_FLOW,
  REPORT_FLOW,
  uploadCloudinaryImage,
  deleteCloudinaryImage,
  getDiagnosisTemplateForTest,
  saveDiagnosisTemplateForTest,
  getDashboard,
  getLabRequests,
  updateLabRequest,
  listTests,
  listTestCategories,
  saveTestCategory,
  deleteTestCategory,
  saveTest,
  deleteTest,
  listPackages,
  savePackage,
  deletePackage,
  listProfiles,
  saveProfile,
  deleteProfile,
  listSignatories,
  saveSignatory,
  deleteSignatory,
  listAssistants,
  saveAssistant,
  deleteAssistant,
  saveReportDraft,
  generateReport,
  deliverReport,
  unlockReport,
  getPatientHistory,
  collectReport,
  createDirectLabRequest,
  getRecommendedTests,
  getBills,
  receivePayment,
  updateTestPrice
};
