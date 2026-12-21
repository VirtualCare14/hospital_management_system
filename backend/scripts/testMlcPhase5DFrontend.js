/**
 * testMlcPhase5DFrontend.js
 * Isolated Structural & Contract Verification Suite for MLC Phase 5D:
 * Medico-Legal Report (MLR) Print & PDF.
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

const mlrSrc = read('frontend/src/components/mlc/MlrPrintReport.jsx');
const detailsSrc = read('frontend/src/pages/ipd/MlcCaseDetails.jsx');

console.log('=== MLC PHASE 5D FRONTEND STRUCTURAL & CONTRACT TESTS ===\n');

runTest('1. Report reads clinical, incident, informant & injury data exclusively from signedSnapshot', () => {
  assert.ok(mlrSrc.includes('const snapshot = mlcCase?.signedSnapshot;'));
  assert.ok(mlrSrc.includes('const exam = snapshot.examination || {};'));
  assert.ok(mlrSrc.includes('snapshot.injuries'));
  assert.ok(mlrSrc.includes('snapshot.incidentType') && mlrSrc.includes('snapshot.briefHistory'));
  assert.ok(mlrSrc.includes('snapshot.broughtByName') && mlrSrc.includes('snapshot.identificationMarks'));
});

runTest('2. Mutable clinical fields are never used as report sources', () => {
  const forbidden = [
    'mlcCase.examination',
    'mlcCase.injuries',
    'mlcCase.briefHistory',
    'mlcCase.incidentType',
    'mlcCase.incidentDateTime',
    'mlcCase.incidentPlace',
    'mlcCase.broughtByName'
  ];
  for (const ref of forbidden) {
    assert.ok(!mlrSrc.includes(ref), `Forbidden mutable source reference found: ${ref}`);
  }
});

runTest('3. Patient/encounter display data uses populated references without mutating signedSnapshot', () => {
  assert.ok(mlrSrc.includes("const pat = mlcCase.patientId && typeof mlcCase.patientId === 'object' ? mlcCase.patientId : {};"));
  assert.ok(mlrSrc.includes("const adm = mlcCase.admissionId && typeof mlcCase.admissionId === 'object' ? mlcCase.admissionId : null;"));
  assert.ok(mlrSrc.includes("const vis = mlcCase.visitId && typeof mlcCase.visitId === 'object' ? mlcCase.visitId : null;"));
});

runTest('4. Explicit NO INJURY IDENTIFIED declaration rendered from snapshot.noInjuryIdentified', () => {
  assert.ok(mlrSrc.includes('snapshot.noInjuryIdentified === true'));
  assert.ok(mlrSrc.includes('NO INJURY IDENTIFIED'));
});

runTest('5. Injury table contains all 8 supported fields', () => {
  for (const field of ['srNo', 'injuryType', 'anatomicalSite', 'dimensions', 'nature', 'weaponOrObject', 'ageOfInjury', 'remarks']) {
    assert.ok(mlrSrc.includes(`inj.${field}`), `Missing injury field in MLR table: ${field}`);
  }
});

runTest('6. Signature block uses signedSnapshot metadata without fabricating credentials', () => {
  assert.ok(mlrSrc.includes('snapshot.signedByName'));
  assert.ok(mlrSrc.includes('snapshot.signedAt'));
  assert.ok(mlrSrc.includes('snapshot.mlcNumber'));
  assert.ok(!mlrSrc.includes('user.doctorName') && !mlrSrc.includes('user?.registrationNumber'));
});

runTest('7. Amendments appear separately under POST-SIGNATURE ADDENDA', () => {
  assert.ok(mlrSrc.includes('POST-SIGNATURE ADDENDA'));
  assert.ok(mlrSrc.includes('const amendments = Array.isArray(mlcCase.amendments) ? mlcCase.amendments : [];'));
  assert.ok(mlrSrc.includes('No post-signature addenda'));
});

runTest('8. Amendments never overwrite signed content', () => {
  assert.ok(mlrSrc.includes('am.previousValue') && mlrSrc.includes('am.newValue') && mlrSrc.includes('am.reason'));
  assert.ok(!mlrSrc.includes('snapshot.examination =') && !mlrSrc.includes('snapshot.injuries ='));
});

runTest('9. System, photo, and custom letterhead modes integrated via GET /admin/hospital-settings', () => {
  assert.ok(mlrSrc.includes("client.get('/admin/hospital-settings')"));
  assert.ok(mlrSrc.includes('isCustomLetterhead') && mlrSrc.includes('isPhotoLetterhead'));
  assert.ok(mlrSrc.includes('convertImgToBase64'));
});

runTest('10. Custom PDF letterhead handling supported', () => {
  assert.ok(mlrSrc.includes('customLetterheadFileType'));
  assert.ok(mlrSrc.includes('resolveCustomPdfOrImageUrl'));
});

runTest('11. Multi-page A4 PDF slicing and custom letterhead margins implemented', () => {
  assert.ok(mlrSrc.includes("new jsPDF('p', 'mm', 'a4')"));
  assert.ok(mlrSrc.includes('pdf.addPage()'));
  assert.ok(mlrSrc.includes('customHeaderMm') && mlrSrc.includes('customFooterMm'));
  assert.ok(mlrSrc.includes('customLeftMm') && mlrSrc.includes('customRightMm'));
  assert.ok(mlrSrc.includes('sanitizeClonedDocumentForPdf'));
});

runTest('12. Print and Download actions reuse pdfUtils and filename convention', () => {
  assert.ok(mlrSrc.includes('openPdfPrintWindow(pdf,'));
  assert.ok(mlrSrc.includes('pdf.save(pdfFileName)'));
  assert.ok(mlrSrc.includes('`MLR_${sanitizedMlcNo}.pdf`'));
});

runTest('13. Admin access permitted when signed and signedSnapshot exists', () => {
  assert.ok(detailsSrc.includes("userRole === 'admin' || isAssignedDoctor"));
});

runTest('14. Assigned doctor access permitted via verified isAssignedDoctor check', () => {
  assert.ok(detailsSrc.includes("userRole === 'doctor'") && detailsSrc.includes('isAssignedDoctor'));
});

runTest('15. Unassigned doctor and other unauthorized roles (ipd, reception, nursing, etc.) cannot see Print/Download controls', () => {
  assert.ok(detailsSrc.includes('const canPrintMlr = Boolean('));
  assert.ok(detailsSrc.includes('(userRole === \'admin\' || isAssignedDoctor)'));
  assert.ok(detailsSrc.includes('{canPrintMlr && (') && detailsSrc.includes('{canPrintMlr && showMlrPrintModal && ('));
});

runTest('16. Unsigned case cannot generate MLR', () => {
  assert.ok(detailsSrc.includes('mlcCase.isSigned === true') && detailsSrc.includes('mlcCase.signedSnapshot'));
  assert.ok(mlrSrc.includes('if (!mlcCase?.isSigned || !snapshot)'));
});

runTest('17. Closed signed case retains ability to print signed MLR when signedSnapshot is present', () => {
  assert.ok(!detailsSrc.includes("mlcCase.status !== 'Closed'") || !detailsSrc.split('canPrintMlr')[1].split(');')[0].includes('Closed'));
});

console.log(`\n=== SUMMARY: ${passed}/${total} Phase 5D Frontend Tests Passed ===`);
if (passed !== total) process.exit(1);
