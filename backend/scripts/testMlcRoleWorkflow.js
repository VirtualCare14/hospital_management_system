/**
 * testMlcRoleWorkflow.js
 * Isolated Verification Suite for Receptionist MLC Flagging & Doctor-Based MLC Documentation:
 * - Receptionist can only mark/unmark MLC identification (403 on all /api/mlc/* endpoints)
 * - Doctor Patient List & IPD Patient Details show MLC CASE badge + Documentation Pending / In Progress / Completed
 * - IpdPatientDetails has MLC Management tab immediately before Timeline for authorized roles
 * Zero MongoDB connections, zero live database writes.
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const mongoose = require('mongoose');

const mlcRoutes = require('../routes/mlcRoutes');
const ipdRoutes = require('../routes/ipdRoutes');

const root = path.resolve(__dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

let passed = 0;
let total = 0;

async function runTest(name, fn) {
  total++;
  try {
    await fn();
    console.log(`[PASS] Test ${total}: ${name}`);
    passed++;
  } catch (err) {
    console.error(`[FAIL] Test ${total}: ${name}`);
    console.error(`       ${err.stack || err.message}`);
  }
}

const dispatchMlcRoute = async (method, routePath, user) => {
  const layer = mlcRoutes.stack.find(
    (l) => l.route && l.route.path === routePath && l.route.methods[method.toLowerCase()]
  );
  if (!layer) throw new Error(`Route not found: ${method} ${routePath}`);
  const roleGuard = layer.route.stack[1].handle;
  const req = { user, params: { id: new mongoose.Types.ObjectId().toString() }, body: {}, query: {} };
  let statusCode = 200;
  let sent = false;
  const res = {
    status(c) { statusCode = c; return res; },
    json() { sent = true; return res; }
  };
  await roleGuard(req, res, () => {});
  return sent ? statusCode : 200;
};

(async () => {
  console.log('=== MLC ROLE-BASED WORKFLOW VERIFICATION ===\n');

  const receptionUser = { _id: new mongoose.Types.ObjectId(), hospitalId: new mongoose.Types.ObjectId(), role: 'reception' };
  const doctorUser = { _id: new mongoose.Types.ObjectId(), hospitalId: new mongoose.Types.ObjectId(), role: 'doctor' };

  await runTest('1. Receptionist receives 403 on all complete MLC API endpoints', async () => {
    const endpoints = [
      ['POST', '/cases'],
      ['GET', '/cases'],
      ['GET', '/cases/:id'],
      ['PUT', '/cases/:id'],
      ['PUT', '/cases/:id/examination'],
      ['PUT', '/cases/:id/injuries'],
      ['POST', '/cases/:id/sign'],
      ['POST', '/cases/:id/amend'],
      ['PATCH', '/cases/:id/police-intimation'],
      ['POST', '/cases/:id/documents'],
      ['GET', '/cases/:id/documents'],
      ['PATCH', '/cases/:id/close'],
      ['GET', '/cases/:id/audit']
    ];
    for (const [m, p] of endpoints) {
      const code = await dispatchMlcRoute(m, p, receptionUser);
      assert.strictEqual(code, 403, `Expected 403 for reception on ${m} ${p}, got ${code}`);
    }
  });

  await runTest('2. Doctor is authorized at route level for MLC creation and clinical documentation', async () => {
    assert.strictEqual(await dispatchMlcRoute('POST', '/cases', doctorUser), 200);
    assert.strictEqual(await dispatchMlcRoute('PUT', '/cases/:id/examination', doctorUser), 200);
    assert.strictEqual(await dispatchMlcRoute('POST', '/cases/:id/sign', doctorUser), 200);
  });

  await runTest('3. Admission MLC flag route mounted on ipdRoutes', async () => {
    const flagRoute = ipdRoutes.stack.find(
      (l) => l.route && l.route.path === '/admissions/:id/mlc-flag' && l.route.methods.patch
    );
    assert.ok(flagRoute, 'PATCH /admissions/:id/mlc-flag must exist on ipdRoutes');
  });

  await runTest('4. Receptionist UI screens (PatientRegistration & IpdAdmission) only mark MLC flag', async () => {
    const regSrc = read('frontend/src/pages/reception/PatientRegistration.jsx');
    const admSrc = read('frontend/src/pages/ipd/IpdAdmission.jsx');
    assert.ok(regSrc.includes('MLC Case') && regSrc.includes('isMlc: Boolean(isMlc)'));
    assert.ok(!regSrc.includes('/mlc/cases'));
    assert.ok(admSrc.includes('MLC Case') && admSrc.includes('isMlc: Boolean(isMlcCase)'));
    assert.ok(!admSrc.includes("client.post('/mlc/cases'"), 'IpdAdmission must not create full MLC cases');
  });

  await runTest('5. Doctor Patient List & IPD Patient List display MLC CASE badge and documentation status', async () => {
    const docListSrc = read('frontend/src/pages/doctor/DoctorPatientList.jsx');
    const ipdListSrc = read('frontend/src/pages/ipd/IpdPatientList.jsx');
    assert.ok(docListSrc.includes('MLC CASE') && docListSrc.includes('patient.mlcDocStatus'));
    assert.ok(ipdListSrc.includes('MLC CASE') && ipdListSrc.includes('admission.mlcDocStatus'));
  });

  await runTest('6. IpdPatientDetails places MLC Management tab immediately before Timeline for authorized roles', async () => {
    const detSrc = read('frontend/src/pages/ipd/IpdPatientDetails.jsx');
    const mlcIdx = detSrc.indexOf("id: 'mlc-management'");
    const timelineIdx = detSrc.indexOf("id: 'timeline'");
    assert.ok(mlcIdx !== -1 && timelineIdx !== -1 && mlcIdx < timelineIdx);
    assert.ok(detSrc.includes("const canAccessMlcTab = ['doctor', 'admin', 'ipd'].includes(userRole);"));
    assert.ok(detSrc.includes('Create MLC') && detSrc.includes('/ipd/mlc/${admission.mlcSummary._id}'));
  });

  await runTest('7. App.jsx and Sidebar.jsx restrict /ipd/mlc routes away from reception', async () => {
    const appSrc = read('frontend/src/App.jsx');
    const sbSrc = read('frontend/src/components/Sidebar.jsx');
    assert.ok(appSrc.includes("allowedRoles={['admin', 'ipd', 'doctor', 'nursing']} requiredModule={5}"));
    assert.ok(sbSrc.includes("['admin', 'doctor', 'ipd', 'nursing'].includes(user.role)"));
  });

  console.log(`\n=== SUMMARY: ${passed}/${total} Role-Based MLC Workflow Tests Passed ===`);
  if (passed !== total) process.exit(1);
})();
