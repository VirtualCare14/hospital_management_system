'use client';

import { useState, useEffect, useRef, Suspense } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import api from '../../lib/api';
import { applyAdminPreset } from '../../lib/adminPresets';
import { 
  ShieldCheck, 
  User, 
  UserCheck,
  Lock, 
  ArrowRight, 
  AlertCircle, 
  LogOut, 
  Building2, 
  Loader2,
  Sliders,
  Sparkles,
  ArrowLeft,
  Grid,
  Layers,
  FilePlus2,
  FileText,
  Search,
  Plus,
  Trash2,
  Edit3,
  Check,
  X,
  ChevronRight,
  FlaskConical,
  Activity,
  Scan,
  HeartPulse,
  Brain,
  Stethoscope,
  Smile,
  Zap,
  Globe,
  Award,
  Filter,
  CheckCircle2,
  Eye,
  RefreshCw,
  FolderPlus,
  Printer
} from 'lucide-react';

// Preset standard diagnostic categories matching the reference screenshot
const DEFAULT_CATEGORIES = [
  { id: 'lab', code: 'LAB', name: 'LAB', fullName: 'Laboratory & Pathology', icon: 'FlaskConical', color: 'blue' },
  { id: 'usg', code: 'USG', name: 'USG', fullName: 'Ultrasonography', icon: 'Activity', color: 'blue' },
  { id: 'digital_xray', code: 'DIGITAL XRAY', name: 'DIGITAL XRAY', fullName: 'Digital X-Ray', icon: 'Scan', color: 'blue' },
  { id: 'xray', code: 'XRAY', name: 'XRAY', fullName: 'Conventional X-Ray', icon: 'Scan', color: 'blue' },
  { id: 'outsource_lab', code: 'OUTSOURCE LAB', name: 'OUTSOURCE LAB', fullName: 'Outsource Diagnostics', icon: 'Globe', color: 'blue' },
  { id: 'ecg', code: 'ECG', name: 'ECG', fullName: 'Electrocardiogram', icon: 'HeartPulse', color: 'blue' },
  { id: 'ct_scan', code: 'CT SCAN', name: 'CT SCAN', fullName: 'Computed Tomography', icon: 'Scan', color: 'blue' },
  { id: 'mri', code: 'MRI', name: 'MRI', fullName: 'Magnetic Resonance Imaging', icon: 'Scan', color: 'blue' },
  { id: 'eps', code: 'EPS', name: 'EPS', fullName: 'Electrophysiology Study', icon: 'Zap', color: 'blue' },
  { id: 'opg', code: 'OPG', name: 'OPG', fullName: 'Orthopantomogram (Dental)', icon: 'Smile', color: 'blue' },
  { id: 'cardiology', code: 'CARDIOLOGY', name: 'CARDIOLOGY', fullName: 'Cardiology Diagnostics', icon: 'Stethoscope', color: 'blue' },
  { id: 'eeg', code: 'EEG', name: 'EEG', fullName: 'Electroencephalogram', icon: 'Brain', color: 'blue' },
  { id: 'mammography', code: 'MAMMOGRAPHY', name: 'MAMMOGRAPHY', fullName: 'Mammography', icon: 'Activity', color: 'blue' }
];

// Helper to render category icon
function CategoryIcon({ name, className = "w-6 h-6 text-blue-600" }) {
  switch (name) {
    case 'FlaskConical': return <FlaskConical className={className} />;
    case 'Activity': return <Activity className={className} />;
    case 'Scan': return <Scan className={className} />;
    case 'Globe': return <Globe className={className} />;
    case 'HeartPulse': return <HeartPulse className={className} />;
    case 'Zap': return <Zap className={className} />;
    case 'Smile': return <Smile className={className} />;
    case 'Stethoscope': return <Stethoscope className={className} />;
    case 'Brain': return <Brain className={className} />;
    default: return <FlaskConical className={className} />;
  }
}

function AdminLoginForm() {
  const { login, error, setError } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setError('Please enter both username and password.');
      return;
    }

    setSubmitting(true);
    try {
      await login(username, password);
    } catch (err) {
      // Error set in AuthContext
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white/95 backdrop-blur-xl border border-orange-100 rounded-3xl p-8 shadow-xl shadow-orange-500/10 max-w-md w-full">
      {error && (
        <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm flex items-start gap-3">
          <AlertCircle className="w-5 h-5 shrink-0 text-red-600 mt-0.5" />
          <div>
            <p className="font-semibold">Authentication Error</p>
            <p className="text-xs opacity-90">{error}</p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
            Lab Admin ID
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
              <User className="w-5 h-5" />
            </div>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Enter Lab Admin ID"
              className="w-full pl-11 pr-4 py-3 bg-orange-50/20 border border-orange-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500 font-medium"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
            Admin Password
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
              <Lock className="w-5 h-5" />
            </div>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError(null);
              }}
              placeholder="••••••••"
              className="w-full pl-11 pr-4 py-3 bg-orange-50/20 border border-orange-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500 font-medium"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-3.5 px-4 bg-gradient-to-r from-orange-500 to-amber-600 hover:from-orange-600 hover:to-amber-700 text-white font-bold rounded-xl shadow-lg shadow-orange-500/20 flex items-center justify-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
        >
          {submitting ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Authenticating Admin...</span>
            </>
          ) : (
            <>
              <span>Sign In as Lab Admin</span>
              <ArrowRight className="w-5 h-5" />
            </>
          )}
        </button>
      </form>
    </div>
  );
}

function LabAdminDashboard() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const tab = searchParams.get('tab');

  // Active Sidebar Section: 'categories' | 'create-report' | 'view-reports'
  const [activeSection, setActiveSection] = useState('categories');

  // Data States
  const [adminHospitals, setAdminHospitals] = useState([]);
  const [selectedAdminHospitalId, setSelectedAdminHospitalId] = useState(() => user?.hospitalId || '');
  const [hospitalPortalInput, setHospitalPortalInput] = useState('');
  const [categoriesList, setCategoriesList] = useState(DEFAULT_CATEGORIES);
  const [labTests, setLabTests] = useState([]);
  const [loadingData, setLoadingData] = useState(true);
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Create Category Modal State
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [categoryForm, setCategoryForm] = useState({
    name: '',
    fullName: '',
    icon: 'FlaskConical'
  });
  const [savingCategory, setSavingCategory] = useState(false);

  // Create / Edit Lab Report Template State
  const [editingTestId, setEditingTestId] = useState(null);
  const [bulkHeadingTitle, setBulkHeadingTitle] = useState('');
  const [bulkHeadingStart, setBulkHeadingStart] = useState(1);
  const [bulkHeadingCount, setBulkHeadingCount] = useState(1);
  const [previewTest, setPreviewTest] = useState(null);
  const [previewLetterheadMode, setPreviewLetterheadMode] = useState('system');
  const [adminHospitalSettings, setAdminHospitalSettings] = useState(null);
  const [reportForm, setReportForm] = useState({
    title: '',
    test: '',
    category: 'LAB',
    basePrice: 500,
    taxPercentage: 0,
    sampleType: 'Blood',
    turnaroundTime: 'Same Day',
    description: '',
    interpretation: '',
    parameters: [
      { name: 'Hemoglobin', referenceRange: '13.5 - 17.5', unit: 'g/dL', fieldType: 'Number' },
      { name: 'Total Leukocyte Count (TLC)', referenceRange: '4,000 - 11,000', unit: 'cells/cu.mm', fieldType: 'Number' }
    ]
  });
  const [savingReport, setSavingReport] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState('');
  const interpretationTextareaRef = useRef(null);
  const visualEditorRef = useRef(null);
  const [interpretationEditorMode, setInterpretationEditorMode] = useState('visual'); // 'visual' | 'code'

  // Auto-adjust interpretation textarea height to fit content dynamically
  useEffect(() => {
    if (interpretationTextareaRef.current) {
      interpretationTextareaRef.current.style.height = 'auto';
      interpretationTextareaRef.current.style.height = `${Math.max(interpretationTextareaRef.current.scrollHeight, 90)}px`;
    }
    if (visualEditorRef.current && interpretationEditorMode === 'visual') {
      const val = reportForm.interpretation || '';
      const formattedHtml = val.includes('<') ? val : val.replace(/\n/g, '<br/>');
      if (visualEditorRef.current.innerHTML !== formattedHtml) {
        visualEditorRef.current.innerHTML = formattedHtml;
      }
    }
  }, [reportForm.interpretation, activeSection, interpretationEditorMode]);

  // Load Admin Data from backend (scoped to selectedAdminHospitalId when set)
  const loadAdminData = async (overrideHospitalId = selectedAdminHospitalId) => {
    setLoadingData(true);
    try {
      const hidQuery = overrideHospitalId ? `?hospitalId=${encodeURIComponent(overrideHospitalId)}` : '';
      let testsFetchFailed = false;
      let catsFetchFailed = false;
      const [testsRes, catRes] = await Promise.all([
        api.get(`/lab/tests${hidQuery}`).catch(() => { testsFetchFailed = true; return []; }),
        api.get(`/lab/test-categories${hidQuery}`).catch(() => { catsFetchFailed = true; return []; })
      ]);
      if (testsFetchFailed && catsFetchFailed) {
        setLoadingData(false);
        return;
      }

      const rawTests = (Array.isArray(testsRes) ? testsRes : []).filter(t => (t.category || '').toUpperCase() !== 'DIAGNOSIS');
      const uniqueTestsMap = new Map();
      rawTests.forEach(t => {
        const name = String(t.title || t.test || t.testKey || '').trim().toLowerCase();
        const cat = String(t.category || 'LAB').trim().toUpperCase();
        const key = `${cat}#${name}`;
        if (!uniqueTestsMap.has(key)) {
          uniqueTestsMap.set(key, t);
        } else {
          const existing = uniqueTestsMap.get(key);
          if (!existing.hospitalId && t.hospitalId) {
            uniqueTestsMap.set(key, t);
          } else if ((t.parameters?.length || 0) > (existing.parameters?.length || 0)) {
            uniqueTestsMap.set(key, t);
          }
        }
      });
      if (!uniqueTestsMap.has('LAB#urine c/s')) {
        try {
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
          const urineCsPayload = {
            title: 'Urine c/s',
            test: 'Urine c/s',
            category: 'LAB',
            department: 'MICROBIOLOGY',
            basePrice: 600,
            taxPercentage: 0,
            sampleType: 'Urine (Midstream Clean-Catch)',
            turnaroundTime: '48 Hours',
            description: 'Microbiological urine culture, colony count, organism identification, and 39-antibiotic sensitivity testing.',
            interpretation: `MICROBIOLOGY - Culture and Sensitivity\n\nSterile after 48 Hours. Incubation at 37°C.\n\nDate of Sample Collection: \nDate of Reporting: \n\nSample Type: \nOrganism Isolated: \nColony Count: <count> Cfu/ml.\n\nS. No. | Antibiotic | Sensitivity\n${antibioticsList.map((a, i) => `${i + 1}. ${a}`).join('\n')}`,
            parameters: [
              { name: 'Incubation Status', referenceRange: 'Sterile after 48 Hours. Incubation at 37°C.', unit: '', fieldType: 'Text', gender: 'Both', valueOptions: ['Sterile after 48 Hours. Incubation at 37°C.', 'Sterile after 24 Hours. Incubation at 37°C.', 'Growth Seen after 24 Hours.', 'Growth Seen after 48 Hours.'].map(v => ({ value: v, isAbnormal: v.startsWith('Growth') })) },
              { name: 'Date of Sample Collection', referenceRange: '', unit: '', fieldType: 'Text', gender: 'Both', valueOptions: [] },
              { name: 'Date of Reporting', referenceRange: '', unit: '', fieldType: 'Text', gender: 'Both', valueOptions: [] },
              { name: 'Sample Type', referenceRange: 'Urine', unit: '', fieldType: 'Select', gender: 'Both', valueOptions: ['Midstream Clean-Catch Urine', 'Urine', 'Catheterized Urine', 'Suprapubic Aspirate Urine'].map(v => ({ value: v, isAbnormal: false })) },
              { name: 'Organism Isolated', referenceRange: 'No Growth / Sterile', unit: '', fieldType: 'Text', gender: 'Both', valueOptions: ['No Growth', 'Sterile', 'Escherichia coli', 'Klebsiella pneumoniae', 'Pseudomonas aeruginosa', 'Proteus mirabilis', 'Enterococcus faecalis', 'Staphylococcus aureus', 'Staphylococcus saprophyticus', 'Acinetobacter baumannii', 'Candida albicans'].map(v => ({ value: v, isAbnormal: v !== 'No Growth' && v !== 'Sterile' })) },
              { name: 'Colony Count', referenceRange: '<count> Cfu/ml.', unit: 'Cfu/ml', fieldType: 'Text', gender: 'Both', valueOptions: ['No Growth', '< 10^3 Cfu/ml', '10^4 - 10^5 Cfu/ml', '> 10^5 Cfu/ml'].map(v => ({ value: v, isAbnormal: v.includes('10^5') })) },
              ...antibioticsList.map((abx, idx) => ({
                name: `${idx + 1}. ${abx}`,
                displayName: `${idx + 1}. ${abx}`,
                referenceRange: 'Sensitive',
                unit: '',
                fieldType: 'Select',
                gender: 'Both',
                valueOptions: ['Sensitive', 'Resistant', 'Intermediate', 'Moderate Sensitive', 'Not Tested', '—'].map(v => ({ value: v, isAbnormal: v === 'Resistant' }))
              }))
            ]
          };
          const created = await api.post('/lab/tests', urineCsPayload);
          const createdDoc = created?.test || created?.data || created;
          if (createdDoc && (createdDoc._id || createdDoc.title)) {
            uniqueTestsMap.set('LAB#urine c/s', createdDoc);
          }
        } catch (e) {
          console.warn('Auto-seeding Urine c/s failed', e);
        }
      }

      if (!uniqueTestsMap.has('LAB#tb gold') && !uniqueTestsMap.has('LAB#tb gold, interferon gamma release assay')) {
        try {
          const tbGoldPayload = {
            title: 'TB Gold',
            test: 'TB Gold',
            category: 'LAB',
            department: 'SEROLOGY & IMMUNOLOGY',
            basePrice: 2200,
            taxPercentage: 0,
            sampleType: 'Whole Blood (Heparinized)',
            turnaroundTime: '24 - 48 Hours',
            description: 'Interferon Gamma Release Assay (IGRA) for detection of Mycobacterium tuberculosis infection.',
            interpretation: '',
            notes: '',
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
            ]
          };
          const created = await api.post('/lab/tests', tbGoldPayload);
          const createdDoc = created?.test || created?.data || created;
          if (createdDoc && (createdDoc._id || createdDoc.title)) {
            uniqueTestsMap.set('LAB#tb gold', createdDoc);
          }
        } catch (e) {
          console.warn('Auto-seeding TB Gold failed', e);
        }
      }

      if (!uniqueTestsMap.has('LAB#troponin t')) {
        try {
          const troponinTPayload = {
            title: 'Troponin T',
            test: 'Troponin T',
            category: 'LAB',
            department: 'HAEMATOLOGY',
            basePrice: 800,
            taxPercentage: 0,
            sampleType: 'Whole Blood / Serum / Plasma',
            turnaroundTime: 'Same Day',
            description: 'Method: Card',
            interpretation: '',
            notes: '',
            parameters: [
              {
                name: 'Troponin T',
                displayName: 'Troponin T',
                description: 'Method: Card',
                referenceRange: 'Negative',
                unit: '',
                fieldType: 'Select',
                gender: 'Both',
                valueOptions: [
                  { value: 'Negative', isAbnormal: false },
                  { value: 'Positive', isAbnormal: true },
                  { value: 'Weak Positive', isAbnormal: true },
                  { value: 'Invalid', isAbnormal: true }
                ]
              }
            ]
          };
          const created = await api.post('/lab/tests', troponinTPayload);
          const createdDoc = created?.test || created?.data || created;
          if (createdDoc && (createdDoc._id || createdDoc.title)) {
            uniqueTestsMap.set('LAB#troponin t', createdDoc);
          }
        } catch (e) {
          console.warn('Auto-seeding Troponin T failed', e);
        }
      }

      if (!uniqueTestsMap.has('LAB#troponin t')) {
        try {
          const troponinTPayload = {
            title: 'Troponin T',
            test: 'Troponin T',
            category: 'LAB',
            department: 'HAEMATOLOGY',
            basePrice: 800,
            taxPercentage: 0,
            sampleType: 'Whole Blood / Serum / Plasma',
            turnaroundTime: 'Same Day',
            description: 'Method: Card',
            interpretation: '',
            notes: '',
            parameters: [
              {
                name: 'Troponin T',
                displayName: 'Troponin T',
                description: 'Method: Card',
                referenceRange: 'Negative',
                unit: '',
                fieldType: 'Select',
                gender: 'Both',
                valueOptions: [
                  { value: 'Negative', isAbnormal: false },
                  { value: 'Positive', isAbnormal: true },
                  { value: 'Weak Positive', isAbnormal: true },
                  { value: 'Invalid', isAbnormal: true }
                ]
              }
            ]
          };
          const created = await api.post('/lab/tests', troponinTPayload);
          const createdDoc = created?.test || created?.data || created;
          if (createdDoc && (createdDoc._id || createdDoc.title)) {
            uniqueTestsMap.set('LAB#troponin t', createdDoc);
          }
        } catch (e) {
          console.warn('Auto-seeding Troponin T failed', e);
        }
      }

      if (!uniqueTestsMap.has('LAB#blood c/s')) {
        try {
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
          const bloodCsPayload = {
            title: 'Blood c/s',
            test: 'Blood c/s',
            category: 'LAB',
            department: 'MICROBIOLOGY',
            basePrice: 850,
            taxPercentage: 0,
            sampleType: 'Blood (Aerobic / Anaerobic Culture)',
            turnaroundTime: '48 - 72 Hours',
            description: 'Microbiological blood culture, organism identification, colony count, and 39-antibiotic sensitivity testing.',
            interpretation: bloodCsHtml,
            notes: bloodCsHtml,
            parameters: [
              { name: 'Incubation Status', referenceRange: 'Sterile after 48 Hours. Incubation at 37°C.', unit: '', fieldType: 'Text', gender: 'Both', valueOptions: ['Sterile after 48 Hours. Incubation at 37°C.', 'Sterile after 24 Hours. Incubation at 37°C.', 'Growth Seen after 24 Hours.', 'Growth Seen after 48 Hours.'].map(v => ({ value: v, isAbnormal: v.startsWith('Growth') })) },
              { name: 'Date of Sample Collection', referenceRange: '', unit: '', fieldType: 'Text', gender: 'Both', valueOptions: [] },
              { name: 'Date of Reporting', referenceRange: '', unit: '', fieldType: 'Text', gender: 'Both', valueOptions: [] },
              { name: 'Sample Type', referenceRange: 'Blood', unit: '', fieldType: 'Select', gender: 'Both', valueOptions: ['Venous Blood', 'Aerobic Blood Culture Bottle', 'Anaerobic Blood Culture Bottle', 'Blood'].map(v => ({ value: v, isAbnormal: false })) },
              { name: 'Organism Isolated', referenceRange: 'No Growth / Sterile', unit: '', fieldType: 'Text', gender: 'Both', valueOptions: ['No Growth', 'Sterile', 'Staphylococcus aureus', 'Methicillin-Resistant Staphylococcus aureus (MRSA)', 'Escherichia coli', 'Klebsiella pneumoniae', 'Pseudomonas aeruginosa', 'Salmonella typhi', 'Acinetobacter baumannii', 'Enterococcus faecalis', 'Streptococcus pneumoniae', 'Candida albicans'].map(v => ({ value: v, isAbnormal: v !== 'No Growth' && v !== 'Sterile' })) },
              { name: 'Colony Count', referenceRange: '<count> Cfu/ml.', unit: 'Cfu/ml', fieldType: 'Text', gender: 'Both', valueOptions: ['No Growth', '< 10^3 Cfu/ml', '10^4 - 10^5 Cfu/ml', '> 10^5 Cfu/ml'].map(v => ({ value: v, isAbnormal: v.includes('10^5') })) },
              ...antibioticsList.map((abx, idx) => ({
                name: `${idx + 1}. ${abx}`,
                displayName: `${idx + 1}. ${abx}`,
                referenceRange: 'Sensitive',
                unit: '',
                fieldType: 'Select',
                gender: 'Both',
                valueOptions: ['Sensitive', 'Resistant', 'Intermediate', 'Moderate Sensitive', 'Not Tested', '—'].map(v => ({ value: v, isAbnormal: v === 'Resistant' }))
              }))
            ]
          };
          const created = await api.post('/lab/tests', bloodCsPayload);
          const createdDoc = created?.test || created?.data || created;
          if (createdDoc && (createdDoc._id || createdDoc.title)) {
            uniqueTestsMap.set('LAB#blood c/s', createdDoc);
          }
        } catch (e) {
          console.warn('Auto-seeding Blood c/s failed', e);
        }
      }

      if (!uniqueTestsMap.has('LAB#crp')) {
        try {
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
          const crpPayload = {
            title: 'CRP',
            test: 'CRP',
            category: 'LAB',
            department: 'SEROLOGY & IMMUNOLOGY',
            basePrice: 400,
            taxPercentage: 0,
            sampleType: 'Blood Serum',
            turnaroundTime: 'Same Day',
            description: 'Quantitative determination of C-Reactive Protein (CRP) in serum.',
            interpretation: crpInterpretation,
            notes: crpInterpretation,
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
            ]
          };
          const created = await api.post('/lab/tests', crpPayload);
          const createdDoc = created?.test || created?.data || created;
          if (createdDoc && (createdDoc._id || createdDoc.title)) {
            uniqueTestsMap.set('LAB#crp', createdDoc);
          }
        } catch (e) {
          console.warn('Auto-seeding CRP failed', e);
        }
      }

      setLabTests(Array.from(uniqueTestsMap.values()));

      let fetchedCats = (Array.isArray(catRes) ? catRes : []).filter(c => (c.name || c.category || '').toUpperCase() !== 'DIAGNOSIS');

      // Check if any of the default categories are missing in the database list
      const missingDefaults = DEFAULT_CATEGORIES.filter(cat => 
        !fetchedCats.some(fc => (fc.name || fc.category || '').toUpperCase() === cat.name)
      );

      // If any default categories are missing, seed them to the backend database
      if (missingDefaults.length > 0 && !catsFetchFailed) {
        try {
          await Promise.all(missingDefaults.map(cat => 
            api.post('/lab/test-categories', {
              name: cat.name,
              ...(overrideHospitalId ? { hospitalId: overrideHospitalId } : {})
            })
          ));
          const freshCats = await api.get(`/lab/test-categories${hidQuery}`).catch(() => []);
          fetchedCats = Array.isArray(freshCats) ? freshCats : [];
        } catch (e) {
          console.warn('Seeding missing default categories failed', e);
        }
      }

      const mergedMap = new Map();
      fetchedCats.forEach(cat => {
        const catName = (cat.name || cat.category || '').toUpperCase();
        if (catName) {
          const presetMatch = DEFAULT_CATEGORIES.find(c => c.name === catName);
          mergedMap.set(catName, {
            id: catName.toLowerCase().replace(/\s+/g, '_'),
            code: catName,
            name: catName,
            fullName: presetMatch ? presetMatch.fullName : (cat.fullName || catName),
            icon: presetMatch ? presetMatch.icon : (cat.icon || 'FlaskConical'),
            color: 'blue'
          });
        }
      });

      setCategoriesList(Array.from(mergedMap.values()));
    } catch (err) {
      console.error('Error loading lab admin data:', err);
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    api.get('/admin/hospital-settings')
      .then((res) => {
        if (res && (res.data || res.hospitalName)) {
          setAdminHospitalSettings(res.data || res);
        }
      })
      .catch(() => {});
    api.get('/lab/admin/hospitals')
      .then((res) => {
        const list = Array.isArray(res?.hospitals) ? res.hospitals : [];
        setAdminHospitals(list);
        if (!selectedAdminHospitalId && user?.hospitalId) {
          setSelectedAdminHospitalId(user.hospitalId);
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadAdminData(selectedAdminHospitalId);
    }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAdminHospitalId]);

    // Quick Preset Templates for Fast Creation
  const handleApplyPreset = (presetType) => applyAdminPreset(presetType, setReportForm);

  // Category Save Handler
  const handleSaveCategory = async (e) => {
    e.preventDefault();
    if (!categoryForm.name.trim()) return;

    setSavingCategory(true);
    try {
      const codeUpper = categoryForm.name.trim().toUpperCase();
      await api.post('/lab/test-categories', { name: codeUpper });

      const newCatObj = {
        id: codeUpper.toLowerCase().replace(/\s+/g, '_'),
        code: codeUpper,
        name: codeUpper,
        fullName: categoryForm.fullName.trim() || codeUpper,
        icon: categoryForm.icon || 'FlaskConical',
        color: 'blue'
      };

      setCategoriesList(prev => {
        if (prev.some(c => c.name === codeUpper)) return prev;
        return [...prev, newCatObj];
      });

      setShowCategoryModal(false);
      setCategoryForm({ name: '', fullName: '', icon: 'FlaskConical' });
      loadAdminData();
    } catch (err) {
      alert(err.data?.message || err.message || 'Failed to save category');
    } finally {
      setSavingCategory(false);
    }
  };

  const handleDeleteCategory = async (catName) => {
    if (!confirm(`Are you sure you want to delete the category "${catName}"? This will not delete the configured tests under this category.`)) {
      return;
    }

    try {
      await api.delete(`/lab/test-categories/${encodeURIComponent(catName)}`);
      setCategoriesList(prev => prev.filter(c => c.name !== catName));
      loadAdminData();
    } catch (err) {
      alert(err.data?.message || err.message || 'Failed to delete category');
    }
  };

  // Parameter Handlers in Create Report
  const handleAddParameter = () => {
    setReportForm(prev => ({
      ...prev,
      parameters: [...prev.parameters, { name: '', referenceRange: '', unit: '', fieldType: 'Number', gender: 'Both' }]
    }));
  };

  const handleRemoveParameter = (index) => {
    setReportForm(prev => ({
      ...prev,
      parameters: prev.parameters.filter((_, i) => i !== index)
    }));
  };

  const handleParameterChange = (index, field, value) => {
    setReportForm(prev => {
      const updated = [...prev.parameters];
      updated[index] = {
        ...updated[index],
        [field]: value,
        ...(field === 'name' ? { displayName: value } : {}),
      };
      return { ...prev, parameters: updated };
    });
  };

  const handleMoveParameter = (index, direction) => {
    setReportForm(prev => {
      const targetIdx = index + direction;
      if (targetIdx < 0 || targetIdx >= prev.parameters.length) return prev;
      const updated = [...prev.parameters];
      const [moved] = updated.splice(index, 1);
      updated.splice(targetIdx, 0, moved);
      return { ...prev, parameters: updated };
    });
  };

  const handleResetManualForm = () => {
    setEditingTestId(null);
    setSaveSuccessMsg('');
    setReportForm({
      title: '',
      test: '',
      category: reportForm.category || 'LAB',
      basePrice: 0,
      taxPercentage: 0,
      sampleType: 'Blood',
      turnaroundTime: 'Same Day',
      description: '',
      interpretation: '',
      parameters: [{ name: '', referenceRange: '', unit: '', fieldType: 'Number', gender: 'Both', formula: '', valueOptions: [] }]
    });
  };

  // Save Lab Report Template Handler
  const handleSaveReport = async (e) => {
    e.preventDefault();
    if (!reportForm.title.trim()) {
      alert('Please provide a report title');
      return;
    }

    setSavingReport(true);
    setSaveSuccessMsg('');
    try {
      const baseAmt = Number(reportForm.basePrice) || 0;
      const taxPct = Number(reportForm.taxPercentage) || 0;
      const totalAmt = Number((baseAmt + (baseAmt * taxPct) / 100).toFixed(2));
      const cleanParams = reportForm.parameters
        .filter(p => String(p.name || '').trim() !== '')
        .map(p => {
          let opts = Array.isArray(p.valueOptions) ? p.valueOptions : [];
          if ((p.fieldType === 'Select' || p.fieldType === 'Radio' || p.fieldType === 'Dropdown') && typeof p.optionsText === 'string') {
            opts = p.optionsText
              .split(',')
              .map(s => s.trim())
              .filter(Boolean)
              .map(val => {
                const existing = opts.find(o => (typeof o === 'object' ? o.value : o) === val);
                return { value: val, isAbnormal: typeof existing === 'object' ? Boolean(existing.isAbnormal) : (/positive|reactive/i.test(val) && !/non-reactive/i.test(val)) };
              });
          } else {
            opts = opts
              .map(o => (typeof o === 'string' ? { value: o.trim(), isAbnormal: false } : { value: String(o?.value || '').trim(), isAbnormal: Boolean(o?.isAbnormal) }))
              .filter(o => o.value);
          }
          return {
            name: String(p.name).trim(),
            displayName: String(p.name).trim(),
            group: String(p.group || '').trim(),
            referenceRange: String(p.referenceRange || '').trim(),
            unit: String(p.unit || '').trim(),
            fieldType: p.fieldType || 'Number',
            gender: p.gender || 'Both',
            formula: String(p.formula || '').trim(),
            isCalculated: Boolean(String(p.formula || '').trim()),
            referenceRules: Array.isArray(p.referenceRules) ? p.referenceRules : [],
            valueOptions: opts
          };
        });

      const payload = {
        title: reportForm.title.trim(),
        test: reportForm.title.trim(),
        category: reportForm.category,
        department: String(reportForm.department || '').trim(),
        reportTitle: String(reportForm.reportTitle || '').trim(),
        basePrice: baseAmt,
        taxPercentage: taxPct,
        totalAmount: totalAmt,
        description: reportForm.description,
        notes: reportForm.interpretation,
        interpretation: reportForm.interpretation,
        customSections: (Array.isArray(reportForm.customSections) ? reportForm.customSections : [])
          .filter(s => String(s?.text || '').trim() !== '')
          .map(s => ({
            type: s.type || 'notes',
            heading: String(s.heading || 'NOTE:').trim() || 'NOTE:',
            text: String(s.text || '')
          })),
        sampleType: reportForm.sampleType,
        turnaroundTime: reportForm.turnaroundTime,
        parameters: cleanParams,
        ...(selectedAdminHospitalId ? { hospitalId: selectedAdminHospitalId } : {})
      };

      if (editingTestId) {
        await api.put(`/lab/tests/${editingTestId}`, payload);
      } else {
        await api.post('/lab/tests', payload);
      }

      setSaveSuccessMsg('Lab report template saved successfully!');
      loadAdminData();
      
      // Auto reset or switch after brief timeout
      setTimeout(() => {
        setSaveSuccessMsg('');
        handleResetManualForm();
        setActiveSection('view-reports');
      }, 1200);

    } catch (err) {
      alert(err.data?.message || err.message || 'Failed to save lab report template');
    } finally {
      setSavingReport(false);
    }
  };

  // Open Edit Mode for a Test
  const handleOpenEditReport = (testItem) => {
    setEditingTestId(testItem._id);
    setReportForm({
      title: testItem.title || testItem.test || '',
      test: testItem.test || testItem.title || '',
      category: testItem.category || 'LAB',
      department: testItem.department || '',
      reportTitle: testItem.reportTitle || '',
      basePrice: testItem.basePrice || 0,
      taxPercentage: testItem.taxPercentage || 0,
      sampleType: testItem.sampleType || 'Blood',
      turnaroundTime: testItem.turnaroundTime || 'Same Day',
      description: testItem.description || '',
      interpretation: testItem.interpretation || testItem.notes || '',
      customSections: Array.isArray(testItem.customSections)
        ? testItem.customSections.map((s, idx) => ({
            id: s._id || `sec_${Date.now()}_${idx}`,
            type: s.type || 'notes',
            heading: s.heading || 'NOTE:',
            text: s.text || ''
          }))
        : [],
      parameters: Array.isArray(testItem.parameters) && testItem.parameters.length > 0
        ? testItem.parameters.map(p => {
            const optsArr = Array.isArray(p.valueOptions) ? p.valueOptions : [];
            const optsText = optsArr.map(o => (typeof o === 'string' ? o : (o?.value || ''))).filter(Boolean).join(', ');
            return {
              name: p.name || '',
              displayName: p.displayName || p.name || '',
              group: p.group || '',
              referenceRange: p.referenceRange || '',
              unit: p.unit || '',
              fieldType: p.fieldType || 'Number',
              gender: p.gender || 'Both',
              formula: p.formula || '',
              referenceRules: Array.isArray(p.referenceRules) ? p.referenceRules : [],
              valueOptions: optsArr,
              optionsText: optsText
            };
          })
        : [{ name: '', displayName: '', group: '', referenceRange: '', unit: '', fieldType: 'Number', gender: 'Both', formula: '', valueOptions: [], optionsText: '' }]
    });
    setActiveSection('create-report');
  };

  // Delete Test Handler
  const handleDeleteTest = async (testId) => {
    if (!confirm('Are you sure you want to delete this lab report template?')) return;
    try {
      const hidQuery = selectedAdminHospitalId ? `?hospitalId=${encodeURIComponent(selectedAdminHospitalId)}` : '';
      await api.delete(`/lab/tests/${testId}${hidQuery}`);
      loadAdminData(selectedAdminHospitalId);
    } catch (err) {
      alert(err.message || 'Failed to delete report template');
    }
  };

  const activeWorkingHospital = adminHospitals.find(h => h._id === selectedAdminHospitalId);
  const activeWorkingHospitalLabel = activeWorkingHospital
    ? `${activeWorkingHospital.name}${activeWorkingHospital.loginId ? ` (${activeWorkingHospital.loginId})` : ''}`
    : (selectedAdminHospitalId ? selectedAdminHospitalId : 'All Hospitals (Global Master)');

  //Filtered Tests for View Reports Section
  const filteredTests = labTests.filter(test => {
    const matchesCat = selectedCategoryFilter === 'ALL' || String(test.category || '').trim().toUpperCase() === String(selectedCategoryFilter || '').trim().toUpperCase();
    const q = searchQuery.toLowerCase();
    const matchesSearch = !q || (
      (test.title || test.test || '').toLowerCase().includes(q) ||
      (test.category || '').toLowerCase().includes(q)
    );
    return matchesCat && matchesSearch;
  });

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col md:flex-row">
      
      {/* ========================================================================= */}
      {/* 1. ADMIN SIDEBAR                                                          */}
      {/* ========================================================================= */}
      <aside className="w-full md:w-64 bg-white border-r border-slate-200 flex flex-col justify-between shrink-0 shadow-xs">
        <div>
          {/* Top Brand Header */}
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-orange-500 text-white flex items-center justify-center font-bold shadow-xs">
                <Sliders className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-sm font-bold text-slate-900 leading-tight">Labs Admin</h1>
                <p className="text-[11px] text-slate-500 font-medium">Management Portal</p>
              </div>
            </div>
          </div>

          {/* Navigation Menu */}
          <nav className="px-3 py-2 space-y-1 text-xs font-semibold">
            
            {/* 1. Categories Management */}
            <button
              type="button"
              onClick={() => setActiveSection('categories')}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all cursor-pointer ${
                activeSection === 'categories'
                  ? 'bg-blue-600 text-white font-bold shadow-xs'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Grid className="w-4 h-4" />
                <span>Categories</span>
              </div>
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                activeSection === 'categories' ? 'bg-white/20 text-white' : 'bg-slate-200/70 text-slate-700'
              }`}>
                {categoriesList.length}
              </span>
            </button>

            {/* 2. Create Lab Reports */}
            <button
              type="button"
              onClick={() => {
                setEditingTestId(null);
                setActiveSection('create-report');
              }}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all cursor-pointer ${
                activeSection === 'create-report'
                  ? 'bg-blue-600 text-white font-bold shadow-xs'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <FilePlus2 className="w-4 h-4" />
                <span>Create Lab Reports</span>
              </div>
              {editingTestId && (
                <span className="px-1.5 py-0.5 rounded text-[10px] bg-amber-400 text-amber-950 font-bold">
                  Editing
                </span>
              )}
            </button>

            {/* 3. View Lab Reports */}
            <button
              type="button"
              onClick={() => setActiveSection('view-reports')}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all cursor-pointer ${
                activeSection === 'view-reports'
                  ? 'bg-blue-600 text-white font-bold shadow-xs'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <FileText className="w-4 h-4" />
                <span>View Lab Reports</span>
              </div>
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                activeSection === 'view-reports' ? 'bg-white/20 text-white' : 'bg-slate-200/70 text-slate-700'
              }`}>
                {labTests.length}
              </span>
            </button>



          </nav>
        </div>

        {/* Sidebar Footer: Hospital ID Portal Entry & Logged In Admin Profile */}
        <div className="p-3 border-t border-slate-100 space-y-2.5">
          {adminHospitals.length > 0 && (
            <div className="p-2.5 bg-blue-50/70 border border-blue-200 rounded-xl space-y-1.5">
              <label className="block text-[10px] font-black uppercase tracking-wider text-blue-800">
                Hospital ID Portal Entry
              </label>
              <select
                value={selectedAdminHospitalId}
                onChange={(e) => {
                  setSelectedAdminHospitalId(e.target.value);
                  setEditingTestId(null);
                }}
                className="w-full h-8 px-2 bg-white border border-blue-200 rounded-lg text-[11px] font-bold text-slate-800 outline-none focus:border-blue-500 cursor-pointer"
              >
                <option value="">All Hospitals (Global Master)</option>
                {adminHospitals.map((h) => (
                  <option key={h._id} value={h._id}>
                    {h.name} ({h.loginId || h.code || h._id.slice(-6)})
                  </option>
                ))}
              </select>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const q = hospitalPortalInput.trim().toLowerCase();
                  if (!q) return;
                  const match = adminHospitals.find((h) =>
                    String(h._id).toLowerCase() === q ||
                    String(h.loginId || '').toLowerCase() === q ||
                    String(h.code || '').toLowerCase() === q ||
                    String(h.name || '').toLowerCase().includes(q)
                  );
                  if (match) {
                    setSelectedAdminHospitalId(match._id);
                    setHospitalPortalInput('');
                    setEditingTestId(null);
                  } else {
                    alert('Hospital ID not found. Please check Hospital ID / Code.');
                  }
                }}
                className="flex items-center gap-1"
              >
                <input
                  type="text"
                  value={hospitalPortalInput}
                  onChange={(e) => setHospitalPortalInput(e.target.value)}
                  placeholder="Enter Hospital ID / Code..."
                  className="flex-1 min-w-0 h-7 px-2 bg-white border border-blue-200 rounded-lg text-[11px] font-semibold text-slate-800 outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  className="h-7 px-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[10px] font-bold cursor-pointer shrink-0"
                >
                  Open
                </button>
              </form>
            </div>
          )}

          <div className="flex items-center gap-2.5 px-3 py-2 bg-slate-50 rounded-xl">
            <div className="w-7 h-7 rounded-full bg-slate-200 flex items-center justify-center text-slate-700 font-bold text-xs">
              {user?.username?.[0]?.toUpperCase() || 'A'}
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[11px] text-slate-500 font-semibold block truncate leading-none">
                {adminHospitals.find(h => h._id === selectedAdminHospitalId)?.name || user?.hospitalName || 'Orange Hospital'}
              </span>
              <span className="text-xs font-bold text-slate-900 truncate block mt-0.5">
                {user?.name || user?.username || 'Lab Admin'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-50 rounded-xl transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* ========================================================================= */}
      {/* 2. MAIN CONTENT AREA                                                      */}
      {/* ========================================================================= */}
      <main className="flex-1 min-w-0 p-4 md:p-6 lg:p-8 space-y-6 overflow-y-auto max-h-screen">
        
        {/* ======================================================================= */}
        {/* SECTION 1: CREATE CATEGORY FOR LABS (MATCHING REFERENCE SCREENSHOT)     */}
        {/* ======================================================================= */}
        {activeSection === 'categories' && (
          <div className="space-y-6">
            
            {/* Header & Add Category Action */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
              <div>
                <h2 className="text-xl font-bold text-slate-900 tracking-tight flex flex-wrap items-center gap-2">
                  <Grid className="w-5 h-5 text-blue-600" /> Categories Management
                  <span className="px-2.5 py-0.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 text-xs font-bold">
                    {activeWorkingHospitalLabel}
                  </span>
                </h2>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Configure diagnostic modalities & department categories for tests
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => loadAdminData(selectedAdminHospitalId)}
                  className="p-2 border border-slate-200 hover:bg-slate-50 rounded-xl text-slate-600 transition-colors cursor-pointer"
                  title="Refresh Data"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowCategoryModal(true)}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer transition-all"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create Category</span>
                </button>
              </div>
            </div>

            {/* DIAGNOSTIC CATEGORY TILES ROW MATCHING USER SCREENSHOT */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Diagnostic Department Categories ({categoriesList.length})
                </span>
                <span className="text-[11px] text-slate-500 font-medium">Click tile to filter or create report</span>
              </div>

              <div className="overflow-x-auto pb-2">
                <div className="flex items-stretch gap-2.5 min-w-max">
                  {categoriesList.map((cat) => {
                    const catUpper = String(cat.name || '').trim().toUpperCase();
                    const testCount = labTests.filter(t => String(t.category || '').trim().toUpperCase() === catUpper).length;
                    const isSelected = String(selectedCategoryFilter || '').trim().toUpperCase() === catUpper;

                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setSelectedCategoryFilter(isSelected ? 'ALL' : cat.name);
                        }}
                        className={`flex flex-col items-center justify-center p-3 w-28 rounded-lg border-2 transition-all cursor-pointer text-center ${
                          isSelected
                            ? 'border-blue-600 bg-blue-50/80 shadow-xs'
                            : 'border-blue-400/80 bg-white hover:bg-blue-50/40 hover:border-blue-600'
                        }`}
                      >
                        <div className="w-10 h-10 rounded-md bg-blue-50 flex items-center justify-center mb-1.5">
                          <CategoryIcon name={cat.icon} className="w-5 h-5 text-blue-600" />
                        </div>
                        <span className="text-[11px] font-bold text-blue-700 tracking-tight leading-tight uppercase">
                          {cat.name}
                        </span>
                        <span className="text-[10px] text-slate-400 font-semibold mt-0.5">
                          {testCount} tests
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* CATEGORIES DIRECTORY TABLE */}
            <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">All Categories Directory</h3>
                <span className="text-xs text-slate-500 font-semibold">{categoriesList.length} Total</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500 tracking-wider">
                      <th className="p-4">CATEGORY CODE</th>
                      <th className="p-4">DEPARTMENT / FULL NAME</th>
                      <th className="p-4">CONFIGURED TESTS</th>
                      <th className="p-4">STATUS</th>
                      <th className="p-4 text-right">ACTION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                    {categoriesList.map((cat) => {
                      const count = labTests.filter(t => t.category?.toUpperCase() === cat.name).length;
                      return (
                        <tr key={cat.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="p-4 font-bold text-blue-700 flex items-center gap-2">
                            <CategoryIcon name={cat.icon} className="w-4 h-4 text-blue-600" />
                            <span>{cat.name}</span>
                          </td>
                          <td className="p-4 font-semibold text-slate-800">
                            {cat.fullName}
                          </td>
                          <td className="p-4">
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700">
                              {count} Tests Configured
                            </span>
                          </td>
                          <td className="p-4">
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-800">
                              Active
                            </span>
                          </td>
                          <td className="p-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedCategoryFilter(cat.name);
                                  setActiveSection('view-reports');
                                }}
                                className="text-xs font-bold text-blue-600 hover:underline cursor-pointer"
                              >
                                View Tests
                              </button>
                              <span className="text-slate-300">•</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setReportForm(prev => ({ ...prev, category: cat.name }));
                                  setActiveSection('create-report');
                                }}
                                className="text-xs font-bold text-emerald-600 hover:underline cursor-pointer"
                              >
                                + Add Report
                              </button>
                              <span className="text-slate-300">•</span>
                              <button
                                type="button"
                                onClick={() => handleDeleteCategory(cat.name)}
                                className="text-xs font-bold text-red-600 hover:underline cursor-pointer"
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        )}

        {/* ======================================================================= */}
        {/* SECTION 2: CREATE LAB REPORTS (TEMPLATE & PARAMETERS BUILDER)           */}
        {/* ======================================================================= */}
        {activeSection === 'create-report' && (
          <div className="space-y-6">
            
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
              <div>
                <h2 className="text-xl font-bold text-slate-900 tracking-tight flex flex-wrap items-center gap-2">
                  <FilePlus2 className="w-5 h-5 text-blue-600" />
                  {editingTestId ? 'Edit Lab Report Template' : 'Create New Lab Report Template'}
                  <span className="px-2.5 py-0.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 text-xs font-bold">
                    {activeWorkingHospitalLabel}
                  </span>
                </h2>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Define diagnostic tests, parameter fields, normal ranges, and pricing
                </p>
              </div>

              {/* Quick Preset Buttons */}
              <div className="flex flex-wrap items-center gap-2 max-h-48 overflow-y-auto p-2 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-[11px] text-slate-500 font-bold hidden lg:inline">Presets:</span>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('ADA')}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  ADA
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('AEC')}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  AEC
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('AFB')}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  AFB
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('AFP')}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  AFP
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('AG_RATIO')}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  A/G Ratio
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('AMH')}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  AMH
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('AMH_PANEL')}
                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow-xs"
                >
                  AMH Panel
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('AMMONIA')}
                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow-xs"
                >
                  Ammonia
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('ANEMIA_PACKAGE')}
                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow-xs"
                >
                  Anemia Package
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('H-ALB')}
                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow-xs"
                >
                  H-ALB
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('ESR (Wintrobe)')}
                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow-xs"
                >
                  ESR (Wintrobe)
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('Fluid c/s')}
                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow-xs"
                >
                  Fluid c/s
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('Urine c/s')}
                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow-xs"
                >
                  Urine c/s
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('TB GOLD')}
                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow-xs"
                >
                  TB GOLD
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('Troponin T')}
                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow-xs"
                >
                  Troponin T
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('Blood c/s')}
                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow-xs"
                >
                  Blood c/s
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('CRP')}
                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow-xs"
                >
                  CRP
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('Troponin T')}
                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow-xs"
                >
                  Troponin T
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('Blood c/s')}
                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow-xs"
                >
                  Blood c/s
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('CRP')}
                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow-xs"
                >
                  CRP
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('Anti Cardiolipin IgG')}
                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow-xs"
                >
                  Anti Cardiolipin IgG
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('Anti Cardiolipin IgM')}
                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow-xs"
                >
                  Anti Cardiolipin IgM
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('Anti-HAV')}
                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow-xs"
                >
                  Anti-HAV
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('CCP')}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  CCP
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('WEIL_FELIX')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Weil Felix
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('WBC_COUNT')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  WBC Count
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('VLDL_CHOLESTEROL')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  VLDL Cholesterol
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('VITAMIN_D3')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Vitamin D3
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('VITAMIN_B12')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Vitamin B12
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('VDRL')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  VDRL
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('URINE_SUGAR_RANDOM')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Urine Sugar Random
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('URINE_SUGAR_PP')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Urine Sugar PP
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('URINE_SUGAR_FASTING')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Urine Sugar Fasting
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('URINE_PROTEIN_CREATININE')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Urine Protein/Creatinine
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('URINE_FOR_PROTEIN')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Urine for Protein
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('URINE_FOR_MICROALBUMIN')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Urine for Microalbumin
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('URINE_FOR_KETONE')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Urine for Ketone
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('URINE_FOR_FUNGAL')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Urine for Fungal
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('URINE_FOR_ELISA_PREGNANCY')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Urine for ELISA (Pregnancy)
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('URINE_FOR_CREATININE')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Urine for creatinine
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('URINE_FOR_CHYLE')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Urine for Chyle
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('URINE_FOR_AFB_24_HOURS')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Urine for AFB 24 hours
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('MAGNESIUM')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Magnesium
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('MALARIA_ANTIGEN')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Malaria Antigen
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('MEAN_CELL_HAEMOGLOBIN')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  MCH
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('MEAN_CELL_HAEMOGLOBIN_CON')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  MCHC
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('MEAN_CORPUSCULAR_VOLUME')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  MCV
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('FILARIAL_PARASITE')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Filarial Parasite
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('MICROALBUMIN_CREATININE_RATIO')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  UACR (Random)
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('MICROALBUMIN_URINE_24_HOURS')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Microalbumin 24h
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('MORPHOLOGY')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Morphology
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('MALARIA_PARASITE_CARD')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Malaria Parasite
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('MALARIA_PARASITE_MICROSCOPIC')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Malaria MP (Smear)
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('MEAN_PLATELET_VOLUME')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  MPV
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('MYOGLOBIN')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Myoglobin
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('NON_HDL_CHOLESTEROL')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Non-HDL Chol
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('NT_PROBNP')}
                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow-xs"
                >
                  NT-proBNP
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('PCOD')}
                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow-xs"
                >
                  PCOD
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('KALA_AZAR')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  KALA AZAR
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('INSULIN_RANDOM')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Insulin Random
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('IRON')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Iron
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('HPLC')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  HPLC
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('HSCRP')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Hscrp
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('HSV2_IGG')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  HSV-2 IgG
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('ICALCIUM')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  iCalcium
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('IGA_URINE')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  IgA (Urine)
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('INDIRECT_COOMBS')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Indirect Coomb&apos;s Test
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('IRON_STUDIES')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Iron Studies
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('LH')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  LH
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('LIPASE')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Lipase
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('LDL_CHOLESTEROL')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  LDL Cholesterol
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('LDL_HDL')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  LDL/HDL
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('LEUKEMIA_DLC')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Leukemia DLC
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('HOMOCYSTEINE')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Homocysteine
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('HIV_CARD')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  HIV (Card Test)
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('HIV_ELISA')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  HIV ELISA I/II
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('HCV')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  HCV
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('HCT')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  HCT
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('HB')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  HB
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('HAV_IGM')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  HAV IgM
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('H_ALB')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  H-ALB
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('GTT')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  GTT
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('GRAMS_STAIN')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Gram&apos;s Stain
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('GTT_PREGNANCY')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  GTT (Pregnancy)
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('GLOBULIN')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Globulin
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('GGT')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  GGT
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('GCT')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  GCT
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('G6PD')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  G6PD
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('FUNGAL_SCRAPING_SMEAR')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Fungal Scraping Smear
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('FSH')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  FSH
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('FT3')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  FT3
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('FT4')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  FT4
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('FOLIC_ACID')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Folic Acid
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('FREE_PSA')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Free PSA
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('DHEA')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  DHEA
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('DIABETIC_PACKAGE')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Diabetic Package
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('DLC')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  DLC
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('ESTRADIOL')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Estradiol
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('FERRITIN')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Ferritin
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('EGFR')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  eGFR
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('DENGUE_NS1')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Dengue NS1 Antigen
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('DLC_LEUKEMIA')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  DLC Leukemia
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('LIPID_PROFILE')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Lipid Profile
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('HBEAG')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  HBeAg
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('HBSAG')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  HBsAg
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('HBSAG_ELISA')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  HBsAg ELISA
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('HB_TLC_DLC')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  HB, TLC, DLC
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('ESR')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  ESR
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('HCV_RNA_QUANT')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  HCV RNA Quantitative
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('HDL_CHOLESTEROL')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  HDL Cholesterol
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('HSV_1_2_IGM')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  HSV-1/2 IgM
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('HSV_2_IGG')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  HSV-2 IgG
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('DIALYSIS_PACKAGE')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Dialysis Package
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('ELECTROLYTES_PANEL')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Electrolytes Panel
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('ESR_WESTERGREN')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  ESR(Westergren)
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('ESR_WINTROBE')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  ESR(Wintrobe)
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('FLUID_EXAMINATION')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Fluid Examination
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('FNAC')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  FNAC
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('DIRECT_COOMBS_TEST')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Direct Coombs Test
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('DLC_3_PARTS')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  DLC 3 Parts
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('DOUBLE_MARKER')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Double Marker
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('FASTING_BLOOD_SUGAR')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Fasting Blood Sugar
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('FASTING_INSULIN')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Fasting Insulin
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('TORCH_PROFILE')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  TORCH Profile
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('TLC')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  TLC
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('TG_HDL')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  TG / HDL
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('TESTOSTERONE_TOTAL')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Testosterone Total
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('TESTOSTERONE_FREE')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Testosterone Free
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('CUSTOM_TEST')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  test
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('T4')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  T4
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('T3')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  T3
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('STOOL_ROUTINE')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Stool Routine Examination
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('STOOL_REDUCING_SUBSTANCES')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Stool reducing substances
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('SKIN_TEST_LEPROSY')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Skin test for Leprosy
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('STOOL_CS')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Stool/cs
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('SGPT')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  SGPT
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('SGOT')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  SGOT
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('SERUM_ZINC')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Serum Zinc
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('SERUM_UREA')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Serum Urea
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('SERUM_SODIUM')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Serum Sodium
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('SERUM_PROTEIN')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Serum Protein
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('SERUM_POTASSIUM')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Serum Potassium
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('SERUM_PHOSPHORUS')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Serum Phosphorus
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('SERUM_LDH')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Serum LDH
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('SERUM_IGM')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Serum IgM
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('SERUM_ELECTROLYTE')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Serum Electrolyte
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('SERUM_ALBUMIN')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Serum Albumin
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('SERUM_ALKALINE_PHOSPHATASE')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Serum Alkaline Phosphatase
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('SERUM_AMYLASE')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Serum Amylase
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('SERUM_BILIRUBIN_DIRECT')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Serum Bilirubin (Direct)
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('SERUM_BILIRUBIN_INDIRECT')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Serum Bilirubin (Indirect)
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('SERUM_CALCIUM')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Serum Calcium
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('SERUM_CORTISOL')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Serum Cortisol
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('RUBELLA_IGM')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Rubella IgM
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('SCRUB_TYPHUS')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Scrub Typhus
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('SERUM_CHLORIDE')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Serum Chloride
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('RHEUMATOID_FACTOR_QUANTITATIVE')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-xs cursor-pointer border border-blue-200"
                >
                  Rheumatoid Factor (RA) Quant.
                </button>
              </div>
            </div>

            {/* MAIN REPORT BUILDER FORM */}
            <form onSubmit={handleSaveReport} className="space-y-6">
              
              {/* Card 1: Basic Information */}
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                  <h3 className="text-sm font-bold text-slate-900">
                    1. Test & Category Specification
                  </h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs font-semibold text-slate-700">
                  {/* Category Selection */}
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700">
                      Diagnostic Category <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={reportForm.category}
                      onChange={(e) => setReportForm({ ...reportForm, category: e.target.value })}
                      className="w-full h-9 px-3 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:border-blue-500 cursor-pointer"
                    >
                      {categoriesList.map((cat) => (
                        <option key={cat.name || cat} value={cat.name || cat}>
                          {cat.name || cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Report / Test Name */}
                  <div className="md:col-span-2 space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700">
                      Report / Test Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={reportForm.title}
                      onChange={(e) => setReportForm({ ...reportForm, title: e.target.value, test: e.target.value })}
                      placeholder="e.g. Complete Blood Count (CBC), USG Whole Abdomen, Chest X-Ray"
                      className="w-full h-9 px-3 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 pt-2 text-xs font-semibold text-slate-700">
                  {/* Base Price */}
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700">Base Price (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={reportForm.basePrice}
                      onChange={(e) => setReportForm({ ...reportForm, basePrice: e.target.value })}
                      className="w-full h-9 px-3 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:border-blue-500"
                    />
                  </div>

                  {/* Tax Percentage */}
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700">Tax (%)</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={reportForm.taxPercentage}
                      onChange={(e) => setReportForm({ ...reportForm, taxPercentage: e.target.value })}
                      className="w-full h-9 px-3 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:border-blue-500"
                    />
                  </div>

                  {/* Sample Type */}
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700">Sample / Specimen</label>
                    <input
                      type="text"
                      value={reportForm.sampleType}
                      onChange={(e) => setReportForm({ ...reportForm, sampleType: e.target.value })}
                      placeholder="e.g. Blood, Urine, Imaging Scan"
                      className="w-full h-9 px-3 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-900 outline-none focus:border-blue-500"
                    />
                  </div>

                  {/* Turnaround Time */}
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700">Turnaround Time</label>
                    <input
                      type="text"
                      value={reportForm.turnaroundTime}
                      onChange={(e) => setReportForm({ ...reportForm, turnaroundTime: e.target.value })}
                      placeholder="e.g. 2 Hours, Same Day"
                      className="w-full h-9 px-3 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-900 outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                {/* Top Heading & Report Print Title */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1 text-xs font-semibold text-slate-700">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700">Top Heading (Department on Report)</label>
                    <input
                      type="text"
                      value={reportForm.department || ''}
                      onChange={(e) => setReportForm({ ...reportForm, department: e.target.value })}
                      placeholder="e.g. BIOCHEMISTRY, HEMATOLOGY, SEROLOGY"
                      className="w-full h-9 px-3 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 uppercase outline-none focus:border-blue-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700">Report Print Heading (Sub-heading)</label>
                    <input
                      type="text"
                      value={reportForm.reportTitle || ''}
                      onChange={(e) => setReportForm({ ...reportForm, reportTitle: e.target.value })}
                      placeholder="e.g. RENAL PROFILE (KFT) (defaults to Test Name)"
                      className="w-full h-9 px-3 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 uppercase outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>

              {/* Card 2: Test Parameters & Result Fields */}
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      2. Test Parameters & Form Fields ({reportForm.parameters.length})
                    </h3>
                    <p className="text-[11px] text-slate-500 font-medium">
                      Configure parameters, measurement units, and normal reference ranges
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddParameter}
                    className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Parameter Field</span>
                  </button>
                </div>

                {/* Quick Apply Section Heading to N Parameters (e.g. RENAL PROFILE (KFT)) */}
                {reportForm.parameters.length > 0 && (
                  <div className="p-3 bg-orange-50/70 border border-orange-200 rounded-xl flex flex-wrap items-end gap-2.5 text-xs">
                    <div className="flex-1 min-w-[200px]">
                      <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">
                        Section Heading for Parameters (e.g. RENAL PROFILE (KFT))
                      </label>
                      <input
                        type="text"
                        value={bulkHeadingTitle}
                        onChange={(e) => setBulkHeadingTitle(e.target.value)}
                        placeholder="e.g. RENAL PROFILE (KFT)"
                        className="w-full h-8 px-2.5 bg-white border border-orange-300 rounded-lg text-xs font-extrabold text-slate-800 uppercase outline-none"
                      />
                    </div>
                    <div className="w-28">
                      <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">From Param #</label>
                      <input
                        type="number"
                        min={1}
                        max={reportForm.parameters.length}
                        value={bulkHeadingStart}
                        onChange={(e) => setBulkHeadingStart(Math.max(1, Math.min(reportForm.parameters.length, Number(e.target.value) || 1)))}
                        className="w-full h-8 px-2.5 bg-white border border-orange-300 rounded-lg text-xs font-bold text-slate-800 outline-none"
                      />
                    </div>
                    <div className="w-32">
                      <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">Parameters Count</label>
                      <input
                        type="number"
                        min={1}
                        max={reportForm.parameters.length}
                        value={bulkHeadingCount}
                        onChange={(e) => setBulkHeadingCount(Math.max(1, Math.min(reportForm.parameters.length, Number(e.target.value) || 1)))}
                        className="w-full h-8 px-2.5 bg-white border border-orange-300 rounded-lg text-xs font-bold text-slate-800 outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const startIdx = Math.max(0, (Number(bulkHeadingStart) || 1) - 1);
                        const countVal = Math.max(1, Number(bulkHeadingCount) || 1);
                        const headingVal = bulkHeadingTitle.trim();
                        setReportForm(prev => ({
                          ...prev,
                          parameters: prev.parameters.map((pm, idx) =>
                            idx >= startIdx && idx < startIdx + countVal ? { ...pm, group: headingVal } : pm
                          )
                        }));
                      }}
                      className="h-8 px-3 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-xs font-bold cursor-pointer"
                    >
                      Apply Heading
                    </button>
                  </div>
                )}

                {reportForm.parameters.length === 0 ? (
                  <div className="p-8 text-center border-2 border-dashed border-slate-200 rounded-xl text-slate-400">
                    <p className="text-xs font-bold">No parameter fields defined yet</p>
                    <button
                      type="button"
                      onClick={handleAddParameter}
                      className="mt-2 text-xs font-bold text-blue-600 hover:underline cursor-pointer"
                    >
                      + Click here to add your first parameter
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {reportForm.parameters.map((param, index) => (
                      <div key={index} className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200/80 items-center">
                        {/* Parameter Name */}
                        <div className="sm:col-span-3">
                          <label className="block text-[10px] font-bold text-slate-500 uppercase">Parameter Name</label>
                          <input
                            type="text"
                            required
                            value={param.name}
                            onChange={(e) => handleParameterChange(index, 'name', e.target.value)}
                            placeholder="e.g. Hemoglobin"
                            className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900 outline-none focus:border-blue-500"
                          />
                        </div>

                        {/* Gender */}
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-bold text-slate-500 uppercase">Gender</label>
                          <select
                            value={param.gender || 'Both'}
                            onChange={(e) => handleParameterChange(index, 'gender', e.target.value)}
                            className="w-full h-8 px-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 cursor-pointer"
                          >
                            <option value="Both">Both</option>
                            <option value="Male">Male</option>
                            <option value="Female">Female</option>
                          </select>
                        </div>

                        {/* Reference Range */}
                        <div className="sm:col-span-3">
                          <label className="block text-[10px] font-bold text-slate-500 uppercase">Normal / Reference Range</label>
                          <input
                            type="text"
                            value={param.referenceRange}
                            onChange={(e) => handleParameterChange(index, 'referenceRange', e.target.value)}
                            placeholder="e.g. 13.5 - 17.5"
                            className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 outline-none focus:border-blue-500"
                          />
                        </div>

                        {/* Unit */}
                        <div className="sm:col-span-1">
                          <label className="block text-[10px] font-bold text-slate-500 uppercase">Unit</label>
                          <input
                            type="text"
                            value={param.unit}
                            onChange={(e) => handleParameterChange(index, 'unit', e.target.value)}
                            placeholder="g/dL"
                            className="w-full h-8 px-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 outline-none focus:border-blue-500"
                          />
                        </div>

                        {/* Field Type */}
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-bold text-slate-500 uppercase">Field Type</label>
                          {(() => {
                            const curType = param.fieldType || 'Number';
                            const curOptsStr = param.optionsText !== undefined
                              ? param.optionsText
                              : (Array.isArray(param.valueOptions) ? param.valueOptions.map(o => (typeof o === 'string' ? o : (o?.value || ''))).filter(Boolean).join(', ') : '');
                            const selectMode = curType === 'Radio' && curOptsStr === 'Negative, Positive'
                              ? 'NegPos'
                              : (curType === 'Radio' && curOptsStr === 'Non-Reactive, Reactive'
                                ? 'Reactive'
                                : curType);
                            return (
                              <select
                                value={selectMode}
                                onChange={(e) => {
                                  const mode = e.target.value;
                                  setReportForm(prev => {
                                    const updated = [...prev.parameters];
                                    const item = { ...updated[index] };
                                    if (mode === 'NegPos') {
                                      item.fieldType = 'Radio';
                                      item.optionsText = 'Negative, Positive';
                                      item.valueOptions = ['Negative', 'Positive'];
                                    } else if (mode === 'Reactive') {
                                      item.fieldType = 'Radio';
                                      item.optionsText = 'Non-Reactive, Reactive';
                                      item.valueOptions = ['Non-Reactive', 'Reactive'];
                                    } else if (mode === 'Radio') {
                                      item.fieldType = 'Radio';
                                      if (!item.optionsText) {
                                        item.optionsText = 'Normal, Abnormal';
                                        item.valueOptions = ['Normal', 'Abnormal'];
                                      }
                                    } else {
                                      item.fieldType = mode;
                                    }
                                    updated[index] = item;
                                    return { ...prev, parameters: updated };
                                  });
                                }}
                                className="w-full h-8 px-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 cursor-pointer"
                              >
                                <option value="Number">Number</option>
                                <option value="Text">Text</option>
                                <option value="NegPos">Radio: Negative / Positive</option>
                                <option value="Reactive">Radio: Non-Reactive / Reactive</option>
                                <option value="Radio">Radio Button (Custom)</option>
                                <option value="Select">Dropdown (Select)</option>
                                <option value="Multiline">Multiline</option>
                              </select>
                            );
                          })()}
                        </div>

                        {/* Section / Group Heading, Custom Options & Formula Row */}
                        <div className="sm:col-span-12 grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-slate-200/70">
                          <div>
                            <label className="block text-[9px] font-bold text-slate-400 uppercase">Section / Group Heading (Printed above parameter)</label>
                            <input
                              type="text"
                              value={param.group || ''}
                              onChange={(e) => handleParameterChange(index, 'group', e.target.value)}
                              placeholder="e.g. RENAL PROFILE (KFT) (optional)"
                              className="w-full h-7 px-2.5 bg-white border border-slate-200 rounded-lg text-[11px] font-bold text-slate-800 uppercase outline-none focus:border-blue-400"
                            />
                          </div>
                          {(param.fieldType === 'Radio' || param.fieldType === 'Select' || param.fieldType === 'Dropdown') ? (
                            <div>
                              <label className="block text-[9px] font-bold text-slate-400 uppercase">Value Options (Comma Separated)</label>
                              <input
                                type="text"
                                value={param.optionsText !== undefined ? param.optionsText : (Array.isArray(param.valueOptions) ? param.valueOptions.map(o => (typeof o === 'string' ? o : (o?.value || ''))).filter(Boolean).join(', ') : '')}
                                onChange={(e) => handleParameterChange(index, 'optionsText', e.target.value)}
                                placeholder="e.g. Negative, Positive"
                                className="w-full h-7 px-2.5 bg-white border border-blue-200 rounded-lg text-[11px] font-semibold text-slate-800 outline-none focus:border-blue-400"
                              />
                            </div>
                          ) : (
                            <div>
                              <label className="block text-[9px] font-bold text-slate-400 uppercase">
                                Formula (Auto-Calculate) <span className="font-normal text-slate-400 normal-case">— click parameter below to insert</span>
                              </label>
                              <input
                                type="text"
                                value={param.formula || ''}
                                onChange={(e) => handleParameterChange(index, 'formula', e.target.value)}
                                placeholder="e.g. ({Serum Cholesterol} / {HDL Cholesterol})"
                                className="w-full h-7 px-2.5 bg-white border border-indigo-200 rounded-lg text-[11px] font-mono font-semibold text-indigo-900 outline-none focus:border-indigo-500"
                              />
                            </div>
                          )}
                          {(param.fieldType !== 'Radio' && param.fieldType !== 'Select' && param.fieldType !== 'Dropdown') && (() => {
                            const otherParams = reportForm.parameters
                              .map((op, oIdx) => ({ name: String(op.name || '').trim(), oIdx }))
                              .filter(op => op.name && op.oIdx !== index);
                            if (otherParams.length === 0) return null;
                            return (
                              <div className="sm:col-span-2 flex flex-wrap items-center gap-1 pt-0.5">
                                <span className="text-[9px] font-bold text-slate-400 uppercase mr-1">Variables:</span>
                                {otherParams.map((op) => (
                                  <button
                                    key={`${op.oIdx}-${op.name}`}
                                    type="button"
                                    onClick={() => handleParameterChange(index, 'formula', `${param.formula || ''}${param.formula ? ' ' : ''}{${op.name}}`)}
                                    className="px-1.5 py-0.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded text-[10px] font-bold cursor-pointer transition-colors"
                                    title={`Insert {${op.name}} into formula`}
                                  >
                                    + {op.name}
                                  </button>
                                ))}
                                {param.formula && (
                                  <button
                                    type="button"
                                    onClick={() => handleParameterChange(index, 'formula', '')}
                                    className="px-1.5 py-0.5 bg-slate-100 hover:bg-red-50 text-slate-500 hover:text-red-600 rounded text-[10px] font-bold cursor-pointer ml-auto"
                                  >
                                    Clear Formula
                                  </button>
                                )}
                              </div>
                            );
                          })()}
                        </div>

                        {/* Reorder & Remove Actions */}
                        <div className="sm:col-span-1 flex items-center justify-center gap-0.5 pt-3 sm:pt-0">
                          <button
                            type="button"
                            onClick={() => handleMoveParameter(index, -1)}
                            disabled={index === 0}
                            className="px-1.5 py-1 text-slate-400 hover:text-blue-600 disabled:opacity-30 rounded hover:bg-blue-50 text-xs font-bold cursor-pointer"
                            title="Move up"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveParameter(index, 1)}
                            disabled={index === reportForm.parameters.length - 1}
                            className="px-1.5 py-1 text-slate-400 hover:text-blue-600 disabled:opacity-30 rounded hover:bg-blue-50 text-xs font-bold cursor-pointer"
                            title="Move down"
                          >
                            ↓
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveParameter(index)}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                            title="Delete parameter"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Dropdown Options Editor when Field Type is Select */}
                        {param.fieldType === 'Select' && (
                          <div className="sm:col-span-12 pt-1.5 border-t border-slate-200/70">
                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                              Dropdown Choices (comma-separated, e.g. Negative, Positive, Borderline)
                            </label>
                            <input
                              type="text"
                              value={
                                param.optionsText !== undefined
                                  ? param.optionsText
                                  : (Array.isArray(param.valueOptions)
                                      ? param.valueOptions.map(o => (typeof o === 'object' ? o.value : o)).filter(Boolean).join(', ')
                                      : '')
                              }
                              onChange={(e) => handleParameterChange(index, 'optionsText', e.target.value)}
                              placeholder="Negative, Positive, Indeterminate"
                              className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 outline-none focus:border-blue-500"
                            />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Card 3: Default Notes, Remarks, Comment & Interpretation Template */}
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      3. Default Report Notes, Remarks, Comment & Interpretation Template
                    </h3>
                    <p className="text-[11px] text-slate-500 font-medium">
                      Add multiple default NOTE, Remarks, Comment, and Interpretation blocks auto-filled when entering results
                    </p>
                  </div>
                </div>

                {/* + NOTE, + Remarks, + Comment Buttons */}
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setReportForm(prev => ({
                      ...prev,
                      customSections: [...(prev.customSections || []), { id: `sec_${Date.now()}_${Math.random()}`, type: 'notes', heading: 'NOTE:', text: '' }]
                    }))}
                    className="px-3 py-1.5 rounded-lg border transition-colors cursor-pointer flex items-center gap-1 bg-white hover:bg-orange-50 border-slate-200 hover:border-orange-200 text-slate-700 hover:text-orange-600"
                  >
                    <span>+ NOTE</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportForm(prev => ({
                      ...prev,
                      customSections: [...(prev.customSections || []), { id: `sec_${Date.now()}_${Math.random()}`, type: 'remarks', heading: 'Remarks', text: '' }]
                    }))}
                    className="px-3 py-1.5 rounded-lg border transition-colors cursor-pointer flex items-center gap-1 bg-white hover:bg-orange-50 border-slate-200 hover:border-orange-200 text-slate-700 hover:text-orange-600"
                  >
                    <span>+ Remarks</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportForm(prev => ({
                      ...prev,
                      customSections: [...(prev.customSections || []), { id: `sec_${Date.now()}_${Math.random()}`, type: 'advice', heading: 'Comment', text: '' }]
                    }))}
                    className="px-3 py-1.5 rounded-lg border transition-colors cursor-pointer flex items-center gap-1 bg-white hover:bg-orange-50 border-slate-200 hover:border-orange-200 text-slate-700 hover:text-orange-600"
                  >
                    <span>+ Comment</span>
                  </button>
                </div>

                {/* Multiple Note / Remarks / Comment Sections */}
                {Array.isArray(reportForm.customSections) && reportForm.customSections.length > 0 && (
                  <div className="space-y-3">
                    {reportForm.customSections.map((sec) => (
                      <div key={sec.id} className="space-y-1.5 p-3 border border-slate-200 rounded-xl bg-slate-50/40">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-bold text-slate-400 uppercase">Heading:</span>
                            <input
                              type="text"
                              value={sec.heading}
                              onChange={(e) => {
                                const val = e.target.value;
                                setReportForm(prev => ({
                                  ...prev,
                                  customSections: (prev.customSections || []).map(item => item.id === sec.id ? { ...item, heading: val } : item)
                                }));
                              }}
                              placeholder="NOTE:"
                              className="h-7 px-2.5 border border-orange-200 bg-white rounded-md text-xs font-bold text-slate-800 outline-none focus:border-orange-500 w-56"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => setReportForm(prev => ({
                              ...prev,
                              customSections: (prev.customSections || []).filter(item => item.id !== sec.id)
                            }))}
                            className="px-2 py-0.5 text-[11px] font-bold text-rose-600 hover:bg-rose-50 rounded border border-rose-200 cursor-pointer"
                          >
                            ✕ Remove
                          </button>
                        </div>
                        <textarea
                          rows="2"
                          value={sec.text}
                          onChange={(e) => {
                            const val = e.target.value;
                            setReportForm(prev => ({
                              ...prev,
                              customSections: (prev.customSections || []).map(item => item.id === sec.id ? { ...item, text: val } : item)
                            }));
                            e.target.style.height = 'auto';
                            e.target.style.height = `${Math.max(e.target.scrollHeight, 60)}px`;
                          }}
                          placeholder={`Enter default ${sec.heading || 'details'}...`}
                          className="w-full p-3 border border-slate-200 bg-white rounded-lg text-xs font-bold text-slate-800 outline-none focus:border-orange-500 overflow-hidden min-h-[60px]"
                        />
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <div>
                    <h4 className="text-xs font-bold text-slate-800">
                      Default Interpretation Template
                    </h4>
                    <p className="text-[11px] text-slate-500 font-medium">
                      Standard template text or Culture &amp; Sensitivity table auto-filled when lab technician or doctor enters results
                    </p>
                  </div>
                  <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setInterpretationEditorMode('visual')}
                      className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${interpretationEditorMode === 'visual' ? 'bg-white text-blue-600 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}`}
                    >
                      Visual Table Editor
                    </button>
                    <button
                      type="button"
                      onClick={() => setInterpretationEditorMode('code')}
                      className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${interpretationEditorMode === 'code' ? 'bg-white text-blue-600 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}`}
                    >
                      HTML / Text
                    </button>
                  </div>
                </div>

                {interpretationEditorMode === 'visual' ? (
                  <div className="border border-slate-300 rounded-xl overflow-hidden bg-white">
                    <div className="flex flex-wrap items-center gap-1.5 px-3 py-2 bg-slate-50 border-b border-slate-200 text-xs">
                      <button
                        type="button"
                        onClick={() => document.execCommand('bold', false, null)}
                        className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 font-bold cursor-pointer"
                        title="Bold"
                      >
                        B
                      </button>
                      <button
                        type="button"
                        onClick={() => document.execCommand('italic', false, null)}
                        className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 italic cursor-pointer"
                        title="Italic"
                      >
                        I
                      </button>
                      <button
                        type="button"
                        onClick={() => document.execCommand('justifyLeft', false, null)}
                        className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold cursor-pointer"
                      >
                        Left
                      </button>
                      <button
                        type="button"
                        onClick={() => document.execCommand('justifyCenter', false, null)}
                        className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold cursor-pointer"
                      >
                        Center
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const tableHtml = `<table style="width:100%; border-collapse:collapse; margin-top:8px;"><thead><tr><th style="border:1px solid #cbd5e1; padding:6px 8px; text-align:left;">Column 1</th><th style="border:1px solid #cbd5e1; padding:6px 8px; text-align:left;">Column 2</th><th style="border:1px solid #cbd5e1; padding:6px 8px; text-align:left;">Column 3</th></tr></thead><tbody><tr><td style="border:1px solid #cbd5e1; padding:5px 8px;"></td><td style="border:1px solid #cbd5e1; padding:5px 8px;"></td><td style="border:1px solid #cbd5e1; padding:5px 8px;"></td></tr></tbody></table>`;
                          const next = reportForm.interpretation ? `${reportForm.interpretation}\n${tableHtml}` : tableHtml;
                          setReportForm({ ...reportForm, interpretation: next });
                        }}
                        className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold cursor-pointer"
                      >
                        + Insert Table
                      </button>
                    </div>
                    <div
                      ref={visualEditorRef}
                      contentEditable
                      suppressContentEditableWarning
                      onInput={(e) => {
                        const html = e.currentTarget?.innerHTML ?? '';
                        setReportForm(prev => ({ ...prev, interpretation: html }));
                      }}
                      className="min-h-[220px] max-h-[520px] overflow-y-auto p-4 text-xs text-slate-800 outline-none focus:bg-slate-50/30 [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-slate-300 [&_th]:bg-slate-50 [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-bold [&_td]:border [&_td]:border-slate-300 [&_td]:px-2.5 [&_td]:py-1.5"
                    />
                  </div>
                ) : (
                  <textarea
                    ref={interpretationTextareaRef}
                    value={reportForm.interpretation}
                    onChange={(e) => {
                      setReportForm({ ...reportForm, interpretation: e.target.value });
                      e.target.style.height = 'auto';
                      e.target.style.height = `${Math.max(e.target.scrollHeight, 90)}px`;
                    }}
                    onInput={(e) => {
                      e.target.style.height = 'auto';
                      e.target.style.height = `${Math.max(e.target.scrollHeight, 90)}px`;
                    }}
                    placeholder="Enter default interpretation or findings template..."
                    className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 outline-none focus:border-blue-500 overflow-hidden transition-[height] duration-75 min-h-[90px]"
                  />
                )}
              </div>

              {/* Submit / Action Controls */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveSection('view-reports')}
                  className="px-4 py-2.5 border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingReport}
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-sm flex items-center gap-2 cursor-pointer transition-all disabled:opacity-50"
                >
                  {savingReport ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving Report Template...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>{editingTestId ? 'Update Report Template' : 'Save & Publish Lab Report'}</span>
                    </>
                  )}
                </button>
              </div>

            </form>

          </div>
        )}

        {/* ======================================================================= */}
        {/* SECTION 3: VIEW LAB REPORTS (CATALOG & DIRECTORY)                       */}
        {/* ======================================================================= */}
        {activeSection === 'view-reports' && (
          <div className="space-y-6">
            
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
              <div>
                <h2 className="text-xl font-bold text-slate-900 tracking-tight flex flex-wrap items-center gap-2">
                  <FileText className="w-5 h-5 text-blue-600" /> View Lab Reports Directory
                  <span className="px-2.5 py-0.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 text-xs font-bold">
                    {activeWorkingHospitalLabel}
                  </span>
                </h2>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Browse, search, and manage all configured diagnostic test reports
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setEditingTestId(null);
                  setActiveSection('create-report');
                }}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer transition-all shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Create Lab Report</span>
              </button>
            </div>

            {/* Filter & Search Bar */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                {/* Search Input */}
                <div className="relative flex-1 sm:max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search test name, category, or parameter..."
                    className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <span className="text-xs text-slate-500 font-bold shrink-0">
                  Showing {filteredTests.length} of {labTests.length} Reports
                </span>
              </div>

              {/* Category Filter Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setSelectedCategoryFilter('ALL')}
                  className={`px-3 py-1 rounded-lg transition-all cursor-pointer shrink-0 ${
                    selectedCategoryFilter === 'ALL'
                      ? 'bg-slate-900 text-white font-bold'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  All ({labTests.length})
                </button>
                {categoriesList.map(cat => {
                  const catUpper = String(cat.name || '').trim().toUpperCase();
                  const count = labTests.filter(t => String(t.category || '').trim().toUpperCase() === catUpper).length;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategoryFilter(cat.name)}
                      className={`px-3 py-1 rounded-lg transition-all cursor-pointer shrink-0 ${
                        String(selectedCategoryFilter || '').trim().toUpperCase() === catUpper
                          ? 'bg-blue-600 text-white font-bold'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {cat.name} ({count})
                    </button>
                  );
                })}
              </div>
            </div>

            {/* REPORTS GRID / TABLE */}
            {loadingData ? (
              <div className="py-16 text-center">
                <Loader2 className="w-8 h-8 animate-spin text-blue-600 mx-auto" />
                <p className="text-xs text-slate-500 font-semibold mt-2">Loading lab reports...</p>
              </div>
            ) : filteredTests.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-slate-400 shadow-xs">
                <FileText className="w-12 h-12 mx-auto text-slate-300 mb-2" />
                <p className="font-bold text-slate-700 text-sm">No Lab Reports Found</p>
                <p className="text-xs text-slate-400 mt-1">Try selecting another category or create a new test report.</p>
                <button
                  type="button"
                  onClick={() => setActiveSection('create-report')}
                  className="mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create Lab Report Now</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredTests.map((test) => (
                  <div
                    key={test._id}
                    className="bg-white border border-slate-200 hover:border-blue-400 rounded-2xl p-5 shadow-2xs hover:shadow-md transition-all flex flex-col justify-between"
                  >
                    <div>
                      {/* Top Header */}
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <span className="px-2.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase bg-blue-50 text-blue-700 border border-blue-200">
                          {test.category || 'LAB'}
                        </span>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setPreviewTest(test)}
                            className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                            title="Preview Lab Report"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEditReport(test)}
                            className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                            title="Edit Report Template"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTest(test._id)}
                            className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                            title="Delete Report"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Title & Pricing */}
                      <h4 className="text-base font-bold text-slate-900 leading-snug">
                        {test.title || test.test}
                      </h4>
                      <p className="text-xs text-slate-500 font-semibold mt-1">
                        Price: <span className="text-slate-900 font-black">₹{test.basePrice || 0}</span>
                      </p>

                      {/* Parameters Preview */}
                      <div className="mt-3 pt-3 border-t border-slate-100 space-y-1">
                        <span className="text-[10px] font-bold uppercase text-slate-500 block">
                          Parameters ({test.parameters?.length || 0})
                        </span>
                        {Array.isArray(test.parameters) && test.parameters.length > 0 ? (
                          <div className="space-y-1 max-h-28 overflow-y-auto pr-1">
                            {test.parameters.slice(0, 4).map((p, idx) => (
                              <div key={idx} className="flex items-center justify-between text-[11px] bg-slate-50 px-2 py-1 rounded border border-slate-100">
                                <span className="font-semibold text-slate-800 truncate">{p.name}</span>
                                <span className="text-[10px] text-slate-500 font-medium shrink-0 ml-1">
                                  {p.referenceRange || p.unit || '-'}
                                </span>
                              </div>
                            ))}
                            {test.parameters.length > 4 && (
                              <p className="text-[10px] text-blue-600 font-bold text-center pt-0.5">
                                + {test.parameters.length - 4} more parameters
                              </p>
                            )}
                          </div>
                        ) : (
                          <p className="text-[11px] text-slate-400 italic">No parameter fields defined</p>
                        )}
                      </div>
                    </div>

                    {/* Card Footer Actions */}
                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewTest(test)}
                        className="text-xs font-bold text-slate-700 hover:text-blue-600 flex items-center gap-1.5 cursor-pointer bg-slate-50 hover:bg-blue-50 px-2.5 py-1.5 rounded-lg border border-slate-200 transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5 text-blue-600" />
                        <span>Preview Report</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenEditReport(test)}
                        className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-0.5 cursor-pointer"
                      >
                        <span>Manage Template</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

          </div>
        )}



      </main>

      {/* ========================================================================= */}
      {/* 3. MODAL: CREATE NEW CATEGORY                                             */}
      {/* ========================================================================= */}
      {showCategoryModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xl max-w-md w-full space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <FolderPlus className="w-5 h-5 text-blue-600" />
                Create Diagnostic Category
              </h3>
              <button
                type="button"
                onClick={() => setShowCategoryModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCategory} className="space-y-4 text-xs font-semibold text-slate-700">
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-700">
                  Category Short Code / Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={categoryForm.name}
                  onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })}
                  placeholder="e.g. HISTOPATHOLOGY, NUCLEAR MED"
                  className="w-full h-9 px-3 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 uppercase outline-none focus:border-blue-500"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-700">
                  Full Department Title
                </label>
                <input
                  type="text"
                  value={categoryForm.fullName}
                  onChange={(e) => setCategoryForm({ ...categoryForm, fullName: e.target.value })}
                  placeholder="e.g. Histopathology & Biopsy"
                  className="w-full h-9 px-3 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:border-blue-500"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-700">
                  Category Icon
                </label>
                <select
                  value={categoryForm.icon}
                  onChange={(e) => setCategoryForm({ ...categoryForm, icon: e.target.value })}
                  className="w-full h-9 px-3 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="FlaskConical">Flask / Lab</option>
                  <option value="Activity">Activity / Ultrasound</option>
                  <option value="Scan">Scan / X-Ray / CT / MRI</option>
                  <option value="HeartPulse">Heart Pulse / ECG</option>
                  <option value="Brain">Brain / EEG</option>
                  <option value="Stethoscope">Stethoscope / Cardiology</option>
                  <option value="Smile">Smile / Dental OPG</option>
                  <option value="Globe">Globe / Outsource</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCategoryModal(false)}
                  className="px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCategory}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold cursor-pointer transition-all disabled:opacity-50"
                >
                  {savingCategory ? 'Creating...' : 'Save Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. MODAL: PREVIEW LAB REPORT TEMPLATE                                    */}
      {/* ========================================================================= */}
      {previewTest && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-3xl w-full my-8 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-blue-600 rounded-lg text-white">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold leading-tight flex items-center gap-2">
                    <span>{previewTest.title || previewTest.test}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase bg-blue-500/30 text-blue-200 border border-blue-400/30">
                      {previewTest.category || 'LAB'}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Official Diagnostic Report Template Preview
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center bg-slate-800 p-1 rounded-lg border border-slate-700 gap-1 text-[11px] font-bold">
                  {[
                    { id: 'system', label: 'Letterhead' },
                    { id: 'preprinted', label: 'Pre-Printed' },
                    { id: 'photo', label: 'Photo Letterhead' }
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPreviewLetterheadMode(opt.id)}
                      className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        previewLetterheadMode === opt.id
                          ? 'bg-orange-500 text-white shadow-xs'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const win = window.open('', '_blank', 'width=900,height=700');
                    if (!win) return;
                    const hs = adminHospitalSettings || {};
                    const hospName = activeWorkingHospital?.name || hs.hospitalName || user?.hospitalName || 'Diagnostic Laboratory';
                    const hospHeading = hs.hospitalHeading || '';
                    const hospAddress = hs.address || '';
                    const hospReg = hs.regNo || hs.registrationNumber || '';
                    const hospGst = hs.gstNumber || hs.gst || '';
                    const hospPhone = [hs.phone, hs.mobile, hs.phone2].filter(Boolean).join(', ');
                    const hospEmail = hs.email || '';
                    const hospLogo = hs.logoUrl || hs.hospitalLogo || '';
                    const lhBanner = hs.letterheadImageUrl || hs.letterheadBannerUrl || '';
                    const hdrHeight = hs.letterheadHeaderHeight || 4.6;
                    const ftrHeight = hs.letterheadFooterHeight || 2.0;

                    let headerHtml = '';
                    if (previewLetterheadMode === 'preprinted') {
                      headerHtml = `<div style="height:${hdrHeight}cm;"></div>`;
                    } else if (previewLetterheadMode === 'photo') {
                      headerHtml = lhBanner
                        ? `<div style="height:${hdrHeight}cm;margin-bottom:12px;"><img src="${lhBanner}" style="width:100%;height:100%;object-fit:fill;" /></div>`
                        : `<div style="height:${hdrHeight}cm;border:1px dashed #cbd5e1;display:flex;align-items:center;justify-content:center;font-size:11px;color:#64748b;margin-bottom:12px;">No Photo Letterhead Uploaded in Hospital Settings</div>`;
                    } else {
                      headerHtml = `
                        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:14px;">
                          <div style="display:flex;align-items:center;gap:12px;">
                            ${hospLogo ? `<img src="${hospLogo}" style="width:52px;height:52px;object-fit:contain;" />` : ''}
                            <div>
                              <div style="font-size:18px;font-weight:900;color:#0f172a;">${hospName}</div>
                              ${hospHeading ? `<div style="font-size:11px;font-weight:700;color:#ea580c;">${hospHeading}</div>` : ''}
                              ${hospAddress ? `<div style="font-size:10px;color:#475569;margin-top:2px;">${hospAddress}</div>` : ''}
                              ${(hospReg || hospGst) ? `<div style="font-size:9px;color:#64748b;margin-top:2px;">${hospReg ? `Reg No: ${hospReg}` : ''}${hospReg && hospGst ? ' | ' : ''}${hospGst ? `GSTIN: ${hospGst}` : ''}</div>` : ''}
                            </div>
                          </div>
                          <div style="text-align:right;font-size:10px;color:#334155;">
                            ${hospPhone ? `<div style="font-weight:800;">📞 ${hospPhone}</div>` : ''}
                            ${hospEmail ? `<div>✉ ${hospEmail}</div>` : ''}
                          </div>
                        </div>`;
                    }

                    let lastGrp = null;
                    const paramsHtml = (previewTest.parameters || []).map((pm) => {
                      let grpRow = '';
                      if (pm.group && pm.group !== lastGrp) {
                        lastGrp = pm.group;
                        grpRow = `<tr style="background:#f1f5f9;"><td colspan="4" style="padding:5px 10px;font-weight:900;text-transform:uppercase;font-size:11px;border-top:1px solid #cbd5e1;border-bottom:1px solid #cbd5e1;">${pm.group}</td></tr>`;
                      }
                      return `${grpRow}<tr>
                        <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;font-weight:700;">${pm.name || pm.displayName || ''}</td>
                        <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;color:#64748b;">—</td>
                        <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;">${pm.unit || '—'}</td>
                        <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;">${pm.referenceRange || '—'}</td>
                      </tr>`;
                    }).join('');

                    const customSecsHtml = (Array.isArray(previewTest.customSections) ? previewTest.customSections : [])
                      .filter(s => String(s?.text || '').trim() !== '')
                      .map(s => {
                        const lbl = String(s.heading || 'NOTE:').trim() || 'NOTE:';
                        const lblFmt = lbl.endsWith(':') ? lbl : `${lbl}:`;
                        return `<div style="margin-top:10px;font-size:11px;line-height:1.5;white-space:pre-wrap;"><div style="font-weight:900;margin-bottom:2px;">${lblFmt}</div><div>${String(s.text).trim()}</div></div>`;
                      }).join('');

                    const cleanInterpText = String(previewTest.interpretation || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
                    const interpHtml = cleanInterpText
                      ? `<div style="margin-top:16px;padding-top:10px;border-top:1px solid #cbd5e1;font-size:11px;white-space:pre-wrap;"><b>INTERPRETATION:</b><br/>${previewTest.interpretation}</div>`
                      : '';

                    win.document.write(`
                      <html><head><title>${previewTest.title || previewTest.test}</title>
                      <style>@page{size:A4;margin:10mm;}body{font-family:Arial,sans-serif;color:#0f172a;margin:0;padding:16px;}table{width:100%;border-collapse:collapse;font-size:12px;}th{background:#f1f5f9;text-align:left;padding:8px 10px;border-bottom:2px solid #cbd5e1;font-size:11px;text-transform:uppercase;}</style>
                      </head><body>
                        ${headerHtml}
                        <div style="text-align:center;border-bottom:2px solid #0f172a;padding-bottom:6px;margin-bottom:12px;">
                          <div style="font-size:13px;font-weight:900;text-transform:uppercase;">${previewTest.department || (previewTest.category === 'LAB' ? 'BIOCHEMISTRY & PATHOLOGY' : previewTest.category)}</div>
                          <div style="font-size:12px;font-weight:800;color:#ea580c;margin-top:2px;text-transform:uppercase;">${previewTest.reportTitle || previewTest.title || previewTest.test}</div>
                        </div>
                        <table>
                          <thead><tr><th>Investigation</th><th>Result</th><th>Unit</th><th>Reference Range</th></tr></thead>
                          <tbody>${paramsHtml}</tbody>
                        </table>
                        ${customSecsHtml}
                        ${interpHtml}
                        ${previewLetterheadMode === 'preprinted' ? `<div style="height:${ftrHeight}cm;"></div>` : ''}
                      </body></html>
                    `);
                    win.document.close();
                    setTimeout(() => win.print(), 300);
                  }}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const testToEdit = previewTest;
                    setPreviewTest(null);
                    handleOpenEditReport(testToEdit);
                  }}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit Template</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTest(null)}
                  className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body / Report Sheet View */}
            <div className="p-6 md:p-8 space-y-6 max-h-[80vh] overflow-y-auto bg-slate-50/50">
              {/* Live Letterhead Preview Banner */}
              {(() => {
                const hs = adminHospitalSettings || {};
                const hospName = activeWorkingHospital?.name || hs.hospitalName || user?.hospitalName || 'Diagnostic Laboratory';
                const lhBanner = hs.letterheadImageUrl || hs.letterheadBannerUrl || '';
                const hospLogo = hs.logoUrl || hs.hospitalLogo || '';
                if (previewLetterheadMode === 'preprinted') {
                  return (
                    <div
                      style={{ height: `${hs.letterheadHeaderHeight || 4.6}cm` }}
                      className="w-full bg-white border border-dashed border-slate-300 rounded-xl flex items-center justify-center text-xs font-semibold text-slate-400"
                    >
                      Pre-Printed Letterhead Space ({hs.letterheadHeaderHeight || 4.6} cm)
                    </div>
                  );
                }
                if (previewLetterheadMode === 'photo') {
                  return lhBanner ? (
                    <div style={{ height: `${hs.letterheadHeaderHeight || 4.6}cm` }} className="w-full bg-white rounded-xl overflow-hidden border border-slate-200">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={lhBanner} alt="Photo Letterhead" className="w-full h-full object-fill" />
                    </div>
                  ) : (
                    <div className="w-full py-6 bg-amber-50 border border-dashed border-amber-300 rounded-xl flex items-center justify-center text-xs font-semibold text-amber-700">
                      No Photo Letterhead uploaded in Hospital Settings
                    </div>
                  );
                }
                return (
                  <div className="bg-white p-4 rounded-xl border-b-2 border-slate-900 shadow-2xs flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      {hospLogo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={hospLogo} alt="Logo" className="w-12 h-12 object-contain" />
                      ) : (
                        <div className="w-12 h-12 bg-slate-100 rounded-lg flex items-center justify-center font-bold text-slate-400 text-[10px]">LOGO</div>
                      )}
                      <div>
                        <h3 className="text-base font-black text-slate-900">{hospName}</h3>
                        {hs.hospitalHeading && <p className="text-[11px] font-bold text-orange-600">{hs.hospitalHeading}</p>}
                        {hs.address && <p className="text-[10px] text-slate-500">{hs.address}</p>}
                      </div>
                    </div>
                    <div className="text-right text-[10px] text-slate-600 space-y-0.5">
                      {(hs.phone || hs.mobile) && <p className="font-bold text-slate-900">📞 {[hs.phone, hs.mobile].filter(Boolean).join(', ')}</p>}
                      {hs.email && <p>✉ {hs.email}</p>}
                    </div>
                  </div>
                );
              })()}
              
              {/* Report Header Simulation */}
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-3">
                  <div>
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-400">Department / Category</h4>
                    <p className="text-sm font-extrabold text-blue-600 uppercase mt-0.5">
                      {previewTest.category === 'LAB' ? 'BIOCHEMISTRY & PATHOLOGY' : previewTest.category}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-xs font-medium text-slate-600">
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Sample Type</span>
                      <span className="font-bold text-slate-800">{previewTest.sampleType || 'Blood Serum'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Turnaround Time</span>
                      <span className="font-bold text-slate-800">{previewTest.turnaroundTime || 'Same Day'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Base Price</span>
                      <span className="font-bold text-slate-900 font-mono">₹{previewTest.basePrice || 0}</span>
                    </div>
                  </div>
                </div>

                {previewTest.description && (
                  <p className="text-xs text-slate-600 italic">
                    {previewTest.description}
                  </p>
                )}
              </div>

              {/* Parameters Table */}
              <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                <div className="bg-slate-100 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-700">
                    Investigation Parameters ({previewTest.parameters?.length || 0})
                  </h4>
                  <span className="text-[10px] font-bold text-slate-500">
                    Template Format
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-black text-slate-600 uppercase tracking-wider">
                        <th className="py-2.5 px-4">Investigation / Parameter</th>
                        <th className="py-2.5 px-4">Result / Option Choices</th>
                        <th className="py-2.5 px-4">Unit</th>
                        <th className="py-2.5 px-4">Reference Range</th>
                        <th className="py-2.5 px-4">Gender</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {Array.isArray(previewTest.parameters) && previewTest.parameters.length > 0 ? (
                        previewTest.parameters.map((param, idx) => (
                          <tr key={idx} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-3 px-4 font-bold text-slate-900">
                              {param.name}
                            </td>
                            <td className="py-3 px-4">
                              {Array.isArray(param.valueOptions) && param.valueOptions.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {param.valueOptions.map((opt, oIdx) => (
                                    <span
                                      key={oIdx}
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                                        opt.isAbnormal
                                          ? 'bg-red-50 text-red-700 border-red-200'
                                          : 'bg-slate-100 text-slate-700 border-slate-200'
                                      }`}
                                    >
                                      {opt.value}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-slate-400 italic text-[11px]">
                                  [Technician Entry]
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 font-semibold text-slate-600">
                              {param.unit || '-'}
                            </td>
                            <td className="py-3 px-4 font-mono font-semibold text-slate-800">
                              {param.referenceRange || '-'}
                            </td>
                            <td className="py-3 px-4 text-[11px] font-medium text-slate-500">
                              {param.gender || 'Both'}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan="5" className="py-6 text-center text-slate-400 italic">
                            No parameter rows configured for this test.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Custom Note / Remarks / Comment Sections */}
              {Array.isArray(previewTest.customSections) && previewTest.customSections.some(s => String(s?.text || '').trim() !== '') && (
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-2.5">
                  {previewTest.customSections
                    .filter(s => String(s?.text || '').trim() !== '')
                    .map((sec, sIdx) => (
                      <div key={sIdx} className="text-xs text-slate-800 leading-relaxed whitespace-pre-wrap">
                        <div className="font-black text-slate-900 uppercase mb-0.5">
                          {String(sec.heading || 'NOTE:').trim().replace(/:$/, '')}:
                        </div>
                        <div className="font-medium">{String(sec.text).trim()}</div>
                      </div>
                    ))}
                </div>
              )}

              {/* Interpretation & Remarks Section */}
              {String(previewTest.interpretation || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim() !== '' && (
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                    <span>Clinical Interpretation & Reference Remarks</span>
                  </h4>
                  <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 text-xs text-slate-800 font-medium whitespace-pre-wrap leading-relaxed" dangerouslySetInnerHTML={{ __html: previewTest.interpretation }} />
                </div>
              )}

              {/* Notes / Special Instructions if any */}
              {previewTest.notes && previewTest.notes !== previewTest.interpretation && (
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1">
                  <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                    Additional Notes
                  </h4>
                  <p className="text-xs text-slate-700 whitespace-pre-wrap">
                    {previewTest.notes}
                  </p>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="bg-white px-6 py-4 border-t border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-500 font-medium">
                Report Template Key: <span className="font-mono text-slate-700">{previewTest.testKey || previewTest._id}</span>
              </span>
              <button
                type="button"
                onClick={() => setPreviewTest(null)}
                className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

export default function LabAdminPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const isAdmin = ['admin', 'lab_admin', 'labadmin', 'superadmin', 'hospital_admin'].includes(String(user?.role || '').toLowerCase());

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#F8FAFC] via-blue-50/20 to-orange-50/20 flex flex-col items-center justify-center p-4">
        <div className="text-center mb-8">
          <div className="w-16 h-16 rounded-3xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-xl shadow-blue-500/20 mx-auto mb-4">
            <ShieldCheck className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">Lab Admin Portal</h1>
          <p className="text-xs text-slate-500 font-medium mt-1">Sign in with Lab Admin credentials to manage catalog & categories</p>
          {user && !isAdmin && (
            <div className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
              <span>Signed in as {user.username || user.name} ({user.role || 'lab'}). Sign in with an Admin account below or</span>
              <button
                type="button"
                onClick={() => router.push('/dashboard')}
                className="underline font-bold text-amber-900 cursor-pointer"
              >
                Go to Dashboard
              </button>
            </div>
          )}
        </div>
        <Suspense fallback={<Loader2 className="w-6 h-6 animate-spin text-blue-600" />}>
          <AdminLoginForm />
        </Suspense>
      </div>
    );
  }

  return (
    <Suspense fallback={<Loader2 className="w-6 h-6 animate-spin text-blue-600" />}>
      <LabAdminDashboard />
    </Suspense>
  );
}
