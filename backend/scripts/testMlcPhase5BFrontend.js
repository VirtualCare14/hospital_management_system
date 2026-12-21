/**
 * testMlcPhase5BFrontend.js
 * Isolated Structural & Contract Verification Suite for MLC Phase 5B Frontend.
 * Zero MongoDB connections, zero live server requests, zero database writes.
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const root = path.resolve(__dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

let passed = 0;
let total = 0;

function runTest(name, fn) {
  total++;
  try {
    fn();
    console.log(`[PASS] Test ${total}: ${name}`);
    passed++;
  } catch (err) {
    console.error(`[FAIL] Test ${total}: ${name}`);
    console.error(`       ${err.stack || err.message}`);
  }
}

const examSrc = read('frontend/src/components/mlc/MlcExaminationForm.jsx');
const injSrc = read('frontend/src/components/mlc/MlcInjuriesPanel.jsx');
const signSrc = read('frontend/src/components/mlc/MlcSignAndAmendPanel.jsx');
const constSrc = read('frontend/src/components/mlc/mlcConstants.js');
const detailsSrc = read('frontend/src/pages/ipd/MlcCaseDetails.jsx');
const registerSrc = read('frontend/src/pages/ipd/MlcRegister.jsx');
const appSrc = read('frontend/src/App.jsx');
const sidebarSrc = read('frontend/src/components/Sidebar.jsx');
const backendCtrlSrc = read('backend/controllers/mlcController.js');

console.log('=== MLC PHASE 5B FRONTEND STRUCTURAL & CONTRACT TESTS ===\n');

runTest('1. Examination payload field compatibility with PUT /api/mlc/cases/:id/examination', () => {
  assert.ok(examSrc.includes('/mlc/cases/${mlcCase._id}/examination'));
  const requiredFields = [
    'examinedAt', 'vitalsAtArrival', 'pulseRate', 'bloodPressure', 'temperature',
    'respiratoryRate', 'spo2', 'consciousnessLevel', 'gcsScore', 'pupils',
    'intoxicationSigns', 'smellOfAlcohol', 'clothingCondition', 'provisionalOpinion',
    'clinicalNotes', 'samplesPreserved', 'expectedClinicalVersion'
  ];
  for (const f of requiredFields) {
    assert.ok(examSrc.includes(f), `Missing examination field: ${f}`);
  }
});

runTest('2. GCS validation bounds (3 to 15) enforced in MlcExaminationForm', () => {
  assert.ok(examSrc.includes('numGcs < 3 || numGcs > 15'));
  assert.ok(examSrc.includes('min={3}') && examSrc.includes('max={15}'));
});

runTest('3. Injury add/edit/remove payload handling matches backend schema', () => {
  assert.ok(injSrc.includes('/mlc/cases/${mlcCase._id}/injuries'));
  const fields = ['injuryType', 'anatomicalSite', 'dimensions', 'nature', 'weaponOrObject', 'ageOfInjury', 'remarks'];
  for (const f of fields) {
    assert.ok(injSrc.includes(f), `Missing injury field: ${f}`);
  }
  assert.ok(injSrc.includes('inj._id ? { _id: inj._id } : {}'), 'Must preserve existing injury _id when editing');
  assert.ok(injSrc.includes('handleAddInjury') && injSrc.includes('handleRemoveInjury'));
});

runTest('4. Explicit no-injury declaration handled safely', () => {
  assert.ok(injSrc.includes('noInjuryIdentified'));
  assert.ok(injSrc.includes('setNoInjuryIdentified(false)'), 'Adding injury must clear noInjuryIdentified');
  assert.ok(injSrc.includes('injuries: noInjuryIdentified') && injSrc.includes('? []'));
  assert.ok(injSrc.includes('clinicalNotes?.trim()'), 'Requires clinicalNotes before no-injury declaration');
});

runTest('5. Assigned doctor authorization check in MlcCaseDetails', () => {
  assert.ok(detailsSrc.includes("userRole === 'doctor'"));
  assert.ok(detailsSrc.includes('String(mlcCase.examiningDoctorId?._id || mlcCase.examiningDoctorId) === String(user?._id || user?.id)'));
});

runTest('6. Admin and non-assigned roles cannot see clinical write controls', () => {
  assert.ok(detailsSrc.includes('canEditClinical={isAssignedDoctor}'));
  assert.ok(examSrc.includes('!canEditClinical || isLocked'));
  assert.ok(injSrc.includes('!canEditClinical || isLocked'));
  assert.ok(signSrc.includes('canEditClinical && !isSigned && !isClosed'));
  assert.ok(signSrc.includes('isSigned && canEditClinical'));
});

runTest('7. Sign confirmation modal and immutable signedSnapshot display', () => {
  assert.ok(signSrc.includes('/mlc/cases/${mlcCase._id}/sign'));
  assert.ok(signSrc.includes('confirmSign: true'));
  assert.ok(signSrc.includes('showSignModal'));
  assert.ok(signSrc.includes('MLR SIGNED &amp; IMMUTABLE'));
  assert.ok(signSrc.includes('signedSnapshot'));
  assert.ok(signSrc.includes('signedBy') && signSrc.includes('signedAt'));
});

runTest('8. Addendum AMENDABLE_FIELDS allowlist matches backend exactly', () => {
  const backendMatch = backendCtrlSrc.match(/const AMENDABLE_FIELDS = Object\.freeze\(\{([\s\S]*?)\}\);/);
  assert.ok(backendMatch, 'Backend AMENDABLE_FIELDS not found');
  const backendKeys = [...backendMatch[1].matchAll(/^\s*['"]?([a-zA-Z0-9_.]+)['"]?\s*:/gm)].map(m => m[1]);
  const frontendKeys = [...constSrc.matchAll(/key:\s*'([^']+)'/g)].map(m => m[1]);
  assert.deepStrictEqual(frontendKeys.sort(), backendKeys.sort());
  assert.ok(signSrc.includes('/mlc/cases/${mlcCase._id}/amend'));
  assert.ok(signSrc.includes('fieldChanged: spec.key'));
});

runTest('9. HTTP 409 conflict handling with reload prompt in clinical panels', () => {
  assert.ok(examSrc.includes('status === 409') && examSrc.includes('onReload'));
  assert.ok(injSrc.includes('status === 409') && injSrc.includes('onReload'));
  assert.ok(signSrc.includes('status === 409') && signSrc.includes('onReload'));
});

runTest('10. Existing MLC register, details navigation, and routes preserved', () => {
  assert.ok(appSrc.includes('/ipd/mlc') && appSrc.includes('/ipd/mlc/:id'));
  assert.ok(sidebarSrc.includes('/ipd/mlc'));
  assert.ok(registerSrc.includes('/ipd/mlc/${c._id}'));
  assert.ok(detailsSrc.includes("navigate('/ipd/mlc')"));
  assert.ok(detailsSrc.includes('Patient &amp; Encounter Details'));
  assert.ok(detailsSrc.includes('Incident &amp; Informant Information'));
  assert.ok(detailsSrc.includes('MLC Audit History'));
});

console.log(`\n=== SUMMARY: ${passed}/${total} Phase 5B Frontend Tests Passed ===`);
if (passed !== total) process.exit(1);
