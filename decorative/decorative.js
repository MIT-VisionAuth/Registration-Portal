/* =====================================================================================
   DECORATIVE ENGINE  -  festival-agnostic. This file never changes between festivals.
   -------------------------------------------------------------------------------------
   Add ONE line to any page (before </body> or in <head>, "defer" is fine):
       <script src="decorative/decorative.js" defer></script>

   How it works
   1. Loads config.js  (which festival, start date, end date, small settings).
   2. If today is outside start..end (or enabled:false) it stops right there:
      nothing else is downloaded or added, so the site is exactly as normal.
   3. Otherwise it loads festivals/<festival>.js and lets that file decorate the page.
   4. After the end date the decorations are gone by themselves (and if the page is
      still open when the end date passes, they are removed live).

   Safety: everything is pointer-events:none (clicks go straight through), sits below the
   modal / toast layers, is hidden when printing, honours "reduce motion", and any error
   in a festival file is caught so it can never break the page.

   URL switches (for testing):   ?decor=off  -> never show     ?decor=on  -> show now, ignoring dates
   ===================================================================================== */
(function () {
    'use strict';
    if (window.Decorative) return;

    var self = document.currentScript;
    var BASE = self && self.src ? self.src.replace(/[^\/]*$/, '') : 'decorative/';

    var festivals = {};
    var live = null;

    var BASE_CSS =
        '.dcr-root{position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:45;overflow:hidden}' +
        '.dcr-root *,.dcr-strip *{pointer-events:none}' +
        '.dcr-strip{position:relative;width:100%;flex-shrink:0;overflow:hidden;pointer-events:none}' +
        '@media print{.dcr-root,.dcr-strip{display:none!important}}' +
        '@media (prefers-reduced-motion:reduce){.dcr-root *,.dcr-strip *,.dcr-lit{animation:none!important}}';

    function loadScript(src, ok, fail) {
        var s = document.createElement('script');
        s.src = src;
        s.async = true;
        s.onload = ok;
        s.onerror = fail || function () {};
        document.head.appendChild(s);
    }

    function parseDay(str, endOfDay) {
        var p = String(str).split('-');
        return endOfDay
            ? new Date(+p[0], +p[1] - 1, +p[2], 23, 59, 59)
            : new Date(+p[0], +p[1] - 1, +p[2], 0, 0, 0);
    }

    function urlMode() {
        var m = /[?&]decor=([^&#]*)/.exec(location.search);
        return m ? m[1] : '';
    }

    function shouldRun(cfg) {
        var q = urlMode();
        if (q === 'off') return false;
        if (q === 'on') return !!(cfg && cfg.festival);
        if (!cfg || cfg.enabled === false || !cfg.festival) return false;
        var now = new Date();
        if (cfg.start && now < parseDay(cfg.start, false)) return false;
        if (cfg.end && now > parseDay(cfg.end, true)) return false;
        return true;
    }

    function off() {
        if (!live) return;
        var L = live;
        live = null;
        clearTimeout(L.timer);
        L.cleanups.forEach(function (fn) { try { fn(); } catch (e) {} });
        L.classes.forEach(function (c) { c[0].classList.remove(c[1]); });
        L.nodes.forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
    }

    function mount(name, cfg) {
        var def = festivals[name];
        if (!def || live) return;
        var L = live = { nodes: [], classes: [], cleanups: [], timer: 0, strip: null };

        try {
            var style = document.createElement('style');
            style.setAttribute('data-decorative', name);
            style.textContent = BASE_CSS + (def.css || '');
            document.head.appendChild(style);
            L.nodes.push(style);

            var root = document.createElement('div');
            root.className = 'dcr-root';
            root.setAttribute('aria-hidden', 'true');
            document.body.appendChild(root);
            L.nodes.push(root);

            var ctx = {
                config: cfg,
                root: root,
                reduceMotion: !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches),
                $: function (sel) { return document.querySelector(sel); },
                html: function (str) {
                    var t = document.createElement('template');
                    t.innerHTML = String(str).trim();
                    return t.content.firstChild;
                },
                /* in-flow decorative strip added after the footer (the "ground" at the page bottom) */
                strip: function () {
                    if (!L.strip) {
                        L.strip = document.createElement('div');
                        L.strip.className = 'dcr-strip';
                        L.strip.setAttribute('aria-hidden', 'true');
                        document.body.appendChild(L.strip);
                        L.nodes.push(L.strip);
                    }
                    return L.strip;
                },
                /* add a class to every element matching a selector (removed again by off()) */
                addClass: function (selector, cls) {
                    var sel = Array.isArray(selector) ? selector.join(',') : selector;
                    [].forEach.call(document.querySelectorAll(sel), function (el) {
                        if (!el.classList.contains(cls)) { el.classList.add(cls); L.classes.push([el, cls]); }
                    });
                },
                /* run fn now and again on resize / when the watched element changes size */
                onResize: function (fn, watchSelector) {
                    var raf = 0;
                    function run() { cancelAnimationFrame(raf); raf = requestAnimationFrame(fn); }
                    window.addEventListener('resize', run);
                    L.cleanups.push(function () { window.removeEventListener('resize', run); cancelAnimationFrame(raf); });
                    if (watchSelector && window.ResizeObserver) {
                        var el = document.querySelector(watchSelector);
                        if (el) { var ro = new ResizeObserver(run); ro.observe(el); L.cleanups.push(function () { ro.disconnect(); }); }
                    }
                    fn();
                }
            };

            var cleanup = def.mount(ctx);
            if (typeof cleanup === 'function') L.cleanups.push(cleanup);

            if (cfg.end && urlMode() !== 'on') {
                var ms = parseDay(cfg.end, true) - new Date() + 1000;
                if (ms > 0 && ms < 2147483647) L.timer = setTimeout(off, ms);
            }
        } catch (e) {
            console.warn('[decorative] could not start, page left unchanged:', e);
            off();
        }
    }

    window.Decorative = {
        version: '1.0',
        register: function (name, def) { festivals[name] = def; },
        off: off
    };

    function boot() {
        var stamp = Math.floor(Date.now() / 3600000);          // re-fetch config at most hourly
        loadScript(BASE + 'config.js?v=' + stamp, function () {
            var cfg = window.DECORATIVE_CONFIG;
            if (!shouldRun(cfg)) return;                        // not festival time: nothing more is loaded
            loadScript(BASE + 'festivals/' + encodeURIComponent(cfg.festival) + '.js?v=' + stamp, function () {
                mount(cfg.festival, cfg);
            });
        });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
})();
