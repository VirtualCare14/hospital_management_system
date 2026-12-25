const MedicinePack = require('../models/MedicinePack');
const PharmacyInventory = require('../models/PharmacyInventory');

const tenantQuery = (req, extra = {}) => req.user.hospitalId
  ? { ...extra, hospitalId: req.user.hospitalId }
  : extra;

const listMedicinePacks = async (req, res) => {
  try {
    const packs = await MedicinePack.find(tenantQuery(req, { doctorId: req.user._id })).sort({ name: 1 });
    res.json(packs);
  } catch (error) {
    console.error('List Medicine Packs Error:', error);
    res.status(500).json({ message: 'Unable to load medicine packs' });
  }
};

const saveMedicinePack = async (req, res) => {
  try {
    const { name, medicines } = req.body;
    if (!name?.trim() || !Array.isArray(medicines) || !medicines.length) {
      return res.status(400).json({ message: 'Pack name and at least one medicine are required' });
    }

    const available = await PharmacyInventory.distinct('itemName', tenantQuery(req, {
      quantity: { $gt: 0 }
    }));
    const availableNames = new Set(available.map(value => String(value).trim().toLowerCase()));
    const cleanMedicines = medicines.map(medicine => ({
      medicine: String(medicine.medicine || '').trim(),
      dosageForm: medicine.dosageForm || 'Tablet',
      strength: medicine.strength || '',
      dose: String(medicine.dose ?? '1'),
      morning: Boolean(medicine.morning),
      afternoon: Boolean(medicine.afternoon),
      night: Boolean(medicine.night),
      duration: String(medicine.duration ?? ''),
      qty: Number(medicine.qty) || 0,
      remarks: medicine.remarks || ''
    }));
    if (cleanMedicines.some(medicine => !medicine.medicine || !availableNames.has(medicine.medicine.toLowerCase()))) {
      return res.status(400).json({ message: 'Every pack medicine must be available in pharmacy inventory' });
    }

    const packId = req.params.id;
    if (packId) {
      const pack = await MedicinePack.findOneAndUpdate(
        tenantQuery(req, { _id: packId, doctorId: req.user._id }),
        { name: name.trim(), medicines: cleanMedicines },
        { new: true, runValidators: true }
      );
      if (!pack) return res.status(404).json({ message: 'Medicine pack not found' });
      return res.json(pack);
    }
    const pack = await MedicinePack.create({ hospitalId: req.user.hospitalId, doctorId: req.user._id, name: name.trim(), medicines: cleanMedicines });
    return res.status(201).json(pack);
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'A pack with this name already exists' });
    console.error('Create Medicine Pack Error:', error);
    res.status(500).json({ message: 'Unable to create medicine pack' });
  }
};

const deleteMedicinePack = async (req, res) => {
  try {
    const pack = await MedicinePack.findOneAndDelete(
      tenantQuery(req, { _id: req.params.id, doctorId: req.user._id })
    );
    if (!pack) return res.status(404).json({ message: 'Medicine pack not found' });
    return res.json({ message: 'Medicine pack deleted successfully' });
  } catch (error) {
    console.error('Delete Medicine Pack Error:', error);
    return res.status(500).json({ message: 'Unable to delete medicine pack' });
  }
};

module.exports = { listMedicinePacks, saveMedicinePack, deleteMedicinePack };
