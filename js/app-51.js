/* iDIRECTOR plan scheduler (Maya/Owen): JS mirror of
   idirector/plan_scheduler.py -- same contract, same named errors,
   same return fields, deterministic and pure. It decides what runs
   in a wave and whether a returned artifact is the planned file;
   it never calls a brain, touches storage/DOM, or dispatches.
   Loading this file changes no existing dispatch behavior: it only
   publishes window.iDirectorPlanScheduler (module.exports in Node).
   Rules, exactly as the Python organ:
   - A file is ready only when every depends_on path is accepted.
   - At most one task per owner seat per wave (plan order wins; the
     rest are deferred to a later wave, never dropped).
   - A task out of attempts is exhausted: named, never silently
     re-dispatched, and its dependents stay waiting.
   - Call budget is reserved worst-case before a wave runs: an
     author call plus a verifier call per task (CALLS_PER_TASK).
   - Per-wave shared-state keys are <plan_id>:wave-<n>:<member> and
     the wave's state file is <base>.wave<n>.
   - An accepted artifact must deliver exactly the planned path, in
     the planned kind: text (whole or a complete contiguous
     text_part set), or a blob_ref naming the planned ref.
   - Aggregation is complete only when every planned file and asset
     is accepted, there are no conflicts, and every planned owner
     and verifier actually contributed. proseApproved is 0. */
(function () {
  'use strict';
  var CALLS_PER_TASK = 2; /* author + verifier, reserved worst-case */

  function isRecord(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v);
  }
  function isInt(v) { return typeof v === 'number' && Number.isInteger(v); }
  /* Python repr() for the values named in error strings, so a JS
     error reads byte-for-byte like the Python one. */
  function pyRepr(v) {
    if (v === null || v === undefined) return 'None';
    if (v === true) return 'True';
    if (v === false) return 'False';
    if (typeof v === 'string') {
      var q = v.indexOf("'") !== -1 && v.indexOf('"') === -1 ? '"' : "'";
      var out = v.replace(/\\/g, '\\\\').replace(/\n/g, '\\n')
        .replace(/\r/g, '\\r').replace(/\t/g, '\\t');
      if (q === "'") out = out.replace(/'/g, "\\'");
      return q + out + q;
    }
    return String(v);
  }
  function toSet(iterable) {
    var s = new Set();
    if (iterable == null) return s;
    iterable.forEach(function (v) { s.add(v); });
    return s;
  }
  function lookup(map, key) {
    if (map == null) return undefined;
    if (typeof Map !== 'undefined' && map instanceof Map) return map.get(key);
    return map[key];
  }
  function has(map, key) {
    if (map == null) return false;
    if (typeof Map !== 'undefined' && map instanceof Map) return map.has(key);
    return Object.prototype.hasOwnProperty.call(map, key);
  }
  function required(record, field) {
    if (!isRecord(record) || record[field] === undefined) {
      throw new Error(field + ' required');
    }
    return record[field];
  }

  /* ---- UTF-8 + synchronous SHA-256 (Python hashlib parity) ---- */
  function utf8Bytes(text) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(text);
    var bin = unescape(encodeURIComponent(text));
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  var SHA_K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  function sha256Hex(bytes) {
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
             0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var len = bytes.length;
    var total = (((len + 9 + 63) >> 6) << 6);
    var msg = new Uint8Array(total);
    msg.set(bytes);
    msg[len] = 0x80;
    var view = new DataView(msg.buffer);
    view.setUint32(total - 4, (len << 3) >>> 0);
    view.setUint32(total - 8, Math.floor(len / 0x20000000));
    var w = new Uint32Array(64);
    function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }
    for (var block = 0; block < total; block += 64) {
      var t;
      for (t = 0; t < 16; t++) w[t] = view.getUint32(block + t * 4);
      for (t = 16; t < 64; t++) {
        var s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
        var s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3];
      var e = H[4], f = H[5], g = H[6], h = H[7];
      for (t = 0; t < 64; t++) {
        var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        var ch = (e & f) ^ (~e & g);
        var temp1 = (h + S1 + ch + SHA_K[t] + w[t]) >>> 0;
        var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var temp2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + temp1) >>> 0;
        d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0;
      H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0;
      H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    return H.map(function (x) {
      return ('00000000' + x.toString(16)).slice(-8);
    }).join('');
  }

  /* ---- per-wave keys ---- */
  function checkWave(wave) {
    if (!isInt(wave) || wave < 1) {
      throw new Error('wave must be a positive int, got ' + pyRepr(wave));
    }
  }
  function planStateKey(planId, wave, member) {
    if (typeof planId !== 'string' || !planId.trim()) {
      throw new Error('plan_id required for a per-wave state key');
    }
    checkWave(wave);
    if (typeof member !== 'string' || !member.trim() || member.indexOf(':') !== -1) {
      throw new Error('member must be a plain seat name, got ' + pyRepr(member));
    }
    return planId.trim() + ':wave-' + wave + ':' + member.trim();
  }
  function waveSharedStatePath(basePath, wave) {
    if (typeof basePath !== 'string' || !basePath.trim()) {
      throw new Error('base shared-state path required');
    }
    checkWave(wave);
    return basePath + '.wave' + wave;
  }

  /* ---- wave selection: deps-accepted, one task per owner ---- */
  function selectWave(files, acceptedPaths, options) {
    options = options || {};
    var attempts = options.attempts || {};
    var maxAttempts = options.maxAttempts !== undefined ? options.maxAttempts
      : (options.max_attempts !== undefined ? options.max_attempts : 3);
    var blockedPaths = options.blockedPaths !== undefined ? options.blockedPaths
      : (options.blocked_paths || []);
    var accepted = toSet(acceptedPaths);
    var blocked = toSet(blockedPaths);
    if (!isInt(maxAttempts) || maxAttempts < 1) {
      throw new Error('max_attempts must be a positive int');
    }
    var selected = [], deferred = [], exhausted = [], waiting = [];
    var ownersInWave = new Set();
    (files || []).forEach(function (planned) {
      var path = required(planned, 'path');
      if (accepted.has(path)) return;
      if ((lookup(attempts, path) || 0) >= maxAttempts) {
        exhausted.push(path);
        return;
      }
      var deps = planned.depends_on !== undefined ? (planned.depends_on || [])
        : (planned.dependsOn || []);
      if (blocked.has(path) || deps.some(function (d) { return !accepted.has(d); })) {
        waiting.push(path);
        return;
      }
      var owner = required(planned, 'owner');
      if (ownersInWave.has(owner)) {
        deferred.push(path);
        return;
      }
      ownersInWave.add(owner);
      selected.push(planned);
    });
    return { selected: selected, deferred: deferred,
             exhausted: exhausted, waiting: waiting };
  }

  /* ---- budget: worst-case reservation, plan-order trim ---- */
  function affordableWave(selected, callsUsed, maxCalls, options) {
    options = options || {};
    var callsPerTask = options.callsPerTask !== undefined ? options.callsPerTask
      : (options.calls_per_task !== undefined ? options.calls_per_task : CALLS_PER_TASK);
    if (typeof callsUsed !== 'number' || typeof maxCalls !== 'number' ||
        typeof callsPerTask !== 'number' || !isFinite(callsUsed) ||
        !isFinite(maxCalls) || !isFinite(callsPerTask) ||
        callsUsed < 0 || maxCalls < 1 || callsPerTask < 1) {
      throw new Error('calls_used >= 0, max_calls >= 1, calls_per_task >= 1 required');
    }
    selected = selected || [];
    var remaining = maxCalls - callsUsed;
    var keep = Math.max(0, Math.floor(remaining / callsPerTask));
    var kept = selected.slice(0, keep);
    return {
      kept: kept,
      dropped: selected.slice(keep).map(function (f) { return f.path; }),
      reserved_calls: kept.length * callsPerTask,
      remaining_calls: remaining
    };
  }

  /* ---- ownership: exactly the planned path, in the planned kind ---- */
  function summarizeText(plannedPath, records) {
    var parts = records.filter(function (r) { return r.kind === 'text_part'; });
    var whole = records.filter(function (r) { return r.kind !== 'text_part'; });
    if (parts.length && whole.length) {
      return { errors: ['plan_kind_mixed:' + plannedPath +
        ' text and text_part records for one planned file'] };
    }
    if (whole.length) {
      if (whole.length !== 1) {
        return { errors: ['plan_file_duplicate:' + plannedPath] };
      }
      var content = whole[0].content;
      if (typeof content !== 'string' || !content) {
        return { errors: ['plan_file_content_missing:' + plannedPath] };
      }
      var data = utf8Bytes(content);
      return { errors: [], sha256: sha256Hex(data), bytes: data.length, kind: 'text' };
    }
    /* text_part set: contiguous 0..count-1, exactly one final, one count. */
    var errors = [], byIndex = {}, counts = new Set(), finals = 0;
    parts.forEach(function (rec) {
      var part = isRecord(rec.part) ? rec.part : {};
      var index = part.index, count = part.count, final = part.final;
      if (!isInt(index) || !isInt(count) || count < 1 ||
          !(index >= 0 && index < count) || typeof rec.content !== 'string') {
        errors.push('text_part_invalid:' + plannedPath);
        return;
      }
      counts.add(count);
      if (final === true) finals += 1;
      var prior = byIndex[index];
      if (prior && prior.content !== rec.content) {
        errors.push('text_part_duplicate_conflict:' + plannedPath + ':' + index);
      }
      byIndex[index] = rec;
    });
    if (errors.length) return { errors: errors };
    if (counts.size !== 1) {
      return { errors: ['text_part_count_mismatch:' + plannedPath] };
    }
    var count = counts.values().next().value;
    var indices = Object.keys(byIndex).map(Number).sort(function (x, y) { return x - y; });
    var contiguous = indices.length === count &&
      indices.every(function (v, i) { return v === i; });
    var last = byIndex[count - 1];
    if (!contiguous || finals !== 1 || !last ||
        !isRecord(last.part) || last.part.final !== true) {
      return { errors: ['text_part_incomplete:' + plannedPath + ' ' +
        indices.length + '/' + count + ' parts'] };
    }
    var joined = '';
    for (var i = 0; i < count; i++) joined += byIndex[i].content;
    var bytes = utf8Bytes(joined);
    return { errors: [], sha256: sha256Hex(bytes), bytes: bytes.length,
             kind: 'text', parts: count };
  }

  function summarizePlanFiles(planned, artifactFiles) {
    var path = required(planned, 'path');
    var kind = planned.kind || ('source' in planned ? 'asset' : 'text');
    var records = (artifactFiles || []).filter(isRecord);
    var errors = [];
    records.forEach(function (rec) {
      if (rec.path !== path) {
        errors.push('plan_path_unplanned:' + pyRepr(rec.path) +
          ' (seat owns only ' + path + ')');
      }
    });
    var mine = records.filter(function (r) { return r.path === path; });
    if (!mine.length) {
      errors.push('plan_file_missing:' + path);
      return { errors: errors };
    }
    if (errors.length) return { errors: errors };
    if (kind === 'text') {
      var binary = mine.some(function (r) {
        return r.kind === 'blob_ref' || r.kind === 'blob_b64' ||
          r.encoding === 'base64';
      });
      if (binary) {
        return { errors: ['plan_kind_mismatch:' + path +
          ' planned text, delivered binary/blob'] };
      }
      return summarizeText(path, mine);
    }
    /* blob / pinned file or asset: reference only, planned ref exact. */
    if (mine.length !== 1 || mine[0].kind !== 'blob_ref') {
      return { errors: ['plan_kind_mismatch:' + path + ' planned ' + kind +
        ', deliver one blob_ref record, never bytes'] };
    }
    var blob = isRecord(mine[0].blob) ? mine[0].blob : {};
    var plannedRef = planned.ref;
    if (plannedRef && blob.ref !== plannedRef) {
      return { errors: ['plan_blob_ref_mismatch:' + path + ' planned ref ' +
        pyRepr(plannedRef) + ', delivered ' + pyRepr(blob.ref)] };
    }
    var sha = blob.sha256, size = blob.bytes;
    if (typeof sha !== 'string' || sha.length !== 64 ||
        !isInt(size) || size <= 0) {
      return { errors: ['plan_blob_ref_invalid:' + path] };
    }
    return { errors: [], sha256: sha, bytes: size, kind: kind };
  }

  /* ---- aggregation: all accepted, 0 conflicts, all contributed ---- */
  function planAggregation(plan, acceptedRecords, conflicts) {
    plan = plan || {};
    var planned = (plan.files || []).concat(plan.assets || []);
    var plannedPaths = planned.map(function (p) { return required(p, 'path'); });
    var accepted = plannedPaths.filter(function (p) { return has(acceptedRecords, p); });
    var missing = plannedPaths.filter(function (p) { return !has(acceptedRecords, p); });
    var ownersPlanned = new Set(planned.map(function (p) { return required(p, 'owner'); }));
    var verifiersPlanned = new Set(planned.map(function (p) { return required(p, 'verifier'); }));
    var ownersDone = new Set(), verifiersDone = new Set();
    accepted.forEach(function (p) {
      var rec = lookup(acceptedRecords, p) || {};
      if (rec.owner) ownersDone.add(rec.owner);
      if (rec.verifier) verifiersDone.add(rec.verifier);
    });
    conflicts = (conflicts || []).slice();
    function sameSet(a, b) {
      return a.size === b.size && Array.from(a).every(function (v) { return b.has(v); });
    }
    function sortedDiff(a, b) {
      return Array.from(a).filter(function (v) { return !b.has(v); }).sort();
    }
    var complete = !!plannedPaths.length && !missing.length && !conflicts.length &&
      sameSet(ownersDone, ownersPlanned) &&
      sameSet(verifiersDone, verifiersPlanned);
    return {
      plan_id: plan.plan_id !== undefined ? plan.plan_id : null,
      accepted_count: accepted.length,
      rejected_count: missing.length,
      total: plannedPaths.length,
      accepted_fraction: accepted.length + '/' + plannedPaths.length,
      complete: complete,
      missing_paths: missing,
      conflicts: conflicts,
      owners_contributed: Array.from(ownersDone).sort(),
      owners_missing: sortedDiff(ownersPlanned, ownersDone),
      verifiers_contributed: Array.from(verifiersDone).sort(),
      verifiers_missing: sortedDiff(verifiersPlanned, verifiersDone),
      proseApproved: 0
    };
  }

  var api = {
    CALLS_PER_TASK: CALLS_PER_TASK,
    planStateKey: planStateKey,
    waveSharedStatePath: waveSharedStatePath,
    selectWave: selectWave,
    affordableWave: affordableWave,
    summarizePlanFiles: summarizePlanFiles,
    planAggregation: planAggregation,
    /* snake_case aliases: the Python names, for cross-shell callers */
    plan_state_key: planStateKey,
    wave_shared_state_path: waveSharedStatePath,
    select_wave: selectWave,
    affordable_wave: affordableWave,
    summarize_plan_files: summarizePlanFiles,
    plan_aggregation: planAggregation
  };
  var root = typeof window !== 'undefined' ? window
    : (typeof globalThis !== 'undefined' ? globalThis : this);
  root.iDirectorPlanScheduler = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
