/* Visual polish helpers: mobile drawer, workspace bar placement, Try free. */
(function () {
  'use strict';

  function surfaceVisible() {
    var surface = document.getElementById('tab-surface');
    return !!(surface && !surface.classList.contains('hidden'));
  }

  function placeWorkspaceBar() {
    var bar = document.getElementById('sx-workspace-bar');
    var slot = document.getElementById('sx-workspace-home-slot');
    var main = document.querySelector('main');
    if (!bar || !main) return;
    bar.hidden = false;
    if (surfaceVisible() && slot) slot.appendChild(bar);
    else main.insertBefore(bar, main.firstChild);
  }

  function closeDrawer() {
    var drawer = document.getElementById('sx-menu-drawer');
    var btn = document.getElementById('sx-menu-btn');
    if (drawer) drawer.hidden = true;
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  function toggleDrawer() {
    var drawer = document.getElementById('sx-menu-drawer');
    var btn = document.getElementById('sx-menu-btn');
    if (!drawer || !btn) return;
    var open = drawer.hidden;
    drawer.hidden = !open;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      var slot = document.getElementById('sx-account-slot');
      if (slot && window.matchMedia('(max-width:900px)').matches) drawer.appendChild(slot);
      var studio = document.getElementById('license-upgrade-btn');
      if (studio && window.matchMedia('(max-width:900px)').matches) drawer.appendChild(studio);
    } else {
      restoreAccountSlot();
      restoreStudioBtn();
    }
  }

  function restoreAccountSlot() {
    var slot = document.getElementById('sx-account-slot');
    var right = document.querySelector('#sx-header .sx-head-right');
    if (slot && right && slot.parentNode !== right) right.insertBefore(slot, right.firstChild);
  }

  function restoreStudioBtn() {
    var studio = document.getElementById('license-upgrade-btn');
    var slot = document.getElementById('sx-studio-slot');
    if (studio && slot && studio.parentNode !== slot.parentNode) slot.parentNode.insertBefore(studio, slot);
  }

  function markDrawerTab(tabId) {
    document.querySelectorAll('#sx-menu-drawer [data-nav-tab]').forEach(function (el) {
      var on = el.getAttribute('data-nav-tab') === tabId;
      el.classList.toggle('bg-indigo-600', on);
      el.classList.toggle('text-white', on);
    });
  }

  function wrapSwitchTab() {
    var orig = window.switchTab;
    if (typeof orig !== 'function' || orig.__polishWrapped) return;
    function wrapped(tabId) {
      var out = orig.apply(this, arguments);
      closeDrawer();
      restoreAccountSlot();
      placeWorkspaceBar();
      markDrawerTab(tabId);
      return out;
    }
    wrapped.__polishWrapped = true;
    window.switchTab = wrapped;
  }

  function boot() {
    wrapSwitchTab();
    placeWorkspaceBar();
    var menu = document.getElementById('sx-menu-btn');
    if (menu) menu.addEventListener('click', toggleDrawer);
    var primary = document.getElementById('sx-mobile-primary');
    if (primary) primary.addEventListener('click', function () {
      closeDrawer();
      if (window.switchTab) window.switchTab('surface');
      var input = document.getElementById('surface-director-input');
      if (input) {
        input.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(function () { try { input.focus(); } catch (e) {} }, 280);
      }
    });
    var drawerSign = document.getElementById('sx-drawer-signin');
    if (drawerSign) drawerSign.hidden = true;
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { closeDrawer(); restoreAccountSlot(); }
    });
    window.addEventListener('resize', function () {
      if (!window.matchMedia('(max-width:900px)').matches) {
        closeDrawer();
        restoreAccountSlot();
      }
    });
    var tries = 0;
    var timer = setInterval(function () {
      wrapSwitchTab();
      placeWorkspaceBar();
      tries += 1;
      if (tries > 20) clearInterval(timer);
    }, 150);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
