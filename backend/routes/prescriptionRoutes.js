const express = require('express');
const router = express.Router();
const {
  createPrescription,
  updatePrescription,
  getPrescriptionsByPatientId
} = require('../controllers/prescriptionController');
const authMiddleware = require('../middleware/authMiddleware');
const { listMedicinePacks, saveMedicinePack, deleteMedicinePack } = require('../controllers/medicinePackController');

router.get('/packs', authMiddleware, listMedicinePacks);
router.post('/packs', authMiddleware, saveMedicinePack);
router.put('/packs/:id', authMiddleware, saveMedicinePack);
router.delete('/packs/:id', authMiddleware, deleteMedicinePack);
router.post('/create', authMiddleware, createPrescription);
router.put('/:id', authMiddleware, updatePrescription);
router.get('/:patientId', authMiddleware, getPrescriptionsByPatientId);

module.exports = router;
