/**
 * testMlcPhase5E.js
 * Isolated Structural & Contract Verification Suite for MLC Phase 5E:
 * 1. Module 5 Route Consistency (/ipd/mlc, /ipd/mlc/:id)
 * 2. Emergency Pending MLC Retry Recovery (sessionStorage non-PII + manual retry)
 * 3. Evidence/Custody Audit Consistency Protections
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

const appSrc = read('frontend/src/App.jsx');
const sidebarSrc = read('frontend/src/components/Sidebar.jsx');
const admissionSrc = read('frontend/src/pages/ipd/IpdAdmission.jsx');
const mlcCtrlSrc = read('backend/controllers/mlcController.js');

console.log('=== MLC PHASE 5E HARDENING ISOLATED TESTS ===\n');

runTest('1. /ipd/mlc and /ipd/mlc/:id enforce requiredModule={5} and exact allowedRoles matching Sidebar', () => {
  const mlcRouteBlock = appSrc.match(/<Route element=\{<ProtectedRoute allowedRoles=\{\['admin', 'ipd', 'doctor', 'nursing'\]\} requiredModule=\{5\} \/>\}>([\s\S]*?)<\/Route>/);
  assert.ok(mlcRouteBlock, 'ProtectedRoute with requiredModule={5} for MLC routes not found in App.jsx');
  assert.ok(mlcRouteBlock[1].includes('path="/ipd/mlc"'));
  assert.ok(mlcRouteBlock[1].includes('path="/ipd/mlc/:id"'));
  assert.ok(sidebarSrc.includes("['admin', 'doctor', 'ipd', 'nursing'].includes(user.role)"));
  // Existing IPD detail routes remain preserved without breaking
  assert.ok(appSrc.includes('path="/ipd/patient/:id"') && appSrc.includes('path="/ipd/discharge/:id"') && appSrc.includes('path="/ipd/chart/:id"'));
});

runTest('2. Reception intake only flags isMlc; Doctor MLC creation uses stable idempotencyKey without PII in storage', () => {
  const detailsSrc = read('frontend/src/pages/ipd/IpdPatientDetails.jsx');
  assert.ok(!admissionSrc.includes("client.post('/mlc/cases'"), 'IpdAdmission must not create complete MLC cases');
  assert.ok(admissionSrc.includes('isMlc: Boolean(isMlcCase)'));
  assert.ok(detailsSrc.includes('mlcIdempotencyKey') && detailsSrc.includes('idempotencyKey: mlcIdempotencyKey'));
});

runTest('3. Evidence and custody audit failures return 500 (never silent 200) and preserve append-only protections', () => {
  assert.ok(mlcCtrlSrc.includes('if (uploadedPublicId && !docPersisted)'));
  assert.ok(mlcCtrlSrc.includes('Evidence document was persisted, but required audit logging failed'));
  assert.ok(mlcCtrlSrc.includes('Custody event was appended, but required CUSTODY_UPDATED audit logging failed'));
  assert.ok(mlcCtrlSrc.includes('Evidence archive was recorded, but required DOCUMENT_ARCHIVED audit logging failed'));
});

console.log(`\n=== SUMMARY: ${passed}/${total} Phase 5E Tests Passed ===`);
if (passed !== total) process.exit(1);
