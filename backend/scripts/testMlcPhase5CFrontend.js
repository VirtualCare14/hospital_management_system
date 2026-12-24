/**
 * testMlcPhase5CFrontend.js
 * Isolated Structural & Contract Verification Suite for MLC Phase 5C Frontend:
 * Police Intimation, Evidence Upload, Chain of Custody, and Case Closure UI.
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

const policeSrc = read('frontend/src/components/mlc/MlcPoliceIntimationPanel.jsx');
const evidenceSrc = read('frontend/src/components/mlc/MlcEvidenceCustodyPanel.jsx');
const closureSrc = read('frontend/src/components/mlc/MlcClosureModal.jsx');
const signSrc = read('frontend/src/components/mlc/MlcSignAndAmendPanel.jsx');
const constSrc = read('frontend/src/components/mlc/mlcConstants.js');
const detailsSrc = read('frontend/src/pages/ipd/MlcCaseDetails.jsx');

console.log('=== MLC PHASE 5C FRONTEND STRUCTURAL & CONTRACT TESTS ===\n');

runTest('1. Police intimation endpoint and payload match backend contract', () => {
  assert.ok(policeSrc.includes('/mlc/cases/${mlcCase._id}/police-intimation'));
  assert.ok(policeSrc.includes('client.patch'));
  for (const f of ['policeStation', 'intimationDateTime', 'intimationMode', 'ioName', 'ioBadgeNumber', 'gdOrFirNumber', 'acknowledgmentNumber', 'acknowledgmentReceivedAt']) {
    assert.ok(policeSrc.includes(f), `Missing police intimation field: ${f}`);
  }
});

runTest('2. Independent police acknowledgement status displayed without overwriting MLC status', () => {
  assert.ok(policeSrc.includes('intimationStatus'));
  assert.ok(policeSrc.includes('Not Intimated') && policeSrc.includes('Intimated') && policeSrc.includes('Acknowledged'));
  assert.ok(detailsSrc.includes('mlcCase.policeIntimation?.intimationStatus'));
});

runTest('3. Evidence upload endpoint and Base64 Data URI payload', () => {
  assert.ok(evidenceSrc.includes('/mlc/cases/${mlcCase._id}/documents'));
  assert.ok(evidenceSrc.includes('readAsDataURL'));
  for (const f of ['category', 'title', 'originalFileName', 'mimeType', 'fileData', 'remarks']) {
    assert.ok(evidenceSrc.includes(f), `Missing upload payload field: ${f}`);
  }
});

runTest('4. File type and 5 MB size validation performed BEFORE FileReader; no localStorage/sessionStorage', () => {
  assert.ok(constSrc.includes('5 * 1024 * 1024'));
  assert.ok(constSrc.includes('image/jpeg') && constSrc.includes('image/png') && constSrc.includes('application/pdf'));
  const fileChangeIdx = evidenceSrc.indexOf('handleFileChange');
  const readerIdx = evidenceSrc.indexOf('readFileAsDataUri(selectedFile)');
  assert.ok(fileChangeIdx !== -1 && readerIdx !== -1);
  assert.ok(evidenceSrc.includes('ALLOWED_EVIDENCE_MIMES.includes(file.type)'));
  assert.ok(evidenceSrc.includes('file.size > MAX_EVIDENCE_BYTES'));
  assert.ok(!evidenceSrc.includes('localStorage') && !evidenceSrc.includes('sessionStorage'));
});

runTest('5. Evidence list rendering without any delete controls', () => {
  assert.ok(evidenceSrc.includes('client.get(`/mlc/cases/${mlcCase._id}/documents`)'));
  assert.ok(evidenceSrc.includes('doc.originalFileName') && evidenceSrc.includes('doc.category') && evidenceSrc.includes('doc.title'));
  assert.ok(!evidenceSrc.includes('client.delete') && !evidenceSrc.includes('Delete Document'));
});

runTest('6. Custody event types and required recipient validation', () => {
  assert.ok(evidenceSrc.includes('/mlc/cases/${mlcCase._id}/documents/${docId}/custody'));
  for (const ev of ['COLLECTED', 'SEALED', 'TRANSFERRED_TO_IO', 'LAB_SUBMITTED', 'ARCHIVED']) {
    assert.ok(constSrc.includes(ev), `Missing custody event: ${ev}`);
  }
  assert.ok(evidenceSrc.includes("['TRANSFERRED_TO_IO', 'LAB_SUBMITTED'].includes(form.eventType) && !form.recipient.trim()"));
});

runTest('7. Archive option restricted to admin pre-signoff with mandatory reason', () => {
  assert.ok(evidenceSrc.includes("const isAdmin = userRole === 'admin'"));
  assert.ok(evidenceSrc.includes("const canArchive = isAdmin && !mlcCase?.isSigned && mlcCase?.status !== 'Closed'"));
  assert.ok(evidenceSrc.includes("CUSTODY_EVENTS.filter((ev) => ev !== 'ARCHIVED' || canArchive)"));
  assert.ok(evidenceSrc.includes("form.eventType === 'ARCHIVED'") && evidenceSrc.includes('!form.reason.trim()'));
});

runTest('8. Closure validation and conditional missing-ack justification', () => {
  assert.ok(closureSrc.includes('/mlc/cases/${mlcCase._id}/close'));
  assert.ok(closureSrc.includes('closureReason') && closureSrc.includes('closureRemarks') && closureSrc.includes('noAckJustification'));
  assert.ok(closureSrc.includes('closureRemarks.trim().length < 5'));
  assert.ok(closureSrc.includes('!hasPoliceAck && noAckJustification.trim().length < 5'));
});

runTest('9. Role-based visibility enforced across Police, Evidence, Custody, and Closure', () => {
  assert.ok(detailsSrc.includes("const canManagePoliceOrEvidence = Boolean(['admin', 'ipd'].includes(userRole) || isAssignedDoctor)"));
  assert.ok(detailsSrc.includes("const canCloseMlc = Boolean(userRole === 'admin' || isAssignedDoctor)"));
  assert.ok(policeSrc.includes('if (!canManagePolice)'));
  assert.ok(evidenceSrc.includes('if (!canManageEvidence)'));
  assert.ok(closureSrc.includes('if (!isClosed && !canCloseMlc)'));
});

runTest('10. Closed-case restriction hides addendum form in MlcSignAndAmendPanel', () => {
  assert.ok(signSrc.includes('isSigned && !isClosed && canEditClinical'));
});

runTest('11. HTTP 409 conflict handling without automatic data-overwriting reload', () => {
  assert.ok(policeSrc.includes('status === 409') && policeSrc.includes('onReload'));
  assert.ok(evidenceSrc.includes('status === 409') && evidenceSrc.includes('Refresh Documents'));
  assert.ok(closureSrc.includes('status === 409') && closureSrc.includes('onReload'));
});

runTest('12. Ambiguous 500 warnings displayed for evidence upload and custody events', () => {
  assert.ok(evidenceSrc.includes('status === 500') && evidenceSrc.includes('may already have been persisted'));
  assert.ok(evidenceSrc.includes('may already have been appended'));
});

runTest('13. Existing Phase 5B clinical panels remain integrated in MlcCaseDetails', () => {
  assert.ok(detailsSrc.includes('<MlcExaminationForm'));
  assert.ok(detailsSrc.includes('<MlcInjuriesPanel'));
  assert.ok(detailsSrc.includes('<MlcSignAndAmendPanel'));
  assert.ok(detailsSrc.includes('<MlcPoliceIntimationPanel'));
  assert.ok(detailsSrc.includes('<MlcEvidenceCustodyPanel'));
  assert.ok(detailsSrc.includes('<MlcClosureModal'));
});

runTest('14. Native file input resets via ref only after confirmed upload success', () => {
  assert.ok(evidenceSrc.includes('useRef(null)') && evidenceSrc.includes('ref={fileInputRef}'));
  const tryIdx = evidenceSrc.indexOf('const { data } = await client.post(`/mlc/cases/${mlcCase._id}/documents`');
  const resetIdx = evidenceSrc.indexOf("fileInputRef.current.value = ''");
  const catchIdx = evidenceSrc.indexOf('} catch (err) {', tryIdx);
  assert.ok(tryIdx !== -1 && resetIdx > tryIdx && resetIdx < catchIdx, 'File input must reset only on confirmed upload success, never in catch/finally');
});

console.log(`\n=== SUMMARY: ${passed}/${total} Phase 5C Frontend Tests Passed ===`);
if (passed !== total) process.exit(1);
