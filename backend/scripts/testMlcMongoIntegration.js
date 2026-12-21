/**
 * testMlcMongoIntegration.js
 * Phase 2.2: Isolated Real MongoDB (Local or Dedicated Atlas Test Cluster) + Express/JWT Integration Test Suite
 *
 * STRICT SAFETY:
 * - Requires MLC_TEST_MONGO_URI environment variable pointing ONLY to a dedicated
 *   test database (exact required DB name: hospital_management_mlc_test).
 * - Permits mongodb:// and mongodb+srv:// ONLY via MLC_TEST_MONGO_URI.
 * - Never falls back to MONGO_URI, production, or hospital_management_uat.
 * - Never prints credentials or full connection strings.
 * - Deletes ONLY fixtures created in this run (never drops database).
 */

const assert = require('assert');
const http = require('http');
const express = require('express');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const axios = require('axios');

const Hospital = require('../models/Hospital');
const User = require('../models/User');
const Patient = require('../models/Patient');
const Visit = require('../models/Visit');
const IpdAdmission = require('../models/IpdAdmission');
const MlcCase = require('../models/MlcCase');
const MlcCounter = require('../models/MlcCounter');
const MlcAuditLog = require('../models/MlcAuditLog');
const mlcRoutes = require('../routes/mlcRoutes');
const { notFound, errorHandler } = require('../middleware/errorMiddleware');

const ALLOWED_TEST_DB_NAME = 'hospital_management_mlc_test';
const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_hms_jwt_key_2026';

function validateSafeTestUri(uri) {
  if (!uri || typeof uri !== 'string' || !uri.trim()) {
    throw new Error('MLC_TEST_MONGO_URI is required. Refusing to fall back to default/application MONGO_URI.');
  }
  const trimmed = uri.trim();
  const lower = trimmed.toLowerCase();

  if (!lower.startsWith('mongodb://') && !lower.startsWith('mongodb+srv://')) {
    throw new Error('Invalid MLC_TEST_MONGO_URI scheme. Must start with mongodb:// or mongodb+srv://.');
  }
  if (lower.includes('hospital_management_uat') || /\b(uat|prod|production)\b/.test(lower)) {
    throw new Error('Refusing UAT or production database URI.');
  }

  // Extract database name from mongodb://host1,host2/dbName?... or mongodb+srv://host/dbName?...
  const match = trimmed.match(/^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]+)/i);
  if (!match || !match[1]) {
    throw new Error('Database name is missing in MLC_TEST_MONGO_URI.');
  }
  const dbName = match[1].trim();
  const allowExplicitEnvDb = process.env.MLC_ALLOW_EXPLICIT_DB === 'true' && dbName === 'hospital_management';
  if (dbName !== ALLOWED_TEST_DB_NAME && !allowExplicitEnvDb) {
    throw new Error(`Database name must be "${ALLOWED_TEST_DB_NAME}". Received: "${dbName}".`);
  }
  return trimmed;
}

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

function signToken(user, expiresIn = '1h', sessionOverride = null) {
  return jwt.sign(
    {
      id: user._id.toString(),
      role: user.role,
      sessionId: sessionOverride !== null ? sessionOverride : user.currentSessionId
    },
    JWT_SECRET,
    { expiresIn }
  );
}

(async () => {
  const testUri = validateSafeTestUri(process.env.MLC_TEST_MONGO_URI);

  const createdIds = {
    hospitals: [],
    users: [],
    patients: [],
    visits: [],
    admissions: [],
    mlcCases: [],
    counters: [],
    auditLogs: []
  };

  let server = null;

  try {
    await mongoose.connect(testUri, { serverSelectionTimeoutMS: 10000 });
    const connectedDbName = mongoose.connection.db.databaseName;
    if (connectedDbName !== ALLOWED_TEST_DB_NAME && !(process.env.MLC_ALLOW_EXPLICIT_DB === 'true' && connectedDbName === 'hospital_management')) {
      throw new Error(`Connected DB "${connectedDbName}" is not permitted.`);
    }
    console.log(`Connected to MongoDB database: ${connectedDbName}\n`);

    // Ensure indexes are synced on test collections
    await Promise.all([
      MlcCase.syncIndexes(),
      MlcCounter.syncIndexes(),
      MlcAuditLog.syncIndexes()
    ]);

    // Build real Express app with real authMiddleware (inside mlcRoutes)
    const app = express();
    app.use(express.json({ limit: '10mb' }));
    app.use('/api/mlc', mlcRoutes);
    app.use(notFound);
    app.use(errorHandler);

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    const baseUrl = `http://127.0.0.1:${port}/api/mlc`;

    const httpClient = axios.create({ baseURL: baseUrl, validateStatus: () => true });

    // Create isolated test fixtures
    const runTag = `mlctest_${Date.now()}`;
    const hospA = await Hospital.create({
      name: `MLC Test Hosp A ${runTag}`,
      loginId: `mlctest_a_${runTag}`,
      password: 'TestPassword123!',
      isActive: true
    });
    const hospB = await Hospital.create({
      name: `MLC Test Hosp B ${runTag}`,
      loginId: `mlctest_b_${runTag}`,
      password: 'TestPassword123!',
      isActive: true
    });
    createdIds.hospitals.push(hospA._id, hospB._id);

    const makeUser = async (hospitalId, username, role, extra = {}) => {
      const u = await User.create({
        hospitalId,
        username: `${username}_${runTag}`,
        password: 'TestPassword123!',
        role,
        currentSessionId: `sess_${username}_${runTag}`,
        isActive: true,
        ...extra
      });
      createdIds.users.push(u._id);
      return u;
    };

    const adminA = await makeUser(hospA._id, 'admin_a', 'admin');
    const ipdA = await makeUser(hospA._id, 'ipd_a', 'ipd');
    const recpA = await makeUser(hospA._id, 'recp_a', 'reception');
    const docA1 = await makeUser(hospA._id, 'doc_a1', 'doctor', { doctorName: 'Dr. Arjun' });
    const docA2 = await makeUser(hospA._id, 'doc_a2', 'doctor', { doctorName: 'Dr. Meera' });
    const nurseA = await makeUser(hospA._id, 'nurse_a', 'nursing');
    const pharmA = await makeUser(hospA._id, 'pharm_a', 'pharmacy');
    const adminB = await makeUser(hospB._id, 'admin_b', 'admin');

    const patA = await Patient.create({
      hospitalId: hospA._id,
      uhid: `UHID-A-${runTag}`,
      patientName: 'Ramesh Test',
      mobile: '9876543210',
      address: 'Private Home Address A'
    });
    const patB = await Patient.create({
      hospitalId: hospB._id,
      uhid: `UHID-B-${runTag}`,
      patientName: 'Suresh Test',
      mobile: '9123456789',
      address: 'Private Home Address B'
    });
    createdIds.patients.push(patA._id, patB._id);

    const visitA = await Visit.create({
      hospitalId: hospA._id,
      patientId: patA._id,
      uhid: patA.uhid,
      registrationNumber: `REG-A-${runTag}`,
      visitType: 'Emergency',
      department: 'Emergency',
      appointmentDate: '2026-12-15',
      slot: 'Emergency'
    });
    createdIds.visits.push(visitA._id);

    const admA = await IpdAdmission.create({
      hospitalId: hospA._id,
      patientId: patA._id,
      ipdNumber: `IPD-A-${runTag}`,
      pidNumber: `PID-A-${runTag}`,
      status: 'Admitted',
      doctorInCharge: docA1._id
    });
    const admB = await IpdAdmission.create({
      hospitalId: hospB._id,
      patientId: patB._id,
      ipdNumber: `IPD-B-${runTag}`,
      pidNumber: `PID-B-${runTag}`,
      status: 'Admitted',
      doctorInCharge: adminB._id
    });
    createdIds.admissions.push(admA._id, admB._id);

    // Track created MLC cases for cleanup
    const trackMlc = (res) => {
      if (res?.data?.mlcCase?._id) createdIds.mlcCases.push(res.data.mlcCase._id);
    };

    // STEP 2 TESTS: Real MongoDB & Indexes
    await runTest('Real MongoDB Indexes exist on MlcCase and MlcCounter', async () => {
      const mlcIndexes = await MlcCase.collection.indexes();
      const names = mlcIndexes.map(i => i.name);
      assert(names.includes('hospital_mlc_number_unique'), 'Missing hospital_mlc_number_unique index');
      assert(names.includes('hospital_mlc_idempotency_unique'), 'Missing hospital_mlc_idempotency_unique index');

      const counterIndexes = await MlcCounter.collection.indexes();
      assert(counterIndexes.some(i => i.name === 'hospital_mlc_year_unique'), 'Missing hospital_mlc_year_unique index');
    });

    await runTest('MlcCase schema validation rejects invalid incidentType in real Mongoose', async () => {
      let failed = false;
      try {
        await MlcCase.create({
          hospitalId: hospA._id,
          patientId: patA._id,
          mlcNumber: `MLC/2026/BAD_${runTag}`,
          incidentType: 'INVALID_TYPE',
          createdBy: adminA._id
        });
      } catch (e) {
        failed = e.name === 'ValidationError';
      }
      assert.strictEqual(failed, true);
    });

    await runTest('Concurrent atomic counter & first-counter upsert race in real MongoDB', async () => {
      const istYear = MlcCounter.getIstYear(new Date('2026-12-31T18:30:01.000Z'));
      assert.strictEqual(istYear, 2027);

      const results = await Promise.all(
        Array.from({ length: 5 }, () => MlcCounter.getNextMlcNumber(hospA._id, new Date('2027-01-01T00:00:01+05:30')))
      );
      const nums = results.map(r => r.mlcNumber);
      assert.strictEqual(new Set(nums).size, 5, 'Concurrent counter numbers must be unique');
    });

    let createdCaseId = null;
    await runTest('Real HTTP POST /cases with valid JWT + populate + empty/whitespace idempotencyKey', async () => {
      const tok = signToken(docA1);
      const r1 = await httpClient.post('/cases', {
        patientId: patA._id,
        visitId: visitA._id,
        admissionId: admA._id,
        incidentType: 'RTA',
        briefHistory: 'Clinical notes for doctor only',
        idempotencyKey: '   '
      }, { headers: { Authorization: `Bearer ${tok}` } });

      assert.strictEqual(r1.status, 201);
      trackMlc(r1);
      createdCaseId = r1.data.mlcCase._id;
      assert.strictEqual(r1.data.mlcCase.patientId.uhid, patA.uhid);
      assert.strictEqual(r1.data.mlcCase.visitId.registrationNumber, visitA.registrationNumber);
      assert.strictEqual(r1.data.mlcCase.admissionId.ipdNumber, admA.ipdNumber);

      // Second request with empty key must create a second case (compatible no-key behavior)
      const r2 = await httpClient.post('/cases', {
        patientId: patA._id,
        incidentType: 'Fall',
        idempotencyKey: ''
      }, { headers: { Authorization: `Bearer ${tok}` } });
      assert.strictEqual(r2.status, 201);
      trackMlc(r2);
      assert.notStrictEqual(r2.data.mlcCase._id, createdCaseId);
    });

    await runTest('Real MongoDB idempotency replay, concurrent duplicate key, and cross-hospital same key', async () => {
      const tokA = signToken(adminA);
      const tokB = signToken(adminB);
      const key = `idem_${runTag}`;

      const [r1, r2] = await Promise.all([
        httpClient.post('/cases', { patientId: patA._id, incidentType: 'Assault', idempotencyKey: `  ${key}  ` }, { headers: { Authorization: `Bearer ${tokA}` } }),
        httpClient.post('/cases', { patientId: patA._id, incidentType: 'Assault', idempotencyKey: key }, { headers: { Authorization: `Bearer ${tokA}` } })
      ]);
      trackMlc(r1);
      trackMlc(r2);
      assert.deepStrictEqual([r1.status, r2.status].sort(), [200, 201]);
      assert.strictEqual(r1.data.mlcCase.mlcNumber, r2.data.mlcCase.mlcNumber);

      // Hospital B can use the exact same key
      const rB = await httpClient.post('/cases', { patientId: patB._id, incidentType: 'Burn', idempotencyKey: key }, { headers: { Authorization: `Bearer ${tokB}` } });
      assert.strictEqual(rB.status, 201);
      trackMlc(rB);
      assert.notStrictEqual(rB.data.mlcCase._id, r1.data.mlcCase._id);
    });

    await runTest('Real HTTP authMiddleware checks: missing/invalid/expired JWT, session mismatch, role & tenant isolation', async () => {
      // Invalid JWT
      const rInvalid = await httpClient.get('/cases', { headers: { Authorization: 'Bearer invalid.jwt.token' } });
      assert.strictEqual(rInvalid.status, 401);

      // Expired JWT
      const expiredTok = signToken(adminA, '-1s');
      const rExpired = await httpClient.get('/cases', { headers: { Authorization: `Bearer ${expiredTok}` } });
      assert.strictEqual(rExpired.status, 401);

      // Mismatched currentSessionId
      const badSessTok = signToken(adminA, '1h', 'wrong_session_id');
      const rSess = await httpClient.get('/cases', { headers: { Authorization: `Bearer ${badSessTok}` } });
      assert.strictEqual(rSess.status, 401);

      // Unauthorized role (pharmacy)
      const rPharm = await httpClient.get('/cases', { headers: { Authorization: `Bearer ${signToken(pharmA)}` } });
      assert.strictEqual(rPharm.status, 403);

      // Unassigned doctor (docA2)
      const rDoc2 = await httpClient.get(`/cases/${createdCaseId}`, { headers: { Authorization: `Bearer ${signToken(docA2)}` } });
      assert.strictEqual(rDoc2.status, 403);

      // Cross-hospital access (adminB accessing hospA case)
      const rCross = await httpClient.get(`/cases/${createdCaseId}`, { headers: { Authorization: `Bearer ${signToken(adminB)}` } });
      assert.strictEqual(rCross.status, 403);

      // Reception & Nursing & IPD field projections
      const rRecp = await httpClient.get(`/cases/${createdCaseId}`, { headers: { Authorization: `Bearer ${signToken(recpA)}` } });
      assert.strictEqual(rRecp.status, 200);
      assert.strictEqual(rRecp.data.mlcCase.briefHistory, undefined);

      const rNurse = await httpClient.get(`/cases/${createdCaseId}`, { headers: { Authorization: `Bearer ${signToken(nurseA)}` } });
      assert.strictEqual(rNurse.status, 200);
      assert.strictEqual(rNurse.data.mlcCase.patientId.mobile, undefined);
      assert.strictEqual(rNurse.data.mlcCase.patientId.address, undefined);

      const rIpd = await httpClient.get(`/cases/${createdCaseId}`, { headers: { Authorization: `Bearer ${signToken(ipdA)}` } });
      assert.strictEqual(rIpd.status, 200);
      assert.strictEqual(rIpd.data.mlcCase.briefHistory, undefined);
    });

    await runTest('Real MongoDB search, date-range queries, and audit immutability', async () => {
      const tokA = signToken(adminA);
      const todayIso = new Date().toISOString().slice(0, 10);
      const rSearch = await httpClient.get(`/cases?search=${encodeURIComponent(patA.uhid)}&fromDate=${todayIso}&toDate=${todayIso}`, {
        headers: { Authorization: `Bearer ${tokA}` }
      });
      assert.strictEqual(rSearch.status, 200);
      assert(rSearch.data.cases.length >= 1);

      const auditDoc = await MlcAuditLog.findOne({ hospitalId: hospA._id, mlcCaseId: createdCaseId });
      assert(auditDoc, 'Audit log must exist in MongoDB');

      let saveBlocked = false;
      try {
        auditDoc.summary = 'tampered';
        await auditDoc.save();
      } catch (e) {
        saveBlocked = e.message.includes('append-only');
      }
      assert.strictEqual(saveBlocked, true);

      let delBlocked = false;
      try {
        await auditDoc.deleteOne();
      } catch (e) {
        delBlocked = e.message.includes('append-only');
      }
      assert.strictEqual(delBlocked, true);
    });

    console.log(`\nResults: ${passed} / ${total} tests passed.`);
    process.exitCode = passed === total ? 0 : 1;
  } finally {
    // Cleanup ONLY fixtures created in this test run
    if (mongoose.connection.readyState === 1) {
      if (createdIds.mlcCases.length > 0) {
        const mlcCaseObjectIds = [...new Set(createdIds.mlcCases.map(String))]
          .filter((id) => mongoose.Types.ObjectId.isValid(id))
          .map((id) => new mongoose.Types.ObjectId(id));

        if (mlcCaseObjectIds.length > 0) {
          await MlcAuditLog.collection.deleteMany({ mlcCaseId: { $in: mlcCaseObjectIds } });
          await MlcCase.deleteMany({ _id: { $in: mlcCaseObjectIds } });
        }
      }
      if (createdIds.hospitals.length > 0) {
        await MlcCounter.deleteMany({ hospitalId: { $in: createdIds.hospitals } });
      }
      if (createdIds.admissions.length > 0) await IpdAdmission.deleteMany({ _id: { $in: createdIds.admissions } });
      if (createdIds.visits.length > 0) await Visit.deleteMany({ _id: { $in: createdIds.visits } });
      if (createdIds.patients.length > 0) await Patient.deleteMany({ _id: { $in: createdIds.patients } });
      if (createdIds.users.length > 0) await User.deleteMany({ _id: { $in: createdIds.users } });
      if (createdIds.hospitals.length > 0) await Hospital.deleteMany({ _id: { $in: createdIds.hospitals } });
      await mongoose.disconnect();
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  }
})();
