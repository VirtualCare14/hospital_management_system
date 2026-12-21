/**
 * testMlcPhase3Frontend.js
 * Verification Suite for MLC Phase 3 Emergency Frontend Integration (Part 1)
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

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
    console.error(`       ${err.message}`);
  }
}

console.log('======================================================================');
console.log('   MEDORA 360 HMS - PHASE 3 MLC FRONTEND INTEGRATION VERIFICATION     ');
console.log('======================================================================\n');

runTest('1. MlcRegister.jsx exists and integrates GET /mlc/cases with search, filters & pagination', () => {
  const file = path.join(__dirname, '../../frontend/src/pages/ipd/MlcRegister.jsx');
  assert(fs.existsSync(file), 'MlcRegister.jsx missing');
  const content = fs.readFileSync(file, 'utf8');
  assert(content.includes("client.get('/mlc/cases'"), 'GET /mlc/cases call missing');
  assert(content.includes('PaginationFooter'), 'PaginationFooter missing');
  assert(content.includes('statusFilter') && content.includes('incidentTypeFilter'), 'Filters missing');
  assert(!content.includes('briefHistory'), 'MlcRegister should not expose briefHistory');
});

runTest('2. MlcCaseDetails.jsx exists, integrates GET /mlc/cases/:id, and respects backend projections', () => {
  const file = path.join(__dirname, '../../frontend/src/pages/ipd/MlcCaseDetails.jsx');
  assert(fs.existsSync(file), 'MlcCaseDetails.jsx missing');
  const content = fs.readFileSync(file, 'utf8');
  assert(content.includes('client.get(`/mlc/cases/${id}`)'), 'GET /mlc/cases/:id missing');
  assert(content.includes('pat.mobile !== undefined'), 'Should conditionally render mobile only when backend sends it');
  assert(content.includes('mlcCase.briefHistory !== undefined'), 'Should conditionally render briefHistory only when backend sends it');
  assert(!content.includes('/sign') && !content.includes('/close') && !content.includes('police-intimation'), 'Phase 3 Part 1 must not implement MLR sign, police intimation, or closure');
});

runTest('3. IpdAdmission.jsx implements unchecked-by-default MLC toggle, non-blocking try/catch, and idempotent retry', () => {
  const file = path.join(__dirname, '../../frontend/src/pages/ipd/IpdAdmission.jsx');
  const content = fs.readFileSync(file, 'utf8');
  assert(content.includes('useState(false)') && content.includes('Is this an MLC case?'), 'Unchecked-by-default MLC toggle missing');
  assert(content.includes("client.post('/mlc/cases', mlcPayload)"), 'POST /mlc/cases missing');
  assert(content.includes('generateMlcIdempotencyKey'), 'Idempotency key generator missing');
  assert(content.includes('handleRetryMlcRegistration'), 'Non-blocking retry handler missing');
  assert(content.includes('Retry MLC Registration'), 'Retry button missing');
  // Verify patient creation & admission still precede MLC registration
  const admitIdx = content.indexOf("client.post('/ipd/admit'");
  const mlcIdx = content.lastIndexOf("client.post('/mlc/cases'");
  assert(admitIdx > 0 && mlcIdx > admitIdx, 'MLC registration must run AFTER IPD admission succeeds');
});

runTest('4. App.jsx registers /ipd/mlc and /ipd/mlc/:id under authorized roles', () => {
  const file = path.join(__dirname, '../../frontend/src/App.jsx');
  const content = fs.readFileSync(file, 'utf8');
  assert(content.includes('<Route path="/ipd/mlc" element={<MlcRegister />} />'), '/ipd/mlc route missing');
  assert(content.includes('<Route path="/ipd/mlc/:id" element={<MlcCaseDetails />} />'), '/ipd/mlc/:id route missing');
});

runTest('5. Sidebar.jsx adds MLC Register under Module 5 IPD Management for authorized roles', () => {
  const file = path.join(__dirname, '../../frontend/src/components/Sidebar.jsx');
  const content = fs.readFileSync(file, 'utf8');
  assert(content.includes("to=\"/ipd/mlc\""), '/ipd/mlc link missing in Sidebar');
  assert(content.includes("['admin', 'doctor', 'ipd', 'reception', 'nursing'].includes(user.role)"), 'Role guard missing on Sidebar MLC link');
});

console.log(`\nResults: ${passed} / ${total} tests passed.`);
process.exit(passed === total ? 0 : 1);
