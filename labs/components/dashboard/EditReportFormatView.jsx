'use client';

import React, { useState, useEffect } from 'react';
import {
  Edit3,
  Search,
  FileText,
  Layers,
  Plus,
  ArrowUp,
  ArrowDown,
  Trash2,
  Loader2,
  Save
} from 'lucide-react';

const DEFAULT_WIDAL_ANTIGENS = [
  'SALMONELLA TYPHI,O',
  'SALMONELLA TYPHI,H',
  'SALMONELLA PARATYPHI AH',
  'SALMONELLA PARATYPHI BH'
];
const DEFAULT_WIDAL_DILUTIONS = ['1:20', '1:40', '1:80', '1:160', '1:320'];

export default function EditReportFormatView({
  availableLabTests,
  setAvailableLabTests,
  hospitalSettings,
  api,
  showToast,
  initialTest
}) {
  // Edit Report Format (Hospital-Specific) States
  const [formatSearchQuery, setFormatSearchQuery] = useState('');
  const [formatCategoryFilter, setFormatCategoryFilter] = useState('ALL');
  const [selectedFormatTestId, setSelectedFormatTestId] = useState('');
  const [savingFormat, setSavingFormat] = useState(false);
  const [showFormatPreview, setShowFormatPreview] = useState(false);
  const [activeFormatFormulaIdx, setActiveFormatFormulaIdx] = useState(null);
  const [formatForm, setFormatForm] = useState({
    _id: '',
    category: 'LAB',
    title: '',
    department: '',
    reportTitle: '',
    basePrice: 0,
    taxPercentage: 0,
    totalAmount: 0,
    forGender: 'Both',
    interpretation: '',
    customSections: [],
    parameters: []
  });

  const handleSelectTestForFormat = (testObj) => {
    if (!testObj) return;
    setSelectedFormatTestId(testObj._id);
    setActiveFormatFormulaIdx(null);
    const isWidal = String(testObj.title || testObj.test || '').toLowerCase().includes('widal');
    const rawParams = Array.isArray(testObj.parameters) ? testObj.parameters : [];
    const hasWidalRows = rawParams.some(p => p.fieldType === 'WidalRow');
    let mappedParams;
    if (isWidal && !hasWidalRows && rawParams.length === 0) {
      const defRow = { '1:20': '+', '1:40': '+', '1:80': '-', '1:160': '-', '1:320': '-' };
      mappedParams = DEFAULT_WIDAL_ANTIGENS.map((ant) => ({
        group: DEFAULT_WIDAL_DILUTIONS.join(','),
        name: ant,
        unit: '',
        referenceRange: JSON.stringify(defRow),
        gender: 'Both',
        fieldType: 'WidalRow',
        valueOptions: [],
        formula: '',
        isCalculated: false
      }));
    } else {
      mappedParams = rawParams.map(p => ({
        ...p,
        group: p.group || '',
        name: p.name || '',
        unit: p.unit || '',
        referenceRange: p.referenceRange || p.normalRange || (p.min !== undefined && p.max !== undefined ? `${p.min} - ${p.max}` : ''),
        gender: p.gender || 'Both',
        fieldType: p.fieldType || 'Text',
        valueOptions: Array.isArray(p.valueOptions) ? p.valueOptions : [],
        formula: p.formula || '',
        isCalculated: Boolean(p.isCalculated || p.formula)
      }));
    }
    const rawCustomSecs = Array.isArray(testObj.customSections)
      ? testObj.customSections.filter(s => String(s?.text || '').trim() !== '')
      : [];
    const legacyNotesText = String(testObj.notes || testObj.interpretation || '').trim();
    const loadedCustomSections = rawCustomSecs.length > 0
      ? rawCustomSecs.map((s, idx) => ({
          id: s._id || `fmt_sec_${Date.now()}_${idx}`,
          type: s.type || 'notes',
          heading: s.heading || 'NOTE:',
          text: s.text || ''
        }))
      : (legacyNotesText
          ? [{
              id: `fmt_sec_${Date.now()}_0`,
              type: testObj.notes ? 'notes' : 'interpretation',
              heading: testObj.notes ? 'NOTE:' : 'Interpretation',
              text: legacyNotesText
            }]
          : []);
    setFormatForm({
      _id: testObj._id,
      category: testObj.category || 'LAB',
      title: testObj.title || testObj.test || '',
      department: testObj.department || '',
      reportTitle: testObj.reportTitle || testObj.title || testObj.test || '',
      basePrice: testObj.basePrice || 0,
      taxPercentage: testObj.taxPercentage || 0,
      totalAmount: testObj.totalAmount || testObj.basePrice || 0,
      forGender: testObj.forGender || 'Both',
      interpretation: '',
      customSections: loadedCustomSections,
      parameters: mappedParams
    });
  };

  const handleMoveFormatParam = (index, direction) => {
    setFormatForm(prev => {
      const next = [...(prev.parameters || [])];
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= next.length) return prev;
      const temp = next[index];
      next[index] = next[targetIndex];
      next[targetIndex] = temp;
      return { ...prev, parameters: next };
    });
  };

  const handleSaveReportFormat = async (e) => {
    e.preventDefault();
    if (!formatForm._id) {
      showToast('Please select a lab test first.', 'error');
      return;
    }
    setSavingFormat(true);
    try {
      const cleanParams = (formatForm.parameters || [])
        .filter(p => String(p.name || '').trim() !== '')
        .map(p => ({
          ...p,
          group: String(p.group || '').trim(),
          name: String(p.name || '').trim(),
          displayName: String(p.name || '').trim(),
          unit: String(p.unit || '').trim(),
          referenceRange: String(p.referenceRange || '').trim(),
          gender: p.gender || 'Both',
          fieldType: p.fieldType || 'Text',
          valueOptions: (Array.isArray(p.valueOptions) ? p.valueOptions : [])
            .map(o => typeof o === 'string'
              ? { value: o.trim(), isAbnormal: false }
              : { value: String(o?.value || '').trim(), isAbnormal: Boolean(o?.isAbnormal) })
            .filter(o => o.value),
          formula: String(p.formula || '').trim(),
          isCalculated: Boolean(String(p.formula || '').trim())
        }));

      const cleanCustomSections = (formatForm.customSections || [])
        .filter(s => String(s.text || '').trim() !== '')
        .map(s => ({
          type: s.type || 'notes',
          heading: String(s.heading || 'NOTE:').trim(),
          text: String(s.text || '').trim()
        }));
      const derivedNotes = cleanCustomSections.filter(s => s.type === 'notes').map(s => s.text).join('\n');
      const derivedInterp = cleanCustomSections.filter(s => s.type === 'interpretation').map(s => s.text).join('\n');

      const payload = {
        category: formatForm.category,
        title: formatForm.title,
        test: formatForm.title,
        department: String(formatForm.department || '').trim(),
        reportTitle: String(formatForm.reportTitle || '').trim(),
        basePrice: Number(formatForm.basePrice) || 0,
        taxPercentage: Number(formatForm.taxPercentage) || 0,
        totalAmount: Number(formatForm.totalAmount) || 0,
        forGender: formatForm.forGender || 'Both',
        interpretation: derivedInterp,
        notes: derivedNotes,
        customSections: cleanCustomSections,
        parameters: cleanParams
      };

      const res = await api.put(`/lab/tests/${formatForm._id}`, payload);
      const savedTest = res?.data || res;
      if (savedTest && savedTest._id) {
        setAvailableLabTests(prev => {
          const existsById = prev.some(t => t._id === savedTest._id || t._id === formatForm._id);
          if (existsById) {
            return prev.map(t => (t._id === formatForm._id || t._id === savedTest._id ? savedTest : t));
          }
          return [...prev, savedTest];
        });
        handleSelectTestForFormat(savedTest);
      }
      showToast('Lab report format saved for your hospital!', 'success');
    } catch (err) {
      console.error('Save report format error:', err);
      showToast(err?.data?.message || err?.message || 'Failed to save report format.', 'error');
    } finally {
      setSavingFormat(false);
    }
  };


  useEffect(() => {
    if (initialTest && initialTest._id) {
      handleSelectTestForFormat(initialTest);
    }
  }, [initialTest?._id]);

const formatCategories = ['ALL', ...Array.from(new Set(availableLabTests.map(t => String(t.category || 'LAB').toUpperCase())))];
const filteredFormatTests = availableLabTests.filter(t => {
  const catMatch = formatCategoryFilter === 'ALL' || String(t.category || '').toUpperCase() === formatCategoryFilter;
  const q = formatSearchQuery.trim().toLowerCase();
  const qMatch = !q || String(t.title || t.test || '').toLowerCase().includes(q) || String(t.category || '').toLowerCase().includes(q);
  return catMatch && qMatch;
});

return (
  <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 sm:p-6 space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
      <div>
        <h2 className="text-lg font-bold text-slate-800 tracking-tight flex items-center gap-2">
          <Edit3 className="w-5 h-5 text-orange-500" />
          <span>Edit Lab Report Format</span>
        </h2>
        <p className="text-xs text-slate-500 font-medium mt-0.5">
          Customize top heading, in-between section headings, parameters, units, reference ranges, and interpretation for your hospital only.
        </p>
      </div>
      <span className="px-3 py-1 rounded-lg bg-orange-50 border border-orange-200 text-orange-700 text-xs font-bold">
        Hospital: {hospitalSettings?.hospitalName || 'Current Hospital'}
      </span>
    </div>

    {/* Test Selector */}
    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 bg-slate-50/80 p-4 rounded-xl border border-slate-200/80">
      <div className="md:col-span-3">
        <label className="lab-label">Category</label>
        <select
          value={formatCategoryFilter}
          onChange={(e) => setFormatCategoryFilter(e.target.value)}
          className="lab-input cursor-pointer"
        >
          {formatCategories.map(cat => (
            <option key={cat} value={cat}>{cat}</option>
          ))}
        </select>
      </div>
      <div className="md:col-span-4">
        <label className="lab-label">Search Test</label>
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={formatSearchQuery}
            onChange={(e) => setFormatSearchQuery(e.target.value)}
            placeholder="Search CBC, LFT, KFT..."
            className="lab-input pl-9"
            style={{ paddingLeft: '2.25rem' }}
          />
        </div>
      </div>
      <div className="md:col-span-5">
        <label className="lab-label lab-label-required">Select Lab Test to Edit Format</label>
        <select
          value={selectedFormatTestId}
          onChange={(e) => {
            const found = availableLabTests.find(t => t._id === e.target.value);
            if (found) handleSelectTestForFormat(found);
          }}
          className="lab-input cursor-pointer"
        >
          <option value="">-- Choose a test ({filteredFormatTests.length} available) --</option>
          {filteredFormatTests.map(t => (
            <option key={t._id} value={t._id}>
              {t.title || t.test} ({t.category}) {t.hospitalId ? '★ Custom' : ''}
            </option>
          ))}
        </select>
      </div>
    </div>

    {!formatForm._id ? (
      <div className="py-12 text-center border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
        <FileText className="w-10 h-10 text-slate-300 mx-auto mb-2" />
        <p className="text-sm font-bold text-slate-600">Select a lab test above to customize its print format</p>
        <p className="text-xs text-slate-400 mt-1">Changes saved here apply only to your hospital and will not affect other hospitals.</p>
      </div>
    ) : (
      <form onSubmit={handleSaveReportFormat} className="space-y-5">
        {/* Top Headings */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-xl border border-slate-200 bg-white">
          <div>
            <label className="lab-label">Top Heading (Department)</label>
            <input
              type="text"
              value={formatForm.department}
              onChange={(e) => setFormatForm(prev => ({ ...prev, department: e.target.value }))}
              placeholder={`e.g. DEPARTMENT OF PATHOLOGY (default: ${formatForm.category})`}
              className="lab-input"
            />
            <p className="text-[11px] text-slate-400 mt-1">Printed as the main bold heading at the top of the report.</p>
          </div>
          <div>
            <label className="lab-label">Report Test Heading</label>
            <input
              type="text"
              value={formatForm.reportTitle}
              onChange={(e) => setFormatForm(prev => ({ ...prev, reportTitle: e.target.value }))}
              placeholder={formatForm.title}
              className="lab-input"
            />
            <p className="text-[11px] text-slate-400 mt-1">Printed right below the top heading (defaults to {formatForm.title}).</p>
          </div>
        </div>

        {/* Parameters & In-Between Headings */}
        {String(formatForm.title || '').toLowerCase().includes('widal') ? (() => {
          const widalRows = (formatForm.parameters || []).length > 0
            ? formatForm.parameters
            : DEFAULT_WIDAL_ANTIGENS.map((ant) => ({
                group: DEFAULT_WIDAL_DILUTIONS.join(','),
                name: ant,
                unit: '',
                referenceRange: JSON.stringify({ '1:20': '+', '1:40': '+', '1:80': '-', '1:160': '-', '1:320': '-' }),
                gender: 'Both',
                fieldType: 'WidalRow',
                valueOptions: [],
                formula: '',
                isCalculated: false
              }));
          const rawDilutionsStr = widalRows[0]?.group || DEFAULT_WIDAL_DILUTIONS.join(',');
          const widalDilutions = rawDilutionsStr.split(',').map(s => s.trim()).filter(Boolean);
          const parseRowVals = (refStr) => {
            try {
              const obj = JSON.parse(refStr || '{}');
              return obj && typeof obj === 'object' ? obj : {};
            } catch {
              return {};
            }
          };
          const updateDilutionHeader = (dIdx, newVal) => {
            const nextDils = [...widalDilutions];
            const oldKey = nextDils[dIdx];
            nextDils[dIdx] = newVal;
            const nextGroup = nextDils.join(',');
            setFormatForm(prev => ({
              ...prev,
              parameters: (prev.parameters || []).map((row) => {
                const vals = parseRowVals(row.referenceRange);
                if (oldKey && newVal && oldKey !== newVal && vals[oldKey] !== undefined) {
                  vals[newVal] = vals[oldKey];
                  delete vals[oldKey];
                }
                return { ...row, group: nextGroup, fieldType: 'WidalRow', referenceRange: JSON.stringify(vals) };
              })
            }));
          };
          return (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-800">Widal Matrix Format (Antigens &times; Dilutions)</h3>
                  <p className="text-[11px] text-slate-500">
                    Click <b>+</b> or <b>-</b> to set the default pattern for each ratio. Only applies to Widal tests.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const nextDils = [...widalDilutions, `1:${(widalDilutions.length + 1) * 80}`];
                      const nextGroup = nextDils.join(',');
                      setFormatForm(prev => ({
                        ...prev,
                        parameters: widalRows.map(r => ({ ...r, group: nextGroup, fieldType: 'WidalRow' }))
                      }));
                    }}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Ratio</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const defRow = {};
                      widalDilutions.forEach(d => { defRow[d] = '-'; });
                      setFormatForm(prev => ({
                        ...prev,
                        parameters: [
                          ...widalRows,
                          {
                            group: widalDilutions.join(','),
                            name: 'SALMONELLA',
                            unit: '',
                            referenceRange: JSON.stringify(defRow),
                            gender: 'Both',
                            fieldType: 'WidalRow',
                            valueOptions: [],
                            formula: '',
                            isCalculated: false
                          }
                        ]
                      }));
                    }}
                    className="px-3 py-1.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-600 border border-orange-200 text-xs font-bold cursor-pointer flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Antigen</span>
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-300 rounded-xl">
                <table className="w-full text-center border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-300 text-slate-800 font-black">
                      <th className="py-2.5 px-3 text-left min-w-[220px] border-r border-slate-200">Antigen</th>
                      {widalDilutions.map((dil, dIdx) => (
                        <th key={dIdx} className="py-2 px-2 border-r border-slate-200 min-w-[85px]">
                          <input
                            type="text"
                            value={dil}
                            onChange={(e) => updateDilutionHeader(dIdx, e.target.value)}
                            className="w-20 h-7 px-1.5 text-center border border-slate-200 bg-white rounded text-xs font-black text-slate-900 outline-none focus:border-orange-500"
                          />
                        </th>
                      ))}
                      <th className="py-2.5 px-2 w-12">Del</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {widalRows.map((row, rIdx) => {
                      const rowVals = parseRowVals(row.referenceRange);
                      return (
                        <tr key={rIdx} className="hover:bg-orange-50/20">
                          <td className="py-2 px-3 text-left border-r border-slate-200">
                            <input
                              type="text"
                              required
                              value={row.name || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setFormatForm(prev => ({
                                  ...prev,
                                  parameters: widalRows.map((item, i) => i === rIdx ? { ...item, name: val, fieldType: 'WidalRow', group: widalDilutions.join(',') } : item)
                                }));
                              }}
                              className="lab-input h-8 text-xs font-bold text-slate-900"
                            />
                          </td>
                          {widalDilutions.map((dil, dIdx) => {
                            const cellVal = rowVals[dil] || '-';
                            const isPos = cellVal.includes('+');
                            return (
                              <td key={dIdx} className="py-2 px-2 border-r border-slate-200">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextVals = { ...rowVals, [dil]: isPos ? '-' : '+' };
                                    setFormatForm(prev => ({
                                      ...prev,
                                      parameters: widalRows.map((item, i) => i === rIdx ? { ...item, fieldType: 'WidalRow', group: widalDilutions.join(','), referenceRange: JSON.stringify(nextVals) } : item)
                                    }));
                                  }}
                                  className={`w-10 h-8 rounded-lg font-black text-sm border cursor-pointer transition-colors ${
                                    isPos
                                      ? 'bg-orange-50 text-orange-700 border-orange-300 hover:bg-orange-100'
                                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                                  }`}
                                >
                                  {isPos ? '+' : '-'}
                                </button>
                              </td>
                            );
                          })}
                          <td className="py-2 px-2">
                            <button
                              type="button"
                              onClick={() => setFormatForm(prev => ({
                                ...prev,
                                parameters: widalRows.filter((_, i) => i !== rIdx)
                              }))}
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                              title="Remove antigen"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })() : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-800">Parameters &amp; In-Between Headings</h3>
              <p className="text-[11px] text-slate-500">
                Enter an <b>In-Between Heading</b> (e.g. RED CELL INDICES) on a parameter to print a section heading above it. Consecutive rows with the same heading are grouped together.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFormatForm(prev => ({
                  ...prev,
                  parameters: [
                    ...(prev.parameters || []),
                    { group: 'NEW SECTION HEADING', name: '', unit: '', referenceRange: '', gender: 'Both', fieldType: 'Number' }
                  ]
                }))}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer flex items-center gap-1"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>+ Add Heading + Parameter</span>
              </button>
              <button
                type="button"
                onClick={() => setFormatForm(prev => ({
                  ...prev,
                  parameters: [
                    ...(prev.parameters || []),
                    { group: '', name: '', unit: '', referenceRange: '', gender: 'Both', fieldType: 'Number' }
                  ]
                }))}
                className="px-3 py-1.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-600 border border-orange-200 text-xs font-bold cursor-pointer flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Add Parameter</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px]">
                  <th className="py-2.5 px-3 w-14">Order</th>
                  <th className="py-2.5 px-3 min-w-[160px]">In-Between Heading</th>
                  <th className="py-2.5 px-3 min-w-[180px]">Parameter Name *</th>
                  <th className="py-2.5 px-3 min-w-[100px]">Unit</th>
                  <th className="py-2.5 px-3 min-w-[160px]">Reference Range</th>
                  <th className="py-2.5 px-3 min-w-[180px]">Range / Input Type</th>
                  <th className="py-2.5 px-3 w-28">Gender</th>
                  <th className="py-2.5 px-3 w-24 text-center">Formula</th>
                  <th className="py-2.5 px-3 w-14 text-center">Del</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(formatForm.parameters || []).length === 0 ? (
                  <tr>
                    <td colSpan="9" className="py-6 text-center text-slate-400">
                      No parameters yet. Click &ldquo;+ Add Parameter&rdquo; above to add one.
                    </td>
                  </tr>
                ) : (
                  (formatForm.parameters || []).map((param, idx) => (
                    <React.Fragment key={idx}>
                    <tr className="hover:bg-orange-50/30">
                      <td className="py-2 px-2">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveFormatParam(idx, -1)}
                            className="p-1 rounded hover:bg-slate-200 disabled:opacity-30 cursor-pointer"
                            title="Move Up"
                          >
                            <ArrowUp className="w-3.5 h-3.5 text-slate-600" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === formatForm.parameters.length - 1}
                            onClick={() => handleMoveFormatParam(idx, 1)}
                            className="p-1 rounded hover:bg-slate-200 disabled:opacity-30 cursor-pointer"
                            title="Move Down"
                          >
                            <ArrowDown className="w-3.5 h-3.5 text-slate-600" />
                          </button>
                        </div>
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="text"
                          value={param.group || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setFormatForm(prev => ({
                              ...prev,
                              parameters: prev.parameters.map((item, i) => i === idx ? { ...item, group: val } : item)
                            }));
                          }}
                          placeholder="Optional heading..."
                          className="lab-input h-8 text-xs"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="text"
                          required
                          value={param.name || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setFormatForm(prev => ({
                              ...prev,
                              parameters: prev.parameters.map((item, i) => i === idx ? { ...item, name: val } : item)
                            }));
                          }}
                          placeholder="Parameter name"
                          className="lab-input h-8 text-xs font-semibold"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="text"
                          value={param.unit || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setFormatForm(prev => ({
                              ...prev,
                              parameters: prev.parameters.map((item, i) => i === idx ? { ...item, unit: val } : item)
                            }));
                          }}
                          placeholder="e.g. g/dL"
                          className="lab-input h-8 text-xs"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="text"
                          value={param.referenceRange || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setFormatForm(prev => ({
                              ...prev,
                              parameters: prev.parameters.map((item, i) => i === idx ? { ...item, referenceRange: val } : item)
                            }));
                          }}
                          placeholder="e.g. 13.0 - 17.0"
                          className="lab-input h-8 text-xs"
                        />
                      </td>
                      <td className="py-2 px-2">
                        {(() => {
                          const curType = param.fieldType || 'Text';
                          const curOpts = Array.isArray(param.valueOptions) ? param.valueOptions : [];
                          const optsJoined = curOpts.map(o => typeof o === 'string' ? o : (o?.value || '')).filter(Boolean).join(', ');
                          const selectMode = curType === 'Radio' && optsJoined === 'Negative, Positive'
                            ? 'NegPos'
                            : (curType === 'Radio' && optsJoined === 'Non-Reactive, Reactive'
                              ? 'Reactive'
                              : (curType === 'Number' ? 'Text' : curType));
                          return (
                            <div className="space-y-1">
                              <select
                                value={selectMode}
                                onChange={(e) => {
                                  const mode = e.target.value;
                                  setFormatForm(prev => ({
                                    ...prev,
                                    parameters: prev.parameters.map((item, i) => {
                                      if (i !== idx) return item;
                                      if (mode === 'NegPos') {
                                        return {
                                          ...item,
                                          fieldType: 'Radio',
                                          valueOptions: [{ value: 'Negative', isAbnormal: false }, { value: 'Positive', isAbnormal: true }]
                                        };
                                      }
                                      if (mode === 'Reactive') {
                                        return {
                                          ...item,
                                          fieldType: 'Radio',
                                          valueOptions: [{ value: 'Non-Reactive', isAbnormal: false }, { value: 'Reactive', isAbnormal: true }]
                                        };
                                      }
                                      if (mode === 'Radio') {
                                        return {
                                          ...item,
                                          fieldType: 'Radio',
                                          valueOptions: curOpts.length > 0 ? curOpts : [{ value: 'Normal', isAbnormal: false }, { value: 'Abnormal', isAbnormal: true }]
                                        };
                                      }
                                      if (mode === 'Dropdown') {
                                        return { ...item, fieldType: 'Dropdown' };
                                      }
                                      return { ...item, fieldType: mode, valueOptions: [] };
                                    })
                                  }));
                                }}
                                className="lab-input h-8 text-xs font-semibold cursor-pointer"
                              >
                                <option value="Text">Text / Number</option>
                                <option value="NegPos">Radio: Negative / Positive</option>
                                <option value="Reactive">Radio: Non-Reactive / Reactive</option>
                                <option value="Radio">Radio Button (Custom)</option>
                                <option value="Dropdown">Dropdown Choices</option>
                                <option value="Multiline">Multiline / Notes</option>
                              </select>
                              {(selectMode === 'Radio' || selectMode === 'Dropdown') && (
                                <input
                                  type="text"
                                  value={optsJoined}
                                  onChange={(e) => {
                                    const arr = e.target.value.split(',').map(x => x.trim()).filter(Boolean).map(v => ({ value: v, isAbnormal: false }));
                                    setFormatForm(prev => ({
                                      ...prev,
                                      parameters: prev.parameters.map((item, i) => i === idx ? { ...item, valueOptions: arr } : item)
                                    }));
                                  }}
                                  placeholder="Options (comma separated)..."
                                  className="lab-input h-7 text-[11px]"
                                />
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="py-2 px-2">
                        <select
                          value={param.gender || 'Both'}
                          onChange={(e) => {
                            const val = e.target.value;
                            setFormatForm(prev => ({
                              ...prev,
                              parameters: prev.parameters.map((item, i) => i === idx ? { ...item, gender: val } : item)
                            }));
                          }}
                          className="lab-input h-8 text-xs cursor-pointer"
                        >
                          <option value="Both">Both</option>
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                        </select>
                      </td>
                      <td className="py-2 px-2 text-center">
                        <button
                          type="button"
                          onClick={() => setActiveFormatFormulaIdx(prev => (prev === idx ? null : idx))}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer transition-colors ${
                            String(param.formula || '').trim()
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-300 hover:bg-indigo-100'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200'
                          }`}
                          title={param.formula ? `Formula: ${param.formula}` : 'Add auto-calculation formula'}
                        >
                          {String(param.formula || '').trim() ? 'fx ✓' : '+ fx'}
                        </button>
                      </td>
                      <td className="py-2 px-2 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            if (activeFormatFormulaIdx === idx) setActiveFormatFormulaIdx(null);
                            setFormatForm(prev => ({
                              ...prev,
                              parameters: prev.parameters.filter((_, i) => i !== idx)
                            }));
                          }}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                          title="Remove parameter"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                    {activeFormatFormulaIdx === idx && (
                      <tr className="bg-indigo-50/70">
                        <td colSpan="9" className="py-2.5 px-4">
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-end gap-2.5">
                              <div className="flex-1 min-w-[260px]">
                                <label className="block text-[10px] font-bold text-indigo-800 uppercase mb-0.5">
                                  Formula for &ldquo;{param.name || 'Parameter'}&rdquo; (Auto-Calculates in Enter Result)
                                </label>
                                <input
                                  type="text"
                                  value={param.formula || ''}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setFormatForm(prev => ({
                                      ...prev,
                                      parameters: prev.parameters.map((item, i) => i === idx ? { ...item, formula: val, isCalculated: Boolean(val.trim()) } : item)
                                    }));
                                  }}
                                  placeholder="e.g. ({SGOT (AST)} / {SGPT (ALT)})"
                                  className="w-full h-8 px-2.5 border border-indigo-300 bg-white rounded-lg text-xs font-mono font-bold text-indigo-950 outline-none focus:border-indigo-500"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => setFormatForm(prev => ({
                                  ...prev,
                                  parameters: prev.parameters.map((item, i) => i === idx ? { ...item, formula: '', isCalculated: false } : item)
                                }))}
                                className="h-8 px-2.5 bg-white hover:bg-red-50 text-red-600 border border-red-200 rounded-lg text-xs font-bold cursor-pointer"
                              >
                                Clear
                              </button>
                              <button
                                type="button"
                                onClick={() => setActiveFormatFormulaIdx(null)}
                                className="h-8 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold cursor-pointer"
                              >
                                Done
                              </button>
                            </div>
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="text-[9px] font-bold text-indigo-700 uppercase mr-1">Report Variables:</span>
                              {(formatForm.parameters || [])
                                .filter((op, oIdx) => oIdx !== idx && String(op.name || '').trim())
                                .map((op, oIdx) => (
                                  <button
                                    key={`${op.name}_${oIdx}`}
                                    type="button"
                                    onClick={() => setFormatForm(prev => ({
                                      ...prev,
                                      parameters: prev.parameters.map((item, i) => {
                                        if (i !== idx) return item;
                                        const cur = String(item.formula || '');
                                        const next = `${cur}${cur ? ' ' : ''}{${op.name}}`;
                                        return { ...item, formula: next, isCalculated: true };
                                      })
                                    }))}
                                    className="px-1.5 py-0.5 bg-white hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded text-[10px] font-bold cursor-pointer"
                                  >
                                    + {op.name}
                                  </button>
                                ))}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                    </React.Fragment>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
        )}

        {/* Custom Notes / Remarks / Comment / Interpretation Sections */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setFormatForm(prev => ({
                ...prev,
                customSections: [...(prev.customSections || []), { id: `fmt_sec_${Date.now()}_${Math.random()}`, type: 'notes', heading: 'NOTE:', text: '' }]
              }))}
              className="px-3 py-1.5 rounded-lg border transition-colors cursor-pointer flex items-center gap-1 bg-white hover:bg-orange-50 border-slate-200 hover:border-orange-200 text-slate-700 hover:text-orange-600"
            >
              <span>+ NOTE</span>
            </button>
            <button
              type="button"
              onClick={() => setFormatForm(prev => ({
                ...prev,
                customSections: [...(prev.customSections || []), { id: `fmt_sec_${Date.now()}_${Math.random()}`, type: 'remarks', heading: 'Remarks', text: '' }]
              }))}
              className="px-3 py-1.5 rounded-lg border transition-colors cursor-pointer flex items-center gap-1 bg-white hover:bg-orange-50 border-slate-200 hover:border-orange-200 text-slate-700 hover:text-orange-600"
            >
              <span>+ Remarks</span>
            </button>
            <button
              type="button"
              onClick={() => setFormatForm(prev => ({
                ...prev,
                customSections: [...(prev.customSections || []), { id: `fmt_sec_${Date.now()}_${Math.random()}`, type: 'advice', heading: 'Comment', text: '' }]
              }))}
              className="px-3 py-1.5 rounded-lg border transition-colors cursor-pointer flex items-center gap-1 bg-white hover:bg-orange-50 border-slate-200 hover:border-orange-200 text-slate-700 hover:text-orange-600"
            >
              <span>+ Comment</span>
            </button>
            <button
              type="button"
              onClick={() => setFormatForm(prev => ({
                ...prev,
                customSections: [...(prev.customSections || []), { id: `fmt_sec_${Date.now()}_${Math.random()}`, type: 'interpretation', heading: 'Interpretation', text: '' }]
              }))}
              className="px-3 py-1.5 rounded-lg border transition-colors cursor-pointer flex items-center gap-1 bg-white hover:bg-orange-50 border-slate-200 hover:border-orange-200 text-slate-700 hover:text-orange-600"
            >
              <span>+ Interpretation</span>
            </button>
          </div>

          {(formatForm.customSections || []).length > 0 && (
            <div className="space-y-3">
              {(formatForm.customSections || []).map((sec) => (
                <div key={sec.id} className="space-y-1.5 p-3 border border-slate-200 rounded-xl bg-slate-50/40">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold text-slate-400 uppercase">HEADING:</span>
                      <input
                        type="text"
                        value={sec.heading}
                        onChange={(e) => {
                          const val = e.target.value;
                          setFormatForm(prev => ({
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
                      onClick={() => setFormatForm(prev => ({
                        ...prev,
                        customSections: (prev.customSections || []).filter(item => item.id !== sec.id)
                      }))}
                      className="px-2 py-0.5 text-[11px] font-bold text-rose-600 hover:bg-rose-50 rounded border border-rose-200 cursor-pointer"
                      title="Remove this section"
                    >
                      ✕ Remove
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={sec.text}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormatForm(prev => ({
                        ...prev,
                        customSections: (prev.customSections || []).map(item => item.id === sec.id ? { ...item, text: val } : item)
                      }));
                    }}
                    placeholder={`Enter ${sec.heading || 'details'}...`}
                    className="w-full p-3 border border-slate-200 bg-white rounded-lg text-xs font-bold text-slate-800 outline-none focus:border-orange-500 min-h-[60px]"
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setShowFormatPreview(true)}
            className="px-4 py-2.5 bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 rounded-xl text-xs font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
          >
            <span>👁️</span>
            <span>Preview Report</span>
          </button>
          <button
            type="submit"
            disabled={savingFormat}
            className="px-5 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-60 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
          >
            {savingFormat ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>Save Format (This Hospital)</span>
          </button>
        </div>
      </form>
    )}

    {showFormatPreview && formatForm._id && (
      <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setShowFormatPreview(false)}>
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
          <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h4 className="text-sm font-black text-slate-900">Report Format Preview</h4>
              <p className="text-[11px] text-slate-500">Live preview of headings, parameters, units &amp; reference ranges</p>
            </div>
            <button
              type="button"
              onClick={() => setShowFormatPreview(false)}
              className="px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="p-6 overflow-y-auto bg-white text-slate-900">
            <div className="border border-slate-300 rounded-lg p-5">
              <div className="text-center border-b-2 border-slate-800 pb-2 mb-3">
                <div className="text-sm font-black uppercase tracking-wider text-slate-900">
                  {(() => {
                    const d = String(formatForm.department || '').trim();
                    if (d && !/^(biochemistry|lab)$/i.test(d)) return d.toUpperCase();
                    const c = String(formatForm.category || '').trim();
                    return (!c || /^(biochemistry|lab)$/i.test(c)) ? 'DEPARTMENT OF PATHOLOGY' : c.toUpperCase();
                  })()}
                </div>
                <div className="text-xs font-extrabold uppercase tracking-wide text-slate-700 mt-1">
                  {formatForm.reportTitle || formatForm.title}
                </div>
              </div>
              {String(formatForm.title || '').toLowerCase().includes('widal') ? (() => {
                const wRows = formatForm.parameters || [];
                const wDils = (wRows[0]?.group || DEFAULT_WIDAL_DILUTIONS.join(',')).split(',').map(s => s.trim()).filter(Boolean);
                return (
                  <table className="w-full text-center border-collapse text-xs border border-slate-700">
                    <thead>
                      <tr className="border-b border-slate-700 bg-slate-50 font-black text-slate-900">
                        <th className="py-2 px-3 text-left border-r border-slate-700"></th>
                        {wDils.map((d, i) => (
                          <th key={i} className="py-2 px-3 border-r border-slate-700 last:border-r-0">{d}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {wRows.map((r, rIdx) => {
                        let vals = {};
                        try { vals = JSON.parse(r.referenceRange || '{}'); } catch { vals = {}; }
                        return (
                          <tr key={rIdx} className="border-b border-slate-700 last:border-b-0">
                            <td className="py-2 px-3 text-left font-bold text-slate-900 border-r border-slate-700">{r.name}</td>
                            {wDils.map((d, dIdx) => (
                              <td key={dIdx} className="py-2 px-3 font-bold text-slate-900 border-r border-slate-700 last:border-r-0">
                                {vals[d] || '-'}
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                );
              })() : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-400 text-[11px] font-black uppercase text-slate-700">
                    <th className="py-2 pr-3">Investigation / Parameter</th>
                    <th className="py-2 px-3 text-center">Result</th>
                    <th className="py-2 px-3">Unit</th>
                    <th className="py-2 pl-3">Reference Range</th>
                  </tr>
                </thead>
                <tbody>
                  {(formatForm.parameters || []).length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-slate-400 italic">No parameters configured.</td>
                    </tr>
                  ) : (() => {
                    const rows = [];
                    let lastGroup = '';
                    (formatForm.parameters || []).forEach((p, idx) => {
                      const grp = String(p.group || '').trim();
                      if (grp && grp !== lastGroup) {
                        lastGroup = grp;
                        rows.push(
                          <tr key={`grp_${idx}`} className="bg-slate-50">
                            <td colSpan={4} className="py-1.5 px-2 font-black text-[11px] uppercase tracking-wide text-slate-800 border-b border-slate-200">
                              {grp}
                            </td>
                          </tr>
                        );
                      } else if (!grp) {
                        lastGroup = '';
                      }
                      rows.push(
                        <tr key={`param_${idx}`} className="border-b border-slate-100">
                          <td className="py-2 pr-3 font-semibold text-slate-900">{p.name || '-'}</td>
                          <td className="py-2 px-3 text-center text-slate-400 font-mono">—</td>
                          <td className="py-2 px-3 text-slate-700">{p.unit || '-'}</td>
                          <td className="py-2 pl-3 text-slate-700 whitespace-pre-line">{p.referenceRange || '-'}</td>
                        </tr>
                      );
                    });
                    return rows;
                  })()}
                </tbody>
              </table>
              )}
              {(formatForm.customSections || []).filter(s => String(s.text || '').trim() !== '').length > 0 && (
                <div className="mt-4 pt-3 border-t border-slate-300 space-y-2 text-xs">
                  {(formatForm.customSections || [])
                    .filter(s => String(s.text || '').trim() !== '')
                    .map((sec, sIdx) => (
                      <div key={sec.id || sIdx}>
                        <div className="font-black text-slate-900 uppercase">{sec.heading || 'NOTE:'}</div>
                        <div className="text-slate-700 whitespace-pre-line mt-0.5">{sec.text}</div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    )}
  </div>
);
}
