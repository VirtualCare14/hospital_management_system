/**
 * testMlcPhase2_1.js
 * Phase 2.1 Security & Reliability Hardening Verification Suite
 * Isolated in-memory test harness — zero impact on UAT or production DB.
 */

const assert = require('assert');
const mongoose = require('mongoose');

const MlcCase = require('../models/MlcCase');
const MlcCounter = require('../models/MlcCounter');
const MlcAuditLog = require('../models/MlcAuditLog');
const Patient = require('../models/Patient');
const Visit = require('../models/Visit');
const IpdAdmission = require('../models/IpdAdmission');
const User = require('../models/User');
const mlcRoutes = require('../routes/mlcRoutes');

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

const store = {
  patients: [],
  visits: [],
  admissions: [],
  users: [],
  counters: [],
  mlcCases: [],
  auditLogs: []
};

const hospA = new mongoose.Types.ObjectId();
const hospB = new mongoose.Types.ObjectId();

const users = {
  adminA: { _id: new mongoose.Types.ObjectId(), hospitalId: hospA, username: 'admin_a', role: 'admin', isActive: true },
  ipdA: { _id: new mongoose.Types.ObjectId(), hospitalId: hospA, username: 'ipd_a', role: 'ipd', isActive: true },
  doctorA: { _id: new mongoose.Types.ObjectId(), hospitalId: hospA, username: 'doc_a', doctorName: 'Dr. Arjun', role: 'doctor', isActive: true },
  nursingA: { _id: new mongoose.Types.ObjectId(), hospitalId: hospA, username: 'nurse_a', role: 'nursing', isActive: true },
  adminB: { _id: new mongoose.Types.ObjectId(), hospitalId: hospB, username: 'admin_b', role: 'admin', isActive: true }
};
store.users.push(...Object.values(users));

const patientA = {
  _id: new mongoose.Types.ObjectId(),
  hospitalId: hospA,
  uhid: 'UHID-A001',
  patientName: 'Ramesh Kumar',
  mobile: '9876543210',
  gender: 'Male',
  dob: new Date('1990-05-10'),
  address: '123 Sensitive Street, Gurugram'
};
const patientB = {
  _id: new mongoose.Types.ObjectId(),
  hospitalId: hospB,
  uhid: 'UHID-B001',
  patientName: 'Suresh Verma',
  mobile: '9123456789',
  gender: 'Male',
  dob: new Date('1988-01-15'),
  address: '456 B Street'
};
store.patients.push(patientA, patientB);

const activeAdmissionA = {
  _id: new mongoose.Types.ObjectId(),
  hospitalId: hospA,
  patientId: patientA._id,
  ipdNumber: 'IPD-A-001',
  pidNumber: 'PID-A-001',
  status: 'Admitted',
  admissionDate: new Date('2026-12-15')
};
const dischargedAdmissionA = {
  _id: new mongoose.Types.ObjectId(),
  hospitalId: hospA,
  patientId: patientA._id,
  ipdNumber: 'IPD-A-002',
  pidNumber: 'PID-A-002',
  status: 'Discharged',
  admissionDate: new Date('2026-12-10')
};
store.admissions.push(activeAdmissionA, dischargedAdmissionA);

const eqId = (a, b) => String(a) === String(b);
const matchQuery = (doc, query) => {
  for (const [k, v] of Object.entries(query || {})) {
    if (k === '$or') {
      if (!v.some(sub => matchQuery(doc, sub))) return false;
      continue;
    }
    if (k === '$and') {
      if (!v.every(sub => matchQuery(doc, sub))) return false;
      continue;
    }
    if (v && typeof v === 'object' && !(v instanceof mongoose.Types.ObjectId) && !(v instanceof Date)) {
      if (v.$ne !== undefined) {
        if (v.$ne === null ? doc[k] == null : eqId(doc[k], v.$ne)) return false;
      }
      if (v.$in !== undefined) {
        if (!v.$in.some(item => eqId(doc[k], item))) return false;
      }
      if (v.$regex !== undefined) {
        const re = new RegExp(v.$regex, v.$options || '');
        if (!re.test(String(doc[k] || ''))) return false;
      }
    } else {
      if (!eqId(doc[k], v)) return false;
    }
  }
  return true;
};

const makeChainable = (resultOrArr, isArray = false) => {
  const obj = {
    _val: resultOrArr,
    select() { return this; },
    populate(field) {
      const pop = (item) => {
        if (!item) return item;
        const copy = typeof item.toObject === 'function' ? item.toObject() : { ...item };
        if (field === 'patientId' && copy.patientId) {
          copy.patientId = store.patients.find(p => eqId(p._id, copy.patientId)) || copy.patientId;
        }
        if (field === 'visitId' && copy.visitId) {
          copy.visitId = store.visits.find(v => eqId(v._id, copy.visitId)) || copy.visitId;
        }
        if (field === 'admissionId' && copy.admissionId) {
          copy.admissionId = store.admissions.find(a => eqId(a._id, copy.admissionId)) || copy.admissionId;
        }
        if ((field === 'examiningDoctorId' || field === 'createdBy' || field === 'updatedBy') && copy[field]) {
          copy[field] = store.users.find(u => eqId(u._id, copy[field])) || copy[field];
        }
        return copy;
      };
      this._val = isArray ? this._val.map(pop) : pop(this._val);
      return this;
    },
    sort() { return this; },
    skip(n) { if (isArray) this._val = this._val.slice(n); return this; },
    limit(n) { if (isArray) this._val = this._val.slice(0, n); return this; },
    lean() { return Promise.resolve(this._val); },
    then(resolve, reject) { return Promise.resolve(this._val).then(resolve, reject); }
  };
  return obj;
};

Patient.findOne = (q) => makeChainable(store.patients.find(d => matchQuery(d, q)) || null);
Patient.exists = async (q) => store.patients.some(d => matchQuery(d, q)) ? { _id: true } : null;
Patient.find = (q) => makeChainable(store.patients.filter(d => matchQuery(d, q)), true);

Visit.findOne = (q) => makeChainable(store.visits.find(d => matchQuery(d, q)) || null);
Visit.exists = async (q) => store.visits.some(d => matchQuery(d, q)) ? { _id: true } : null;

IpdAdmission.findOne = (q) => makeChainable(store.admissions.find(d => matchQuery(d, q)) || null);
IpdAdmission.find = (q) => makeChainable(store.admissions.filter(d => matchQuery(d, q)), true);
IpdAdmission.exists = async (q) => store.admissions.some(d => matchQuery(d, q)) ? { _id: true } : null;

User.findOne = (q) => makeChainable(store.users.find(d => matchQuery(d, q)) || null);

const defaultFindOneAndUpdate = async (filter, update) => {
  let c = store.counters.find(x => eqId(x.hospitalId, filter.hospitalId) && x.year === filter.year);
  if (!c) {
    c = { _id: new mongoose.Types.ObjectId(), hospitalId: filter.hospitalId, year: filter.year, prefix: 'MLC', sequence: 0 };
    store.counters.push(c);
  }
  c.sequence += (update.$inc?.sequence || 1);
  return { ...c };
};
MlcCounter.findOneAndUpdate = defaultFindOneAndUpdate;

MlcCase.prototype.save = async function () {
  const err = this.validateSync();
  if (err) throw err;
  const plain = this.toObject();
  const existingIdx = store.mlcCases.findIndex(x => eqId(x._id, plain._id));
  if (existingIdx >= 0) {
    store.mlcCases[existingIdx] = plain;
  } else {
    if (store.mlcCases.some(x => eqId(x.hospitalId, plain.hospitalId) && x.mlcNumber === plain.mlcNumber)) {
      const dupErr = new Error('Duplicate mlcNumber');
      dupErr.code = 11000;
      throw dupErr;
    }
    if (plain.idempotencyKey && store.mlcCases.some(x => eqId(x.hospitalId, plain.hospitalId) && x.idempotencyKey === plain.idempotencyKey)) {
      const dupKeyErr = new Error('Duplicate idempotencyKey');
      dupKeyErr.code = 11000;
      throw dupKeyErr;
    }
    plain.createdAt = new Date();
    plain.updatedAt = new Date();
    store.mlcCases.push(plain);
  }
  return this;
};

MlcCase.findOne = (q) => {
  const found = store.mlcCases.find(d => matchQuery(d, q));
  if (!found) return makeChainable(null);
  const doc = new MlcCase(found);
  doc.isNew = false;
  return makeChainable(doc);
};
MlcCase.findById = (id) => MlcCase.findOne({ _id: id });
MlcCase.exists = async (q) => store.mlcCases.some(d => matchQuery(d, q)) ? { _id: true } : null;
MlcCase.countDocuments = async (q) => store.mlcCases.filter(d => matchQuery(d, q)).length;
MlcCase.find = (q) => makeChainable(store.mlcCases.filter(d => matchQuery(d, q)), true);

MlcAuditLog.create = async (doc) => {
  const inst = new MlcAuditLog(doc);
  const err = inst.validateSync();
  if (err) throw err;
  store.auditLogs.push(inst.toObject());
  return inst;
};
MlcAuditLog.find = (q) => makeChainable(store.auditLogs.filter(d => matchQuery(d, q)), true);

async function invokeRoute(method, routePath, { user, body = {}, params = {}, query = {}, headers = {} }) {
  const layer = mlcRoutes.stack.find(
    l => l.route && l.route.path === routePath && l.route.methods[method.toLowerCase()]
  );
  if (!layer) throw new Error(`Route not found: ${method} ${routePath}`);

  const normalizedHeaders = { 'user-agent': 'MlcHardeningTest/1.0', ...headers };
  const req = {
    method: method.toUpperCase(),
    originalUrl: `/api/mlc${routePath}`,
    user,
    body,
    params,
    query,
    ip: '127.0.0.1',
    headers: normalizedHeaders,
    header(name) { return normalizedHeaders[name.toLowerCase()]; }
  };

  let statusCode = 200;
  let jsonBody = null;
  let ended = false;

  const res = {
    status(code) { statusCode = code; return this; },
    json(data) { jsonBody = data; ended = true; return this; }
  };

  const handlers = layer.route.stack.slice(1).map(s => s.handle);
  for (const h of handlers) {
    if (ended) break;
    let nextCalled = false;
    await h(req, res, (err) => {
      if (err) throw err;
      nextCalled = true;
    });
    if (!nextCalled && !ended) break;
  }

  return { status: statusCode, data: jsonBody };
}

(async () => {
  console.log('======================================================================');
  console.log('   MEDORA 360 HMS - PHASE 2.1 SECURITY & RELIABILITY HARDENING TESTS  ');
  console.log('======================================================================\n');

  // Setup cases: one active admission, one discharged admission, one no admission
  const activeRes = await invokeRoute('POST', '/cases', {
    user: users.doctorA,
    body: {
      patientId: patientA._id.toString(),
      admissionId: activeAdmissionA._id.toString(),
      incidentType: 'RTA',
      briefHistory: 'CONFIDENTIAL CLINICAL EXAMINATION HISTORY'
    }
  });
  const activeCaseId = activeRes.data.mlcCase._id.toString();

  const dischargedRes = await invokeRoute('POST', '/cases', {
    user: users.doctorA,
    body: {
      patientId: patientA._id.toString(),
      admissionId: dischargedAdmissionA._id.toString(),
      incidentType: 'Assault',
      briefHistory: 'DISCHARGED CLINICAL HISTORY'
    }
  });
  const dischargedCaseId = dischargedRes.data.mlcCase._id.toString();

  const noAdmRes = await invokeRoute('POST', '/cases', {
    user: users.doctorA,
    body: {
      patientId: patientA._id.toString(),
      incidentType: 'Fall',
      briefHistory: 'OUTPATIENT CLINICAL HISTORY'
    }
  });
  const noAdmCaseId = noAdmRes.data.mlcCase._id.toString();

  await runTest('1. IPD cannot receive briefHistory in GET list or detail', async () => {
    const listRes = await invokeRoute('GET', '/cases', { user: users.ipdA });
    assert.strictEqual(listRes.status, 200);
    assert(listRes.data.cases.length >= 1);
    listRes.data.cases.forEach(c => {
      assert.strictEqual(c.briefHistory, undefined, 'IPD must not receive briefHistory in list');
    });

    const detailRes = await invokeRoute('GET', '/cases/:id', { user: users.ipdA, params: { id: activeCaseId } });
    assert.strictEqual(detailRes.status, 200);
    assert.strictEqual(detailRes.data.mlcCase.briefHistory, undefined, 'IPD must not receive briefHistory in detail');
  });

  await runTest('2. Nursing cannot receive patient mobile or address (or briefHistory)', async () => {
    const listRes = await invokeRoute('GET', '/cases', { user: users.nursingA });
    assert.strictEqual(listRes.status, 200);
    assert.strictEqual(listRes.data.cases.length, 1);
    const c = listRes.data.cases[0];
    assert.strictEqual(c.patientId.mobile, undefined, 'Nursing must not receive patientId.mobile');
    assert.strictEqual(c.patientId.address, undefined, 'Nursing must not receive patientId.address');
    assert.strictEqual(c.briefHistory, undefined, 'Nursing must not receive briefHistory');

    const detailRes = await invokeRoute('GET', '/cases/:id', { user: users.nursingA, params: { id: activeCaseId } });
    assert.strictEqual(detailRes.status, 200);
    assert.strictEqual(detailRes.data.mlcCase.patientId.mobile, undefined);
    assert.strictEqual(detailRes.data.mlcCase.patientId.address, undefined);
  });

  await runTest('3. Nursing access scope is restricted to active (non-discharged) admitted cases only', async () => {
    const listRes = await invokeRoute('GET', '/cases', { user: users.nursingA });
    const ids = listRes.data.cases.map(c => String(c._id));
    assert(ids.includes(activeCaseId), 'Active admitted case should be visible to nursing');
    assert(!ids.includes(dischargedCaseId), 'Discharged admission case must NOT be visible to nursing');
    assert(!ids.includes(noAdmCaseId), 'Non-admitted case must NOT be visible to nursing');

    const rDischarged = await invokeRoute('GET', '/cases/:id', { user: users.nursingA, params: { id: dischargedCaseId } });
    assert.strictEqual(rDischarged.status, 403);

    const rNoAdm = await invokeRoute('GET', '/cases/:id', { user: users.nursingA, params: { id: noAdmCaseId } });
    assert.strictEqual(rNoAdm.status, 403);
  });

  await runTest('4. Audit document save() is blocked for existing documents (!this.isNew)', async () => {
    const existingAudit = new MlcAuditLog({
      hospitalId: hospA,
      mlcCaseId: activeCaseId,
      action: 'CREATE',
      actorId: users.adminA._id,
      actorName: 'admin_a',
      actorRole: 'admin'
    });
    existingAudit.isNew = false;

    let blocked = false;
    try {
      await existingAudit.save();
    } catch (e) {
      blocked = e.message.includes('append-only');
    }
    assert.strictEqual(blocked, true, 'Existing MlcAuditLog.save() must throw append-only error');
  });

  await runTest('5. Audit document deleteOne() is blocked (document middleware)', async () => {
    const existingAudit = new MlcAuditLog({
      hospitalId: hospA,
      mlcCaseId: activeCaseId,
      action: 'VIEW',
      actorId: users.adminA._id,
      actorName: 'admin_a',
      actorRole: 'admin'
    });
    existingAudit.isNew = false;

    let blocked = false;
    try {
      await existingAudit.deleteOne();
    } catch (e) {
      blocked = e.message.includes('append-only');
    }
    assert.strictEqual(blocked, true, 'MlcAuditLog document.deleteOne() must throw append-only error');
  });

  await runTest('6. Existing query-level audit protections still work (updateOne, deleteOne, findOneAndUpdate)', async () => {
    for (const op of [
      () => MlcAuditLog.updateOne({ _id: new mongoose.Types.ObjectId() }, { summary: 'tampered' }),
      () => MlcAuditLog.deleteOne({ _id: new mongoose.Types.ObjectId() }),
      () => MlcAuditLog.findOneAndUpdate({ _id: new mongoose.Types.ObjectId() }, { summary: 'tampered' })
    ]) {
      let blocked = false;
      try {
        await op();
      } catch (e) {
        blocked = e.message.includes('append-only');
      }
      assert.strictEqual(blocked, true, 'Query-level mutation should be blocked');
    }
  });

  await runTest('7. MLC year calculation around IST/UTC year boundary (Asia/Kolkata)', async () => {
    // 2026-12-31T18:29:59.000Z = 2026-12-31 23:59:59 IST -> 2026
    assert.strictEqual(MlcCounter.getIstYear(new Date('2026-12-31T18:29:59.000Z')), 2026);
    // 2026-12-31T18:30:01.000Z = 2027-01-01 00:00:01 IST -> 2027
    assert.strictEqual(MlcCounter.getIstYear(new Date('2026-12-31T18:30:01.000Z')), 2027);
  });

  await runTest('8. Counter duplicate-key (11000) retry happens at most once & propagates persistent errors', async () => {
    let calls = 0;
    MlcCounter.findOneAndUpdate = async (filter, update) => {
      calls++;
      if (calls === 1) {
        const dup = new Error('E11000 duplicate key');
        dup.code = 11000;
        throw dup;
      }
      return defaultFindOneAndUpdate(filter, update);
    };

    const res = await MlcCounter.getNextMlcNumber(hospA, new Date('2027-01-02T00:00:00.000Z'));
    assert.strictEqual(calls, 2);
    assert.strictEqual(res.mlcNumber, 'MLC/2027/0001');

    // Persistent 11000 should fail after 1 retry (2 total calls, not infinite)
    calls = 0;
    MlcCounter.findOneAndUpdate = async () => {
      calls++;
      const dup = new Error('E11000 persistent');
      dup.code = 11000;
      throw dup;
    };
    let threw = false;
    try {
      await MlcCounter.getNextMlcNumber(hospA, new Date('2027-01-02T00:00:00.000Z'));
    } catch (e) {
      threw = e.code === 11000;
    }
    assert.strictEqual(threw, true);
    assert.strictEqual(calls, 2, 'Retry must happen only once (2 total attempts)');

    // Non-11000 error must propagate immediately (1 attempt)
    calls = 0;
    MlcCounter.findOneAndUpdate = async () => {
      calls++;
      throw new Error('DB connection lost');
    };
    let netErr = false;
    try {
      await MlcCounter.getNextMlcNumber(hospA, new Date('2027-01-02T00:00:00.000Z'));
    } catch (e) {
      netErr = e.message === 'DB connection lost';
    }
    assert.strictEqual(netErr, true);
    assert.strictEqual(calls, 1);

    // Restore mock
    MlcCounter.findOneAndUpdate = defaultFindOneAndUpdate;
  });

  await runTest('9. Same hospital + same idempotencyKey returns existing MLC case without new MLC number', async () => {
    const key = 'idem-emergency-1001';
    const r1 = await invokeRoute('POST', '/cases', {
      user: users.ipdA,
      body: { patientId: patientA._id.toString(), incidentType: 'Burn', idempotencyKey: key }
    });
    assert.strictEqual(r1.status, 201);
    const seqBefore = store.counters.find(c => eqId(c.hospitalId, hospA) && c.year === 2026).sequence;

    const r2 = await invokeRoute('POST', '/cases', {
      user: users.ipdA,
      body: { patientId: patientA._id.toString(), incidentType: 'Burn', idempotencyKey: key }
    });
    assert.strictEqual(r2.status, 200);
    assert.strictEqual(r2.data.idempotentReplay, true);
    assert.strictEqual(r2.data.mlcCase.mlcNumber, r1.data.mlcCase.mlcNumber);
    assert.strictEqual(String(r2.data.mlcCase._id), String(r1.data.mlcCase._id));
    const seqAfter = store.counters.find(c => eqId(c.hospitalId, hospA) && c.year === 2026).sequence;
    assert.strictEqual(seqAfter, seqBefore, 'Replay must not increment MlcCounter');
  });

  await runTest('10. Different hospitals can use the same idempotencyKey independently', async () => {
    const sharedKey = 'shared-idem-key-999';
    const rA = await invokeRoute('POST', '/cases', {
      user: users.adminA,
      body: { patientId: patientA._id.toString(), incidentType: 'RTA', idempotencyKey: sharedKey }
    });
    const rB = await invokeRoute('POST', '/cases', {
      user: users.adminB,
      body: { patientId: patientB._id.toString(), incidentType: 'RTA', idempotencyKey: sharedKey }
    });
    assert.strictEqual(rA.status, 201);
    assert.strictEqual(rB.status, 201);
    assert.notStrictEqual(String(rA.data.mlcCase._id), String(rB.data.mlcCase._id));
  });

  await runTest('11. Concurrent requests with the same idempotencyKey do not create duplicate cases', async () => {
    const raceKey = 'race-idem-key-777';
    // Force initial findOne check to miss once to simulate true race condition hitting save() E11000
    const origFindOne = MlcCase.findOne;
    let firstMissDone = false;
    MlcCase.findOne = (q) => {
      if (q.idempotencyKey === raceKey && !firstMissDone) {
        // Let both concurrent requests see null before either saves
        return makeChainable(null);
      }
      return origFindOne(q);
    };

    const [c1, c2] = await Promise.all([
      invokeRoute('POST', '/cases', { user: users.adminA, body: { patientId: patientA._id.toString(), incidentType: 'Poisoning', idempotencyKey: raceKey } }),
      (async () => {
        // Slight microtask yield so save() #1 lands first and #2 hits E11000, then restore origFindOne for replay lookup
        await Promise.resolve();
        firstMissDone = true;
        MlcCase.findOne = origFindOne;
        return invokeRoute('POST', '/cases', { user: users.adminA, body: { patientId: patientA._id.toString(), incidentType: 'Poisoning', idempotencyKey: raceKey } });
      })()
    ]);

    MlcCase.findOne = origFindOne;
    const statuses = [c1.status, c2.status].sort();
    assert.deepStrictEqual(statuses, [200, 201]);
    assert.strictEqual(c1.data.mlcCase.mlcNumber, c2.data.mlcCase.mlcNumber);
    const matchingDocs = store.mlcCases.filter(x => eqId(x.hospitalId, hospA) && x.idempotencyKey === raceKey);
    assert.strictEqual(matchingDocs.length, 1);
  });

  await runTest('12. Existing no-idempotency-key behavior remains compatible (multiple cases for same patient allowed)', async () => {
    const r1 = await invokeRoute('POST', '/cases', {
      user: users.adminA,
      body: { patientId: patientA._id.toString(), incidentType: 'Industrial' }
    });
    const r2 = await invokeRoute('POST', '/cases', {
      user: users.adminA,
      body: { patientId: patientA._id.toString(), incidentType: 'Animal Bite' }
    });
    assert.strictEqual(r1.status, 201);
    assert.strictEqual(r2.status, 201);
    assert.notStrictEqual(r1.data.mlcCase.mlcNumber, r2.data.mlcCase.mlcNumber);
  });

  console.log(`\nResults: ${passed} / ${total} tests passed.`);
  process.exit(passed === total ? 0 : 1);
})();
