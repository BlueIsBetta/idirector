/* iDIRECTOR pipeline organs (Clara/Finn): text chunking, blob CAS
   registry, FileBytes assembly. Mirror of idirector/blobs.py -- same
   envelope, same caps, same named errors:
     text_part {path,kind:"text_part",part:{index,count,final},content}
               content <= 24,576 UTF-8 bytes, parts contiguous, one final.
     blob_ref  {path,kind:"blob_ref",blob:{sha256,bytes,media_type,
               source,ref}}  reference only, never inline bytes.
   Assembly internal type is FileBytes {path, bytes:Uint8Array}; text is
   encoded once at intake. ZIP/manifest/digest/sandbox operate on bytes
   (app-03 buildBundleZip/buildSandboxEntryHtml honour entry.bytes).
   CAS is keyed by sha256 (IndexedDB "blobs" store when available, else
   session memory labelled as such); identical bytes stored once.
   No buyer-visible surface: this file adds no UI, words, or stamps. */
(function () {
    'use strict';
    var TEXT_PART_MAX_BYTES = 24576;
    var BLOB_B64_MAX_BYTES = 262144;
    var BLOB_MAX_BYTES = 2 * 1024 * 1024;
    var BLOB_SOURCES = ['pinned', 'generated', 'vendored'];
    var MAGIC = {
        'image/png': [[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
        'image/jpeg': [[0xff, 0xd8]],
        'image/x-icon': [[0x00, 0x00, 0x01, 0x00]],
        'application/wasm': [[0x00, 0x61, 0x73, 0x6d]]
    };
    var EXT_MEDIA = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.ico': 'image/x-icon', '.wasm': 'application/wasm', '.svg': 'image/svg+xml' };
    var encoder = new TextEncoder();
    var decoder = new TextDecoder('utf-8', { fatal: true });

    function extOf(path) { var i = String(path).lastIndexOf('.'); return i === -1 ? '' : String(path).slice(i).toLowerCase(); }
    function mediaForPath(path) { return EXT_MEDIA[extOf(path)] || null; }
    function sniffMedia(bytes) {
        for (var media in MAGIC) {
            var magics = MAGIC[media];
            for (var m = 0; m < magics.length; m++) {
                var magic = magics[m], ok = bytes.length >= magic.length;
                for (var i = 0; ok && i < magic.length; i++) if (bytes[i] !== magic[i]) ok = false;
                if (ok) return media;
            }
        }
        var head = '';
        try { head = new TextDecoder().decode(bytes.subarray(0, 512)).replace(/^\s+/, '').toLowerCase(); } catch (e) { /* binary */ }
        if (head.indexOf('<svg') === 0 || (head.indexOf('<?xml') === 0 && head.indexOf('<svg') !== -1)) return 'image/svg+xml';
        return null;
    }
    function validateBlobBytes(path, bytes, mediaType) {
        var errors = [], ext = extOf(path);
        if (['.exe', '.dll', '.so', '.dylib'].indexOf(ext) !== -1) errors.push('blob_native_refused:' + path);
        if (!bytes || !bytes.length) errors.push('blob_empty:' + path);
        if (bytes && bytes.length > BLOB_MAX_BYTES) errors.push('blob_too_large:' + path);
        var declared = mediaType || mediaForPath(path);
        if (declared && MAGIC[declared] && sniffMedia(bytes) !== declared) errors.push('blob_magic_mismatch:' + path);
        if (declared === 'image/svg+xml' || ext === '.svg') {
            var text = new TextDecoder().decode(bytes).toLowerCase();
            if (text.indexOf('<script') !== -1 || /\bon\w+\s*=/.test(text) || /(?:href|xlink:href)\s*=\s*["']https?:\/\//.test(text)) errors.push('blob_svg_unsafe:' + path);
        }
        return errors;
    }
    function sha256Hex(bytes) {
        if (window.crypto && crypto.subtle && crypto.subtle.digest) {
            return crypto.subtle.digest('SHA-256', bytes).then(function (buf) {
                var arr = new Uint8Array(buf), out = '';
                for (var i = 0; i < arr.length; i++) { var h = arr[i].toString(16); out += (h.length < 2 ? '0' : '') + h; }
                return out;
            });
        }
        return Promise.reject(new Error('sha256_unavailable: WebCrypto required for blob verification'));
    }
    function base64OfBytes(bytes) {
        var bin = '', CH = 32768;
        for (var i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
        return btoa(bin);
    }
    function bytesOfBase64(b64) {
        var bin = atob(String(b64).trim()), out = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
        return out;
    }

    /* ---- text chunking (exact mirror of blobs.split/assemble) ---- */
    function splitTextParts(path, content, maxBytes) {
        maxBytes = maxBytes || TEXT_PART_MAX_BYTES;
        if (typeof content !== 'string') throw new Error('text_part content must be a string');
        if (maxBytes < 16) throw new Error('text_part max_bytes too small');
        var chunks = [], rest = content;
        while (rest) {
            var encoded = encoder.encode(rest);
            if (encoded.length <= maxBytes) { chunks.push(rest); break; }
            var cut = new TextDecoder('utf-8').decode(encoded.subarray(0, maxBytes));
            /* TextDecoder replaces a split code point with U+FFFD; drop it. */
            if (cut.charCodeAt(cut.length - 1) === 0xfffd) cut = cut.slice(0, -1);
            var nl = cut.lastIndexOf('\n');
            if (nl >= Math.floor(cut.length / 2)) cut = cut.slice(0, nl + 1);
            if (!cut) cut = rest.charAt(0);
            chunks.push(cut);
            rest = rest.slice(cut.length);
        }
        if (!chunks.length) chunks = [''];
        return chunks.map(function (chunk, i) {
            return { path: path, kind: 'text_part', part: { index: i, count: chunks.length, final: i === chunks.length - 1 }, content: chunk, bytes: encoder.encode(chunk).length };
        });
    }
    function validateTextPart(record) {
        if (!record || typeof record !== 'object') return ['text_part_invalid:not an object'];
        var path = record.path;
        if (typeof path !== 'string' || !path.trim()) return ['text_part_invalid:path'];
        var part = record.part;
        if (!part || typeof part !== 'object') return ['text_part_invalid:' + path + ':part'];
        if (!Number.isInteger(part.index) || part.index < 0) return ['text_part_invalid:' + path + ':index'];
        if (!Number.isInteger(part.count) || part.count < 1) return ['text_part_invalid:' + path + ':count'];
        if (part.index >= part.count) return ['text_part_invalid:' + path + ':index_out_of_range'];
        if (typeof part.final !== 'boolean' || part.final !== (part.index === part.count - 1)) return ['text_part_final_mismatch:' + path];
        if (typeof record.content !== 'string') return ['text_part_invalid:' + path + ':content'];
        var errors = [], size = encoder.encode(record.content).length;
        if (size > TEXT_PART_MAX_BYTES) errors.push('text_part_too_large:' + path + ':' + size + '>' + TEXT_PART_MAX_BYTES);
        if (record.bytes != null && record.bytes !== size) errors.push('text_part_bytes_mismatch:' + path);
        return errors;
    }
    function assembleTextParts(records) {
        if (!records || !records.length) throw new Error('text_part assembly: no parts');
        records.forEach(function (rec) {
            var errors = validateTextPart(rec);
            if (errors.length) throw new Error('text_part assembly refused: ' + errors.join('; '));
        });
        var path = records[0].path, count = records[0].part.count, byIndex = {};
        records.forEach(function (rec) {
            if (rec.path !== path) throw new Error('text_part assembly: mixed paths');
            if (rec.part.count !== count) throw new Error('text_part_count_mismatch:' + path);
            var idx = rec.part.index;
            if (byIndex[idx]) {
                if (byIndex[idx].content !== rec.content) throw new Error('text_part_duplicate_conflict:' + path + ':' + idx);
                return;
            }
            byIndex[idx] = rec;
        });
        var missing = [];
        for (var i = 0; i < count; i++) if (!byIndex[i]) missing.push(i);
        if (missing.length) throw new Error('text_part_gap:' + path + ':missing ' + missing.join(','));
        var content = '';
        for (var j = 0; j < count; j++) content += byIndex[j].content;
        return { path: path, kind: 'text', content: content, bytes: encoder.encode(content).length, parts: count };
    }

    /* ---- blob references + registry ---- */
    function validateBlobRef(record) {
        if (!record || typeof record !== 'object') return ['blob_ref_invalid:not an object'];
        var path = record.path;
        if (typeof path !== 'string' || !path.trim()) return ['blob_ref_invalid:path'];
        var errors = [];
        if ('content' in record || 'content_b64' in record) errors.push('blob_ref_inline_bytes_refused:' + path);
        var blob = record.blob;
        if (!blob || typeof blob !== 'object') return errors.concat(['blob_ref_invalid:' + path + ':blob']);
        if (!/^[0-9a-f]{64}$/.test(String(blob.sha256 || ''))) errors.push('blob_ref_invalid:' + path + ':sha256');
        if (!Number.isInteger(blob.bytes) || blob.bytes <= 0) errors.push('blob_ref_invalid:' + path + ':bytes');
        else if (blob.bytes > BLOB_MAX_BYTES) errors.push('blob_too_large:' + path);
        if (BLOB_SOURCES.indexOf(blob.source) === -1) errors.push('blob_ref_invalid:' + path + ':source');
        if (typeof blob.ref !== 'string' || !blob.ref.trim()) errors.push('blob_ref_invalid:' + path + ':ref');
        var expected = mediaForPath(path);
        if (expected && blob.media_type && blob.media_type !== expected) errors.push('blob_media_mismatch:' + path);
        if (['.exe', '.dll', '.so', '.dylib'].indexOf(extOf(path)) !== -1) errors.push('blob_native_refused:' + path);
        return errors;
    }

    /* CAS: IndexedDB when available (durable), else session memory.
       backend() says which -- never claim durable when it is not. */
    function BlobCAS() { this._mem = {}; this._db = null; this._durable = false; }
    BlobCAS.prototype.backend = function () { return this._durable ? 'indexeddb' : 'session'; };
    BlobCAS.prototype._open = function () {
        var self = this;
        if (self._db || typeof indexedDB === 'undefined') return Promise.resolve(self._db);
        return new Promise(function (resolve) {
            var req;
            try { req = indexedDB.open('idirector-blobs', 1); } catch (e) { resolve(null); return; }
            req.onupgradeneeded = function () { req.result.createObjectStore('blobs'); };
            req.onsuccess = function () { self._db = req.result; self._durable = true; resolve(self._db); };
            req.onerror = function () { resolve(null); };
        });
    };
    BlobCAS.prototype.put = function (bytes, path, mediaType) {
        var self = this, errors = validateBlobBytes(path || 'blob', bytes, mediaType);
        if (errors.length) return Promise.reject(new Error('blob refused: ' + errors.join('; ')));
        return sha256Hex(bytes).then(function (digest) {
            return self._open().then(function (db) {
                var record = { sha256: digest, bytes: bytes.length, media_type: mediaType || sniffMedia(bytes) };
                if (!db) {
                    record.deduped = !!self._mem[digest];
                    self._mem[digest] = bytes;
                    record.stored = 'session';
                    return record;
                }
                return new Promise(function (resolve, reject) {
                    var tx = db.transaction('blobs', 'readwrite'), store = tx.objectStore('blobs');
                    var getReq = store.get(digest);
                    getReq.onsuccess = function () {
                        record.deduped = !!getReq.result;
                        record.stored = 'indexeddb';
                        if (getReq.result) { resolve(record); return; }
                        var putReq = store.put(bytes, digest);
                        putReq.onsuccess = function () { resolve(record); };
                        putReq.onerror = function () { reject(new Error('blob_cas_put_failed:' + digest)); };
                    };
                    getReq.onerror = function () { reject(new Error('blob_cas_get_failed:' + digest)); };
                });
            });
        });
    };
    BlobCAS.prototype.get = function (digest) {
        var self = this;
        if (!/^[0-9a-f]{64}$/.test(String(digest || ''))) return Promise.reject(new Error('blob sha256 invalid: ' + digest));
        return self._open().then(function (db) {
            var raw = db ? new Promise(function (resolve, reject) {
                var req = db.transaction('blobs', 'readonly').objectStore('blobs').get(digest);
                req.onsuccess = function () { resolve(req.result || null); };
                req.onerror = function () { reject(new Error('blob_cas_get_failed:' + digest)); };
            }) : Promise.resolve(self._mem[digest] || null);
            return raw.then(function (bytes) {
                if (!bytes) throw new Error('blob_not_in_cas:' + digest);
                bytes = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
                return sha256Hex(bytes).then(function (hex) {
                    if (hex !== digest) throw new Error('blob_cas_tampered:' + digest);
                    return bytes;
                });
            });
        });
    };

    function BlobRegistry(cas) { this.cas = cas || new BlobCAS(); this._entries = {}; }
    BlobRegistry.prototype.register = function (ref, entry) {
        entry = entry || {};
        var source = entry.source || 'pinned';
        var errors = validateRegistryEntry(ref, entry);
        if (errors.length) throw new Error('blob registry refused: ' + errors.join('; '));
        var full = { ref: ref, path: entry.path, sha256: entry.sha256, bytes: entry.bytes, media_type: entry.media_type || mediaForPath(entry.path || ''), source: source, license: entry.license || null, url: entry.url || null };
        var prior = this._entries[ref];
        if (prior && JSON.stringify(prior) !== JSON.stringify(full)) throw new Error('blob_registry_ref_conflict:' + ref);
        this._entries[ref] = full;
        return full;
    };
    BlobRegistry.prototype.get = function (ref) { return this._entries[ref] || null; };
    /* Resolve to verified FileBytes. Fetcher(entry)->Promise<Uint8Array>
       is the pinned/generated socket; no seat-supplied substitute. */
    BlobRegistry.prototype.resolve = function (ref, fetcher, expect) {
        var self = this, entry = this._entries[ref];
        if (!entry) return Promise.reject(new Error('blob_ref_unknown:' + ref));
        expect = expect || {};
        if (expect.sha256 && expect.sha256 !== entry.sha256) return Promise.reject(new Error('blob_ref_sha_mismatch:' + ref));
        if (expect.bytes && expect.bytes !== entry.bytes) return Promise.reject(new Error('blob_ref_bytes_mismatch:' + ref));
        return self.cas.get(entry.sha256).catch(function (e) {
            if (!/blob_not_in_cas/.test(e.message)) throw e;
            if (!fetcher) throw new Error('blob_unresolved:' + ref + ':no CAS copy and no fetcher');
            return Promise.resolve(fetcher(entry)).then(function (bytes) {
                bytes = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
                return self.cas.put(bytes, expect.path || entry.path, entry.media_type).then(function () { return bytes; });
            });
        }).then(function (bytes) {
            if (bytes.length !== entry.bytes) throw new Error('blob_bytes_mismatch:' + ref);
            return sha256Hex(bytes).then(function (hex) {
                if (hex !== entry.sha256) throw new Error('blob_sha256_mismatch:' + ref);
                var errors = validateBlobBytes(expect.path || entry.path, bytes, entry.media_type);
                if (errors.length) throw new Error('blob refused: ' + errors.join('; '));
                return { path: expect.path || entry.path, bytes: bytes, mechanical: true, blob: { ref: ref, sha256: hex, source: entry.source } };
            });
        });
    };
    BlobRegistry.prototype.resolveRecord = function (record, fetcher) {
        var errors = validateBlobRef(record);
        if (errors.length) return Promise.reject(new Error('blob_ref refused: ' + errors.join('; ')));
        return this.resolve(record.blob.ref, fetcher, { sha256: record.blob.sha256, bytes: record.blob.bytes, path: record.path });
    };

    /* ---- FileBytes assembly ---- */
    function toFileBytes(file) {
        if (!file || typeof file.path !== 'string') throw new Error('filebytes_invalid:path');
        if (file.bytes instanceof Uint8Array) return { path: file.path, bytes: file.bytes, mechanical: !!file.mechanical };
        if (typeof file.content === 'string') return { path: file.path, bytes: encoder.encode(file.content), content: file.content, mechanical: !!file.mechanical };
        if (file.kind === 'blob_b64' || file.encoding === 'base64') {
            var data = bytesOfBase64(file.content_b64 || '');
            if (data.length > BLOB_B64_MAX_BYTES && file.kind === 'blob_b64') throw new Error('blob_b64_too_large:' + file.path);
            return { path: file.path, bytes: data, mechanical: !!file.mechanical };
        }
        throw new Error('filebytes_invalid:' + file.path + ':no bytes/content');
    }
    function fileBytesText(file) {
        if (typeof file.content === 'string') return file.content;
        return decoder.decode(file.bytes); /* fatal: binary is not text */
    }
    /* files: FileBytes[] -> {files, manifest recs, digest} mechanically. */
    function assembleFileBytes(files, meta) {
        meta = meta || {};
        var seen = {}, list = files.map(function (f) {
            var fb = toFileBytes(f);
            if (seen[fb.path]) throw new Error('filebytes_duplicate_path:' + fb.path);
            seen[fb.path] = true;
            return fb;
        });
        var recs = [];
        var chain = Promise.resolve();
        list.forEach(function (fb) {
            chain = chain.then(function () {
                return sha256Hex(fb.bytes).then(function (hex) { recs.push({ path: fb.path, bytes: fb.bytes.length, sha256: hex }); });
            });
        });
        return chain.then(function () {
            recs.sort(function (x, y) { return x.path < y.path ? -1 : (x.path > y.path ? 1 : 0); });
            var digestInput = recs.map(function (r) { return r.path + '\n' + r.bytes + '\n' + r.sha256; }).join('\n');
            return sha256Hex(encoder.encode(digestInput)).then(function (digest) {
                return {
                    ok: true, errors: [], project: meta.project || null, language: meta.language || null,
                    entry: meta.entry || null, libraries: meta.libraries || [], files: list,
                    manifest: { project: meta.project || null, language: meta.language || null, entry: meta.entry || null, libraries: meta.libraries || [], files: recs, bundleDigest: digest },
                    manifestText: JSON.stringify({ project: meta.project || null, language: meta.language || null, entry: meta.entry || null, libraries: meta.libraries || [], files: recs, bundleDigest: digest }, null, 2) + '\n',
                    digest: digest
                };
            });
        });
    }

    /* ---- generated-asset socket ----
       A seat writes the spec; a real generation tool produces bytes.
       No generator = named unavailable, never an SVG/seat substitute.
       Bytes are magic/dimension checked, CAS-stored, registered
       source:"generated" with license/provenance, and returned as a
       blob_ref record + FileBytes. Visual QA is a caller callback
       (Clara/Devon): supplied+failed refuses registration; absent is
       reported visual_qa:"unrun", never claimed passed. */
    function imageDimensions(bytes, mediaType) {
        if (!bytes) return null;
        var media = mediaType || sniffMedia(bytes);
        if (media === 'image/png' && bytes.length >= 24 &&
            bytes[12] === 0x49 && bytes[13] === 0x48 && bytes[14] === 0x44 && bytes[15] === 0x52) {
            var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
            return { width: dv.getUint32(16), height: dv.getUint32(20) };
        }
        if (media === 'image/jpeg') {
            var i = 2;
            while (i + 9 < bytes.length) {
                if (bytes[i] !== 0xff) return null;
                var marker = bytes[i + 1];
                if (marker === 0xc0 || marker === 0xc2) {
                    return { height: (bytes[i + 5] << 8) | bytes[i + 6],
                             width: (bytes[i + 7] << 8) | bytes[i + 8] };
                }
                var len = (bytes[i + 2] << 8) | bytes[i + 3];
                if (len < 2) return null;
                i += 2 + len;
            }
        }
        return null;
    }
    function validateGeneratedAssetSpec(spec) {
        if (!spec || typeof spec !== 'object') return ['generated_asset_spec_invalid:not an object'];
        var errors = [];
        if (typeof spec.ref !== 'string' || !spec.ref.trim()) errors.push('generated_asset_spec_invalid:ref');
        if (typeof spec.path !== 'string' || !spec.path.trim()) errors.push('generated_asset_spec_invalid:path');
        if (!String(spec.prompt || spec.spec || '').trim()) errors.push('generated_asset_spec_invalid:prompt');
        if (!String(spec.license || '').trim()) errors.push('generated_asset_spec_invalid:license');
        var media = spec.media_type || mediaForPath(spec.path || '');
        if (media !== 'image/png' && media !== 'image/jpeg')
            errors.push('generated_asset_media_refused:' + (spec.path || '?') + ':' + (media || 'unknown'));
        ['width', 'height'].forEach(function (k) {
            if (spec[k] != null && (!Number.isInteger(spec[k]) || spec[k] <= 0))
                errors.push('generated_asset_spec_invalid:' + k);
        });
        return errors;
    }
    function generateAsset(spec, generator, visualQa) {
        var errors = validateGeneratedAssetSpec(spec);
        if (errors.length) return Promise.reject(new Error('generated_asset refused: ' + errors.join('; ')));
        var gen = generator || (typeof window !== 'undefined' && window.__generatedAssetGenerator);
        if (typeof gen !== 'function')
            return Promise.reject(new Error('generated_asset_socket_unavailable:' + spec.ref + ':no generation tool connected; no substitute accepted'));
        var media = spec.media_type || mediaForPath(spec.path);
        return Promise.resolve(gen(Object.assign({}, spec, { media_type: media }))).then(function (out) {
            var raw = out && out.bytes != null ? out.bytes : out;
            var bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw || []);
            var errs = validateBlobBytes(spec.path, bytes, media);
            if (errs.length) throw new Error('generated_asset refused: ' + errs.join('; '));
            var dims = imageDimensions(bytes, media);
            if (!dims) throw new Error('generated_asset_dimensions_unreadable:' + spec.ref);
            if ((spec.width && dims.width !== spec.width) || (spec.height && dims.height !== spec.height))
                throw new Error('generated_asset_dimensions_mismatch:' + spec.ref + ':' + dims.width + 'x' + dims.height);
            var file = { path: spec.path, bytes: bytes, mechanical: true };
            var qa = visualQa || (typeof window !== 'undefined' && window.__generatedAssetVisualQA);
            var qaStep = (typeof qa === 'function')
                ? Promise.resolve(qa(file, spec)).then(function (v) {
                    if (!v || v.ok !== true)
                        throw new Error('generated_asset_visual_qa_failed:' + spec.ref + ':' + ((v && v.errors) || []).join('; '));
                    return { status: 'passed', evidence: v.evidence || null };
                })
                : Promise.resolve({ status: 'unrun', evidence: null });
            return qaStep.then(function (qaResult) {
                return registry.cas.put(bytes, spec.path, media).then(function (stored) {
                    var license = (out && out.license) || spec.license;
                    registry.register(spec.ref, { path: spec.path, sha256: stored.sha256,
                        bytes: bytes.length, media_type: media, source: 'generated', license: license });
                    return {
                        record: { path: spec.path, kind: 'blob_ref', blob: { sha256: stored.sha256,
                            bytes: bytes.length, media_type: media, source: 'generated', ref: spec.ref } },
                        file: file, dimensions: dims, visual_qa: qaResult.status,
                        visual_qa_evidence: qaResult.evidence,
                        provider: (out && out.provider) || spec.provider || null,
                        stored: stored.stored
                    };
                });
            });
        });
    }
    /* Records (text / text_part / blob_ref / blob_b64 / FileBytes) ->
       verified FileBytes[]. Parts assemble, refs resolve through the
       registry; anything unresolved throws its named error. */
    function resolveFileRecords(records, fetcher) {
        var parts = {}, order = [], jobs = [];
        (records || []).forEach(function (rec) {
            if (rec && rec.kind === 'text_part') {
                if (!parts[rec.path]) { parts[rec.path] = []; order.push(rec.path); }
                parts[rec.path].push(rec);
            } else order.push(rec);
        });
        order.forEach(function (item) {
            if (typeof item === 'string') {
                jobs.push(Promise.resolve(toFileBytes(assembleTextParts(parts[item]))));
            } else if (item && item.kind === 'blob_ref') {
                jobs.push(registry.resolveRecord(item, fetcher));
            } else {
                jobs.push(Promise.resolve().then(function () { return toFileBytes(item); }));
            }
        });
        return Promise.all(jobs);
    }

    /* ---- registry seeding (Zoe/Devon mirror of blobs.py) ---- */
    function registryPathError(path) {
        if (typeof path !== 'string' || !path.trim() || path.length > 512) return 'path';
        if (path.indexOf('\\') !== -1 || path.indexOf(':') !== -1 || path.charAt(0) === '/') return 'path';
        for (var i = 0; i < path.length; i++) { var c = path.charCodeAt(i); if (c < 0x20 || c === 0x7f) return 'path'; }
        var segs = path.split('/');
        for (var s = 0; s < segs.length; s++) if (segs[s] === '' || segs[s] === '.' || segs[s] === '..') return 'path';
        if (['.exe', '.dll', '.so', '.dylib'].indexOf(extOf(path)) !== -1) return 'native';
        return null;
    }
    function validateRegistryEntry(ref, entry) {
        entry = entry || {};
        var label = (typeof ref === 'string' && ref.trim()) ? ref : '?', errors = [];
        if (typeof ref !== 'string' || !ref.trim() || ref.length > 256 || /\s/.test(ref) ||
            ref.indexOf('\\') !== -1 || ref.charAt(0) === '/' || ref.charAt(0) === '.' ||
            ref.indexOf('//') !== -1) errors.push('blob_registry_ref_invalid:' + label);
        var pathErr = registryPathError(entry.path);
        if (pathErr === 'native') errors.push('blob_native_refused:' + entry.path);
        else if (pathErr) errors.push('blob_registry_path_invalid:' + label);
        var source = entry.source || 'pinned';
        if (BLOB_SOURCES.indexOf(source) === -1) errors.push('blob_registry_source_invalid:' + label);
        if ((source === 'vendored' || source === 'generated') &&
            !String(entry.license || '').trim()) errors.push('blob_registry_license_required:' + label);
        if (!/^[0-9a-f]{64}$/.test(String(entry.sha256 || ''))) errors.push('blob_registry_sha256_invalid:' + label);
        if (!Number.isInteger(entry.bytes) || entry.bytes <= 0 || entry.bytes > BLOB_MAX_BYTES)
            errors.push('blob_registry_bytes_invalid:' + label);
        if (entry.media_type) {
            var expected = mediaForPath(entry.path || '');
            var jsOk = /\.js$/.test(String(entry.path || '')) &&
                (entry.media_type === 'text/javascript' || entry.media_type === 'application/javascript');
            var allowed = ['image/png', 'image/jpeg', 'image/x-icon', 'image/vnd.microsoft.icon',
                'image/svg+xml', 'application/wasm', 'text/javascript', 'application/javascript'];
            if (allowed.indexOf(entry.media_type) === -1 || (expected && entry.media_type !== expected) ||
                (!expected && !jsOk)) errors.push('blob_registry_media_invalid:' + label);
        }
        if (entry.url) {
            var url = String(entry.url), urlOk = url.length <= 1024 && !/\s/.test(url) && url.indexOf('\\') === -1;
            if (urlOk && url.indexOf('https://') === 0) {
                var netloc = url.slice(8).split('/')[0];
                urlOk = !!netloc && netloc.indexOf('@') === -1;
            } else if (urlOk) {
                urlOk = !registryPathError(url.split('?')[0]) && url.indexOf('://') === -1;
            }
            if (!urlOk) errors.push('blob_registry_url_invalid:' + label);
        }
        return errors;
    }
    function classifySeedPath(path) {
        var ext = extOf(path);
        if (path === 'lib/three.module.js' || path === 'lib/three.core.js')
            return { source: 'vendored', license: 'Vendored three@0.187.0 (MIT, Copyright 2010-2026 Three.js Authors); see THIRD-PARTY-NOTICES.md' };
        if (path === 'stats.js')
            return { source: 'pinned', license: 'iDIRECTOR first-party canvas sampler; see stats.js header and THIRD-PARTY-NOTICES.md' };
        if (path.indexOf('lib/') === 0 && (ext === '.js' || ext === '.wasm'))
            return { source: 'vendored', license: 'Vendored; see THIRD-PARTY-NOTICES.md for per-package MIT/Apache-2.0/ISC terms' };
        if ((path.indexOf('assets/') === 0 || path.indexOf('web/assets/') === 0 || path === 'favicon.ico') &&
            ['.png', '.jpg', '.jpeg', '.ico', '.svg', '.wasm'].indexOf(ext) !== -1) {
            if (path.indexOf('-pixar-') !== -1)
                return { source: 'generated', license: 'iDIRECTOR generated asset (Billy Fouts); provenance: ASSEMBLY-MANIFEST.json' };
            return { source: 'pinned', license: null };
        }
        return null;
    }
    function seedRefFor(source, path) {
        if (path === 'lib/three.module.js' || path === 'lib/three.core.js')
            return 'three@0.187.0:' + path;
        return source + ':' + path;
    }
    /* Metadata seed from an ASSEMBLY-MANIFEST object. Bytes are NOT
       claimed resolved: resolve() still fetches same-origin and
       verifies size+sha256+magic before any FileBytes is handed out.
       Bad entries are named in errors and skipped; a manifest whose
       counts disagree with its file list is refused whole. */
    function seedRegistryFromManifest(registry, manifest) {
        var report = { seeded: 0, skipped: 0, unresolved: 0, bytes_seeded: 0,
            by_source: {}, refs: [], errors: [] };
        if (!manifest || !Array.isArray(manifest.files)) {
            report.errors.push('registry_seed_manifest_invalid'); return report;
        }
        if (manifest.files.length > 10000) {
            report.errors.push('registry_seed_manifest_too_large'); return report;
        }
        if (Number.isInteger(manifest.listed_files) &&
            manifest.listed_files !== manifest.files.length) {
            report.errors.push('registry_seed_manifest_count_mismatch'); return report;
        }
        var seen = {};
        manifest.files.forEach(function (entry) {
            if (!entry || typeof entry.path !== 'string') {
                report.errors.push('registry_seed_entry_invalid'); return;
            }
            var classified = classifySeedPath(entry.path);
            if (!classified) { report.skipped++; return; }
            if (seen[entry.path]) {
                report.errors.push('registry_seed_duplicate_path:' + entry.path); return;
            }
            seen[entry.path] = true;
            var ref = seedRefFor(classified.source, entry.path);
            var media = mediaForPath(entry.path) ||
                (/\.js$/.test(entry.path) ? 'text/javascript' : null);
            var full = { path: entry.path, sha256: entry.sha256, bytes: entry.bytes,
                media_type: media, source: classified.source,
                license: classified.license, url: entry.path };
            var errors = validateRegistryEntry(ref, full);
            if (errors.length) { report.errors = report.errors.concat(errors); return; }
            try { registry.register(ref, full); }
            catch (e) { report.errors.push(e.message); return; }
            report.seeded++; report.unresolved++;
            report.bytes_seeded += entry.bytes;
            report.by_source[classified.source] = (report.by_source[classified.source] || 0) + 1;
            report.refs.push(ref);
        });
        report.refs.sort();
        return report;
    }

    var registry = new BlobRegistry();
    /* Generalize PINNED_LIBRARIES (app-03) into the registry without
       changing its law: same-origin fetch, exact bytes+sha, mechanical. */
    if (window.PINNED_LIBRARIES) {
        Object.keys(window.PINNED_LIBRARIES).forEach(function (name) {
            window.PINNED_LIBRARIES[name].assets.forEach(function (asset) {
                try {
                    registry.register(name + ':' + asset.path, { path: asset.path, sha256: asset.sha256, bytes: asset.bytes, media_type: 'text/javascript', source: 'vendored', license: 'Vendored three@0.187.0; provenance: PINNED_LIBRARIES in js/app-03.js', url: asset.url });
                } catch (e) { /* oversize pinned library stays on the app-03 path */ }
            });
        });
    }
    window.PINNED_ASSETS = registry;
    window.iDirectorPipeline = {
        TEXT_PART_MAX_BYTES: TEXT_PART_MAX_BYTES,
        BLOB_B64_MAX_BYTES: BLOB_B64_MAX_BYTES,
        BLOB_MAX_BYTES: BLOB_MAX_BYTES,
        splitTextParts: splitTextParts,
        validateTextPart: validateTextPart,
        assembleTextParts: assembleTextParts,
        validateBlobRef: validateBlobRef,
        validateBlobBytes: validateBlobBytes,
        sniffMedia: sniffMedia,
        sha256Hex: sha256Hex,
        base64OfBytes: base64OfBytes,
        bytesOfBase64: bytesOfBase64,
        BlobCAS: BlobCAS,
        BlobRegistry: BlobRegistry,
        validateRegistryEntry: validateRegistryEntry,
        classifySeedPath: classifySeedPath,
        seedRegistryFromManifest: seedRegistryFromManifest,
        registry: registry,
        toFileBytes: toFileBytes,
        fileBytesText: fileBytesText,
        assembleFileBytes: assembleFileBytes,
        imageDimensions: imageDimensions,
        validateGeneratedAssetSpec: validateGeneratedAssetSpec,
        generateAsset: generateAsset,
        resolveFileRecords: resolveFileRecords
    };
})();
