/* Single-tab mutex + origin guard. Root failure: multiple iDIRECTOR tabs on one profile
   competing over localStorage state — takeovers, silent drops, restarted
   dispatches. Machinery, not instructions:
   - BroadcastChannel('idirector_lock') + localStorage lease/heartbeat.
   - Owner id is random per page load (never sessionStorage: a duplicated
     tab clones sessionStorage and would impersonate the primary).
   - Heartbeat every 1000ms; lease expires after 3500ms without a beat,
     so a crashed/closed primary never locks the app forever. A locked
     tab polls every 1000ms and promotes only after release/expiry.
   - Second tab on same origin: visible read-only banner, iDIRECTOR
     state writes and dispatch entry points refused, primary undisturbed.
     No silent takeover: promotion happens only when the lease is gone
     or expired, and the banner visibly clears.
   - Origin guard: the only canonical buyer origins are
     getidirector.com and www.getidirector.com. Any other web host is
     read-only and points to getidirector.com; no redirect is made.
     localhost/file (bench/standalone) are allowed as primary. */
(function () {
    'use strict';
    var LEASE_KEY = 'idirector-single-tab-lease-v1';
    var HEARTBEAT_MS = 1000;
    var EXPIRY_MS = 3500;
    var host = (location.hostname || '').toLowerCase();
    var CANONICAL_HOSTS = { 'getidirector.com': 1, 'www.getidirector.com': 1 };
    var LOCAL_HOSTS = { '': 1, 'localhost': 1, '127.0.0.1': 1, '[::1]': 1, '::1': 1 };
    var originBlocked = !(CANONICAL_HOSTS[host] || LOCAL_HOSTS[host]);
    var CANONICAL = 'getidirector.com';
    var ALIASES = {};
    var aliasRedirect = false;
    /* Early nav queue: the real switchTab is defined in app-03, long
       after the nav paints. Queue an early click instead of losing it
       to a ReferenceError; app-03 replaces this stub and app-06
       replays __pendingTab. Lease semantics unchanged. */
    if (typeof window.switchTab !== 'function') {
        window.__switchTabStub = true;
        window.switchTab = function (tabId) {
            window.__pendingTab = tabId;
            /* Fallback nav: if the core script (app-03) failed or is
               still loading, a click must still switch tabs instead
               of queueing forever. The real switchTab replaces this
               stub when app-03 executes and replays __pendingTab. */
            try {
                var el = document.getElementById('tab-' + tabId) || document.getElementById('tab-settings') || document.getElementById('tab-surface');
                if (!el) return;
                document.querySelectorAll('.tab-content').forEach(function (t) { t.classList.add('hidden'); });
                el.classList.remove('hidden');
                if (tabId === 'surface' && typeof window.updateHomeStrip === 'function') window.updateHomeStrip();
            } catch (e) {}
        };
    }
    var owner = 'tab-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
    var primary = false;
    var blockedWrites = 0;
    var lastBlocked = null;
    var bc = null;
    try { bc = ('BroadcastChannel' in window) ? new BroadcastChannel('idirector_lock') : null; } catch (e) { bc = null; }
    function readLease() {
        try { var l = JSON.parse(localStorage.getItem(LEASE_KEY) || 'null'); return (l && l.owner) ? l : null; } catch (e) { return null; }
    }
    function writeLease() {
        try { localStorage.setItem(LEASE_KEY, JSON.stringify({ owner: owner, ts: Date.now(), origin: location.origin })); } catch (e) {}
    }
    function leaseFresh(l) { return !!l && (Date.now() - (l.ts || 0)) <= EXPIRY_MS; }
    function post(msg) { if (bc) { try { bc.postMessage(msg); } catch (e) {} } }
    function claim() {
        if (originBlocked) { primary = false; return false; }
        var l = readLease();
        if (l && l.owner !== owner && leaseFresh(l)) { primary = false; return false; }
        writeLease();
        var check = readLease();
        primary = !!(check && check.owner === owner);
        if (primary) post({ type: 'claim', owner: owner, ts: Date.now() });
        return primary;
    }
    function banner() {
        var el = document.getElementById('idirector-single-tab-banner');
        if (primary && !originBlocked) { if (el) el.remove(); return; }
        if (!document.body) return;
        if (!el) {
            el = document.createElement('div');
            el.id = 'idirector-single-tab-banner';
            el.setAttribute('role', 'alert');
            el.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483647;background:#7f1d1d;color:#fff;font:600 14px system-ui,sans-serif;padding:10px 16px;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.4)';
            document.body.appendChild(el);
        }
        el.textContent = originBlocked
            ? 'READ-ONLY — wrong origin. iDIRECTOR state lives on ' + CANONICAL + '; this origin holds separate seeded state. Open https://' + CANONICAL + ' and use one tab only.'
            : 'READ-ONLY — iDIRECTOR is already open in another tab. This tab cannot dispatch or save state. Close this tab and work in the first tab.';
    }
    function isLocked() { return originBlocked || !primary; }
    /* State-write refusal: wrap Storage so every iDIRECTOR key write from
       a locked tab is refused at the machinery layer, whoever calls it.
       The lease key itself is exempt (heartbeat/promotion). */
    var origSet = Storage.prototype.setItem;
    var origRemove = Storage.prototype.removeItem;
    var origClear = Storage.prototype.clear;
    function guardKey(key) {
        return isLocked() && typeof key === 'string' && key.indexOf('idirector') === 0 && key !== LEASE_KEY;
    }
    Storage.prototype.setItem = function (key, value) {
        if (this === window.localStorage && guardKey(key)) { blockedWrites++; lastBlocked = { op: 'setItem', key: key, at: Date.now() }; return; }
        return origSet.call(this, key, value);
    };
    Storage.prototype.removeItem = function (key) {
        if (this === window.localStorage && guardKey(key)) { blockedWrites++; lastBlocked = { op: 'removeItem', key: key, at: Date.now() }; return; }
        return origRemove.call(this, key);
    };
    Storage.prototype.clear = function () {
        if (this === window.localStorage && isLocked()) { blockedWrites++; lastBlocked = { op: 'clear', key: null, at: Date.now() }; return; }
        return origClear.call(this);
    };
    function assertPrimary(action) {
        if (isLocked()) throw new Error('iDIRECTOR single-tab lock: ' + (action || 'action') + ' refused in read-only tab (another tab owns iDIRECTOR state, or wrong origin).');
        return true;
    }
    /* Dispatch entry points: wrap when they appear; locked tab refuses
       before any seat is dispatched. Primary path untouched. */
    var wrapped = {};
    function wrapDispatch() {
        ['executeDispatch', 'executeDispatchWithBrief', 'pumpQueuedDispatches', 'runAutoDispatch'].forEach(function (name) {
            if (wrapped[name] || typeof window[name] !== 'function') return;
            var orig = window[name];
            window[name] = function () {
                if (isLocked()) { blockedWrites++; lastBlocked = { op: 'dispatch', key: name, at: Date.now() }; banner(); return Promise.resolve({ ok: false, refused: 'single-tab-lock' }); }
                return orig.apply(this, arguments);
            };
            wrapped[name] = 1;
        });
    }
    if (bc) bc.onmessage = function (ev) {
        var m = ev.data || {};
        if (m.owner === owner) return;
        if (m.type === 'claim' && primary) {
            /* Another tab claimed while we hold a fresh lease: re-assert.
               We never yield a fresh lease and never restart work. */
            writeLease(); post({ type: 'heartbeat', owner: owner, ts: Date.now() });
        }
        if (m.type === 'release' && !primary) { claim(); banner(); }
    };
    claim();
    setInterval(function () {
        if (primary) { writeLease(); post({ type: 'heartbeat', owner: owner, ts: Date.now() }); }
        else if (!originBlocked) { if (claim()) banner(); }
        wrapDispatch();
    }, HEARTBEAT_MS);
    function release() {
        if (!primary) return;
        var l = readLease();
        if (l && l.owner === owner) { try { origRemove.call(window.localStorage, LEASE_KEY); } catch (e) {} }
        post({ type: 'release', owner: owner, ts: Date.now() });
        primary = false;
    }
    window.addEventListener('pagehide', release);
    window.addEventListener('beforeunload', release);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { banner(); wrapDispatch(); });
    else { banner(); wrapDispatch(); }
    window.__singleTabLock = {
        owner: owner,
        isPrimary: function () { return primary && !originBlocked; },
        isLocked: isLocked,
        originBlocked: originBlocked,
        aliasRedirect: aliasRedirect,
        aliases: Object.keys(ALIASES),
        canonicalOrigin: CANONICAL,
        heartbeatMs: HEARTBEAT_MS,
        expiryMs: EXPIRY_MS,
        blockedWrites: function () { return blockedWrites; },
        lastBlocked: function () { return lastBlocked; },
        assertPrimary: assertPrimary,
        lease: readLease,
        beat: function () { if (primary && !originBlocked) { writeLease(); post({ type: 'heartbeat', owner: owner, ts: Date.now() }); } return readLease(); },
        release: release
    };
})();
