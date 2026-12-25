import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, PackagePlus, Pencil, Pill, Plus, Save, Search, Trash2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import client from '../../api/client';

const emptyMedicine = () => ({ medicine: '', dosageForm: 'Tablet', strength: '', dose: '1', morning: true, afternoon: false, night: true, duration: '5', qty: 0, remarks: 'After food' });
const forms = ['Tablet', 'Syrup', 'Injection', 'Capsule', 'Ointment', 'Eye Drops', 'Drop', 'Cream', 'Gel', 'Powder', 'Lotion', 'Spray'];

export default function MedicinePacks() {
  const [inventory, setInventory] = useState([]);
  const [packs, setPacks] = useState([]);
  const [name, setName] = useState('');
  const [medicines, setMedicines] = useState([emptyMedicine()]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [medicineQueries, setMedicineQueries] = useState({});
  const [activeMedicineIndex, setActiveMedicineIndex] = useState(null);
  const [editingPackId, setEditingPackId] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  const load = async () => {
    try {
      const [{ data: packData }, { data: inventoryData }] = await Promise.all([
        client.get('/prescription/packs'), client.get('/pharmacy/inventory?limit=5000')
      ]);
      setPacks(packData || []);
      const stockMap = new Map();
      (inventoryData.items || []).forEach(item => {
        if (item.itemName && Number(item.quantity) > 0) stockMap.set(item.itemName, (stockMap.get(item.itemName) || 0) + Number(item.quantity));
      });
      setInventory([...stockMap].map(([name, stock]) => ({ name, stock })).sort((a, b) => a.name.localeCompare(b.name)));
    } catch (error) { toast.error(error.response?.data?.message || 'Unable to load packs and pharmacy medicines'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const filteredPacks = useMemo(() => packs.filter(pack => `${pack.name} ${pack.medicines.map(m => m.medicine).join(' ')}`.toLowerCase().includes(search.toLowerCase())), [packs, search]);
  const update = (index, field, value) => setMedicines(rows => rows.map((row, i) => i === index ? { ...row, [field]: value } : row));
  const getQty = med => String(med.dosageForm).toLowerCase() === 'tablet'
    ? Math.ceil((parseFloat(med.dose) || 1) * ([med.morning, med.afternoon, med.night].filter(Boolean).length || 1) * (parseInt(med.duration, 10) || 1))
    : Number(med.qty) || 1;

  const startEdit = pack => {
    setEditingPackId(pack._id);
    setName(pack.name);
    setMedicines(pack.medicines.map(m => ({ ...m, dose: String(m.dose ?? '1'), duration: String(m.duration ?? ''), qty: Number(m.qty) || 0 })));
    setMedicineQueries({});
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelEdit = () => { setEditingPackId(null); setName(''); setMedicines([emptyMedicine()]); setMedicineQueries({}); };

  const removePack = async pack => {
    if (!window.confirm(`Delete the medicine pack “${pack.name}”?`)) return;
    try {
      await client.delete(`/prescription/packs/${pack._id}`);
      if (editingPackId === pack._id) cancelEdit();
      await load();
      toast.success('Medicine pack deleted');
    } catch (error) { toast.error(error.response?.data?.message || 'Unable to delete medicine pack'); }
  };

  const save = async event => {
    event.preventDefault();
    const clean = medicines.filter(m => m.medicine).map(m => ({ ...m, qty: getQty(m) }));
    if (!name.trim() || !clean.length) return toast.error('Pack name and at least one pharmacy medicine are required');
    setSaving(true);
    try {
      if (editingPackId) await client.put(`/prescription/packs/${editingPackId}`, { name, medicines: clean });
      else await client.post('/prescription/packs', { name, medicines: clean });
      cancelEdit(); await load(); toast.success(editingPackId ? 'Medicine pack updated' : 'Medicine pack saved');
    } catch (error) { toast.error(error.response?.data?.message || 'Unable to save medicine pack'); }
    finally { setSaving(false); }
  };

  return <div className="max-w-6xl mx-auto space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><Link to="/doctor" className="inline-flex items-center gap-1 text-xs font-bold text-orange-700 hover:text-orange-900"><ArrowLeft size={14}/> Doctor dashboard</Link><h1 className="mt-2 text-2xl font-black text-gray-900 flex items-center gap-2"><Pill className="text-orange-600"/> Medicine Packs</h1><p className="text-sm text-gray-500 mt-1">Create reusable prescriptions from medicines currently stocked in pharmacy.</p></div>
      <span className="rounded-xl bg-orange-50 text-orange-800 px-4 py-2 text-sm font-bold">{packs.length} saved pack{packs.length === 1 ? '' : 's'}</span>
    </div>
    <form onSubmit={save} className="card p-3 sm:p-5 bg-white border border-orange-100 space-y-4">
      <h2 className="font-extrabold text-gray-900 flex items-center gap-2"><PackagePlus size={18} className="text-orange-600"/> {editingPackId ? 'Edit medicine pack' : 'Create a pack'}</h2>
      <input className="input w-full md:max-w-md" placeholder="Pack name (e.g. Fever – adult)" value={name} onChange={e => setName(e.target.value)} maxLength={80}/>
      {medicines.map((med, index) => <div key={index} className="rounded-xl border border-orange-100 bg-orange-50/30 p-4 space-y-3">
        <div className="flex justify-between items-center"><strong className="text-sm">Medicine {index + 1}</strong>{medicines.length > 1 && <button type="button" onClick={() => setMedicines(rows => rows.filter((_, i) => i !== index))} className="p-2 text-red-600"><Trash2 size={16}/></button>}</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative text-xs font-bold text-gray-600">Pharmacy medicine
            <div className="relative mt-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={15}/><input required className="input w-full pl-9" placeholder="Search pharmacy medicines…" value={medicineQueries[index] ?? med.medicine} onFocus={() => setActiveMedicineIndex(index)} onChange={e => { setMedicineQueries(queries => ({ ...queries, [index]: e.target.value })); update(index, 'medicine', ''); setActiveMedicineIndex(index); }}/>{med.medicine && <button type="button" onClick={() => { update(index, 'medicine', ''); setMedicineQueries(queries => ({ ...queries, [index]: '' })); }} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400"><X size={15}/></button>}</div>
            {activeMedicineIndex === index && medicineQueries[index] !== undefined && <div className="absolute z-30 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-orange-200 bg-white shadow-xl">{inventory.filter(item => item.name.toLowerCase().includes(medicineQueries[index].toLowerCase())).slice(0, 12).map(item => <button key={item.name} type="button" onMouseDown={e => e.preventDefault()} onClick={() => { update(index, 'medicine', item.name); setMedicineQueries(queries => { const next = { ...queries }; delete next[index]; return next; }); setActiveMedicineIndex(null); }} className="flex w-full items-center justify-between border-b border-gray-100 px-3 py-2 text-left text-sm font-semibold text-gray-800 hover:bg-orange-50"><span>{item.name}</span><span className="text-xs text-emerald-700">Stock {item.stock}</span></button>)}{!inventory.some(item => item.name.toLowerCase().includes(medicineQueries[index].toLowerCase())) && <p className="px-3 py-2 text-sm text-gray-500">No matching in-stock medicines</p>}</div>}
          </div>
          <label className="text-xs font-bold text-gray-600">Form<select className="input mt-1 w-full" value={med.dosageForm} onChange={e => update(index, 'dosageForm', e.target.value)}>{forms.map(form => <option key={form}>{form}</option>)}</select></label>
          <label className="text-xs font-bold text-gray-600">Strength<input className="input mt-1 w-full" placeholder="500 mg" value={med.strength} onChange={e => update(index, 'strength', e.target.value)}/></label>
          <label className="text-xs font-bold text-gray-600">Dose<input className="input mt-1 w-full" value={med.dose} onChange={e => update(index, 'dose', e.target.value)}/></label>
          <div className="text-xs font-bold text-gray-600 sm:col-span-2">Timing<div className="mt-1 flex flex-wrap gap-3">{[['morning','Morning'],['afternoon','Afternoon'],['night','Night']].map(([key,label]) => <label key={key} className="flex gap-1.5 items-center"><input type="checkbox" checked={med[key]} onChange={e => update(index,key,e.target.checked)}/>{label}</label>)}</div></div>
          <label className="text-xs font-bold text-gray-600">Days<input type="number" min="1" className="input mt-1 w-full" value={med.duration} onChange={e => update(index, 'duration', e.target.value)}/></label>
          <label className="text-xs font-bold text-gray-600">Qty <span className="text-gray-400">(tablet auto)</span><input type="number" min="1" disabled={med.dosageForm === 'Tablet'} className="input mt-1 w-full disabled:bg-gray-100" value={getQty(med)} onChange={e => update(index, 'qty', e.target.value)}/></label>
          <label className="text-xs font-bold text-gray-600 sm:col-span-2 lg:col-span-4">Special instructions / remarks<input className="input mt-1 w-full" placeholder="e.g. Take after food" value={med.remarks} onChange={e => update(index, 'remarks', e.target.value)}/></label>
        </div>
      </div>)}
      <div className="flex flex-wrap gap-2"><button type="button" onClick={() => setMedicines(rows => [...rows, emptyMedicine()])} className="btn-secondary flex items-center gap-2"><Plus size={16}/> Add medicine</button><button disabled={saving || !inventory.length} className="btn bg-orange-600 hover:bg-orange-700 text-white flex items-center gap-2 disabled:opacity-50"><Save size={16}/>{saving ? 'Saving…' : editingPackId ? 'Update pack' : 'Save pack'}</button>{editingPackId && <button type="button" onClick={cancelEdit} className="btn-secondary">Cancel edit</button>}</div>
      {!loading && !inventory.length && <p className="text-sm text-amber-700">No in-stock pharmacy medicines found.</p>}
    </form>
    <section className="card overflow-hidden bg-white border border-gray-200"><div className="flex flex-wrap items-center justify-between gap-3 p-5"><div><h2 className="font-extrabold text-gray-900">Saved packs</h2><p className="text-xs text-gray-500 mt-1">Search by pack name or medicine, then edit any pack.</p></div><div className="relative w-full sm:w-72"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16}/><input className="input w-full pl-9" placeholder="Search packs or medicines…" value={search} onChange={e => { setSearch(e.target.value); setCurrentPage(1); }}/></div></div>
      <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-orange-100/70 text-xs uppercase text-orange-900"><tr><th className="p-3">Pack name</th><th className="p-3">Medicines & directions</th><th className="p-3">Updated</th><th className="p-3">Action</th></tr></thead><tbody>
        {loading ? <tr><td colSpan="4" className="p-8 text-center text-gray-500">Loading packs…</td></tr> : filteredPacks.length === 0 ? <tr><td colSpan="4" className="p-8 text-center text-gray-500">No matching packs.</td></tr> : filteredPacks.slice((currentPage - 1) * pageSize, currentPage * pageSize).map(pack => <tr key={pack._id} className="border-t border-gray-100 align-top hover:bg-orange-50/30"><td className="p-3 font-extrabold text-gray-900">{pack.name}</td><td className="p-3 min-w-[360px]"><div className="space-y-2">{pack.medicines.map((m,i) => <div key={i}><strong>{m.medicine}</strong><span className="text-gray-600"> · {m.dosageForm} {m.strength} · dose {m.dose} · {[m.morning && 'M',m.afternoon && 'A',m.night && 'N'].filter(Boolean).join('-') || '—'} · {m.duration} days · Qty {m.qty}</span><p className="text-xs text-gray-500">{m.remarks || '—'}</p></div>)}</div></td><td className="p-3 whitespace-nowrap text-gray-600">{new Date(pack.updatedAt || pack.createdAt).toLocaleDateString()}</td><td className="p-3"><div className="flex gap-2"><button type="button" onClick={() => startEdit(pack)} className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 px-3 py-2 text-xs font-bold text-orange-800 hover:bg-orange-50"><Pencil size={14}/> Edit</button><button type="button" onClick={() => removePack(pack)} className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-50"><Trash2 size={14}/> Delete</button></div></td></tr>)}</tbody></table></div>
      {!loading && filteredPacks.length > 0 && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 p-4 text-xs text-gray-600"><span>Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filteredPacks.length)} of {filteredPacks.length}</span><div className="flex gap-2"><button type="button" disabled={currentPage === 1} onClick={() => setCurrentPage(page => page - 1)} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Previous</button><span className="px-2 py-1.5">Page {currentPage} of {Math.max(1, Math.ceil(filteredPacks.length / pageSize))}</span><button type="button" disabled={currentPage >= Math.ceil(filteredPacks.length / pageSize)} onClick={() => setCurrentPage(page => page + 1)} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Next</button></div></div>}
    </section>
  </div>;
}
