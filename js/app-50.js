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
        if (typeof ref !== 'string' || !ref.trim()) throw new Error('blob registry ref required');
        entry = entry || {};
        var source = entry.source || 'pinned';
        if (BLOB_SOURCES.indexOf(source) === -1) throw new Error('blob registry source invalid: ' + source);
        if ((source === 'vendored' || source === 'generated') && !String(entry.license || '').trim()) throw new Error('blob registry license/provenance required:' + ref);
        if (!/^[0-9a-f]{64}$/.test(String(entry.sha256 || ''))) throw new Error('blob registry sha256 invalid:' + ref);
        if (!Number.isInteger(entry.bytes) || entry.bytes <= 0 || entry.bytes > BLOB_MAX_BYTES) throw new Error('blob registry bytes invalid:' + ref);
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

    var registry = new BlobRegistry();
    /* Generalize PINNED_LIBRARIES (app-03) into the registry without
       changing its law: same-origin fetch, exact bytes+sha, mechanical. */
    if (window.PINNED_LIBRARIES) {
        Object.keys(window.PINNED_LIBRARIES).forEach(function (name) {
            window.PINNED_LIBRARIES[name].assets.forEach(function (asset) {
                try {
                    registry.register(name + ':' + asset.path, { path: asset.path, sha256: asset.sha256, bytes: asset.bytes, source: 'pinned', url: asset.url });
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
        registry: registry,
        toFileBytes: toFileBytes,
        fileBytesText: fileBytesText,
        assembleFileBytes: assembleFileBytes
    };
})();
