const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const {
  createMlcCase,
  getMlcCases,
  getMlcCaseById,
  updateMlcCase,
  updateMlcExamination,
  updateMlcInjuries,
  signMlcCase,
  amendMlcCase,
  recordPoliceIntimation,
  uploadMlcDocument,
  getMlcDocuments,
  previewMlcDocument,
  addMlcCustodyEvent,
  closeMlcCase,
  getMlcCaseAudit
} = require('../controllers/mlcController');

// Explicit MLC Role Guards (deny pharmacy, lab, billing, clinic, etc. by default)
const requireMlcRoles = (allowedRoles, actionLabel = 'access MLC records') => (req, res, next) => {
  const role = req.user?.role?.toLowerCase?.().trim?.() || '';
  if (allowedRoles.includes(role)) {
    return next();
  }
  return res.status(403).json({
    message: `Access denied: Role "${role || 'unknown'}" is not authorized to ${actionLabel}.`
  });
};

const canRegisterMlc = requireMlcRoles(['admin', 'ipd', 'doctor'], 'register MLC cases');
const canViewMlc = requireMlcRoles(['admin', 'doctor', 'ipd', 'nursing'], 'view MLC records');
const canUpdateMlc = requireMlcRoles(['admin', 'ipd', 'doctor'], 'update MLC cases');
const canClinicalMlc = requireMlcRoles(['doctor'], 'perform clinical MLC examination, injury documentation, sign-off, or addendum');
const canPoliceOrEvidence = requireMlcRoles(['admin', 'doctor', 'ipd'], 'manage MLC police intimation or evidence custody');
const canCloseMlc = requireMlcRoles(['admin', 'doctor'], 'close MLC cases');
const canViewMlcAudit = requireMlcRoles(['admin', 'doctor', 'ipd'], 'view MLC audit history');

// ====================================================================
//                    MEDICO-LEGAL CASE (MLC) ROUTES
// ====================================================================

router.post('/cases', authMiddleware, canRegisterMlc, createMlcCase);
router.get('/cases', authMiddleware, canViewMlc, getMlcCases);
router.get('/cases/:id', authMiddleware, canViewMlc, getMlcCaseById);
router.put('/cases/:id', authMiddleware, canUpdateMlc, updateMlcCase);
router.put('/cases/:id/examination', authMiddleware, canClinicalMlc, updateMlcExamination);
router.put('/cases/:id/injuries', authMiddleware, canClinicalMlc, updateMlcInjuries);
router.post('/cases/:id/sign', authMiddleware, canClinicalMlc, signMlcCase);
router.post('/cases/:id/amend', authMiddleware, canClinicalMlc, amendMlcCase);
router.patch('/cases/:id/police-intimation', authMiddleware, canPoliceOrEvidence, recordPoliceIntimation);
router.post('/cases/:id/documents', authMiddleware, canPoliceOrEvidence, uploadMlcDocument);
router.get('/cases/:id/documents', authMiddleware, canPoliceOrEvidence, getMlcDocuments);
router.get('/cases/:id/documents/:docId/preview', authMiddleware, canPoliceOrEvidence, previewMlcDocument);
router.post('/cases/:id/documents/:docId/custody', authMiddleware, canPoliceOrEvidence, addMlcCustodyEvent);
router.patch('/cases/:id/close', authMiddleware, canCloseMlc, closeMlcCase);
router.get('/cases/:id/audit', authMiddleware, canViewMlcAudit, getMlcCaseAudit);

module.exports = router;
