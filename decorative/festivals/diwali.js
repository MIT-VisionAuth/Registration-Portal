/* =====================================================================================
   DIWALI  -  festival file. Copy this file to make another festival (holi.js, christmas.js...)
   and change the drawing code. Contract with the engine:
       Decorative.register('<name>', { css: '<css string>', mount: function (ctx) { ... } })
   ctx.root       fixed overlay layer (above the sticky header, below modals)
   ctx.strip()    in-flow strip added after the footer (page bottom)
   ctx.html(str)  make an element from an HTML/SVG string
   ctx.addClass(selector, cls)   decorate existing elements (removed automatically later)
   ctx.onResize(fn, selector)    re-run fn on resize / when selector's size changes
   ctx.config     values from config.js
   Whatever you add through ctx is removed automatically when the festival ends.
   ===================================================================================== */
Decorative.register('diwali', {

    css: `
    /* ---- string lights (garland under the header) ---- */
    .dcr-garland{position:absolute;left:0;top:var(--hb,0px);margin-top:-1px}
    .dcr-garland svg{display:block;overflow:visible}
    .dcr-glow{animation:dcr-twinkle 2.4s ease-in-out infinite}
    .dcr-glow.b{animation-duration:1.9s;animation-delay:-.7s}
    .dcr-glow.c{animation-duration:2.9s;animation-delay:-1.4s}
    .dcr-glow.d{animation-duration:2.2s;animation-delay:-.3s}
    @keyframes dcr-twinkle{0%,100%{opacity:.22}50%{opacity:.95}}

    /* ---- diyas ---- */
    .dcr-dc{position:absolute;left:50%;top:calc(var(--hb,0px) - 41px);transform:translateX(-50%);
            display:none;align-items:flex-end;gap:16px}
    .dcr-dm{position:absolute;top:calc(var(--hb,0px) + 3px);display:flex}
    .dcr-dm.l{left:4px}.dcr-dm.r{right:4px}
    .dcr-diya{display:block;overflow:visible}
    .dcr-dc .dcr-diya{width:62px;height:42px}
    .dcr-dc .dcr-diya.sm{width:44px;height:30px}
    .dcr-dm .dcr-diya{width:38px;height:26px}
    @media (min-width:1100px){.dcr-dc{display:flex}.dcr-dm{display:none}}
    .dcr-flame{transform-box:fill-box;transform-origin:50% 100%;animation:dcr-flicker 1.4s ease-in-out infinite}
    .dcr-flame.in{animation-duration:1.1s;animation-delay:-.4s}
    @keyframes dcr-flicker{0%,100%{transform:scale(1,1) rotate(-2deg)}30%{transform:scale(.9,1.1) rotate(2.5deg)}
                           60%{transform:scale(1.06,.94) rotate(-1deg)}}
    .dcr-halo{animation:dcr-halo 2.2s ease-in-out infinite}
    @keyframes dcr-halo{0%,100%{opacity:.5}50%{opacity:.95}}

    /* ---- blinking dotted "fairy-light" border on cards ---- */
    .dcr-lit{outline:4px dotted #ffd54a;outline-offset:5px;animation:dcr-blink 2.4s steps(1,end) infinite}
    @keyframes dcr-blink{0%{outline-color:#ffd54a}20%{outline-color:#ff8a3d}40%{outline-color:#ff4d6d}
                         60%{outline-color:#ffb703}80%{outline-color:#fb5607}}

    /* ---- bottom strip: rangoli + crackers ---- */
    .dcr-strip{height:136px;display:flex;align-items:flex-end;justify-content:space-between;gap:6px;
               padding:0 clamp(8px,4vw,64px) 6px;
               background:linear-gradient(to top,rgba(255,193,7,.18),rgba(255,193,7,0))}
    .dcr-it{flex:0 0 auto;display:flex;align-items:flex-end}
    .dcr-greet{flex:1 1 auto;align-self:center;text-align:center;font-weight:800;font-size:.78rem;
               letter-spacing:.2em;text-transform:uppercase;color:#8a4b08;text-shadow:0 1px 0 rgba(255,255,255,.75)}
    @media (max-width:560px){.dcr-hide-sm{display:none!important}.dcr-greet{font-size:.68rem;letter-spacing:.12em}}
    .dcr-spin{transform-box:fill-box;transform-origin:50% 50%;animation:dcr-spin 70s linear infinite}
    @keyframes dcr-spin{to{transform:rotate(360deg)}}
    .dcr-spark{opacity:0;transform-box:fill-box;transform-origin:center;animation:dcr-spark 2.2s ease-out infinite}
    @keyframes dcr-spark{0%{opacity:0;transform:translate(0,0) scale(1)}15%{opacity:1}
                         100%{opacity:0;transform:translate(var(--dx),var(--dy)) scale(.35)}}
    .dcr-ray{animation:dcr-ray 1.1s ease-in-out infinite}
    @keyframes dcr-ray{0%,100%{opacity:.15}50%{opacity:1}}
    .dcr-fuse{animation:dcr-ray .8s ease-in-out infinite}
    `,

    mount: function (ctx) {
        var cfg = ctx.config;
        var r1 = function (v) { return Math.round(v * 10) / 10; };

        /* shared gradients used by the SVGs below */
        ctx.root.appendChild(ctx.html(
            '<svg width="0" height="0" style="position:absolute"><defs>' +
            '<radialGradient id="dcrHalo"><stop offset="0" stop-color="#ffd54a" stop-opacity=".9"/><stop offset="1" stop-color="#ffd54a" stop-opacity="0"/></radialGradient>' +
            '<linearGradient id="dcrClay" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e58f3b"/><stop offset="1" stop-color="#a34a15"/></linearGradient>' +
            '<linearGradient id="dcrPot" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f43f5e"/><stop offset="1" stop-color="#9f1239"/></linearGradient>' +
            '</defs></svg>'));

        /* ------------------------------------------------------------------ string lights */
        function garlandSVG(W) {
            var seg = W < 700 ? 110 : 170, sag = W < 700 ? 12 : 16;
            var n = Math.max(2, Math.round(W / seg)), sw = W / n, H = sag + 22;
            var colors = ['#ffd54a', '#ff8a3d', '#ff4d6d', '#ffb703', '#fb5607', '#ff9ecb'];
            var wire = '', bulbs = '', k = 0;
            for (var s = 0; s < n; s++) {
                var x0 = s * sw, x1 = x0 + sw, xm = x0 + sw / 2;
                wire += 'M' + r1(x0) + ' 2 Q' + r1(xm) + ' ' + r1(2 + sag * 2) + ' ' + r1(x1) + ' 2 ';
                var cnt = Math.max(3, Math.round(sw / 34));
                for (var i = 0; i < cnt; i++) {
                    var t = (i + 0.5) / cnt, x = x0 + sw * t, y = 2 + 4 * sag * t * (1 - t);
                    var col = colors[k % colors.length], cls = 'dcr-glow ' + 'abcd'.charAt(k % 4);
                    k++;
                    bulbs += '<rect x="' + r1(x - 1.5) + '" y="' + r1(y - 1) + '" width="3" height="5" rx="1" fill="#6b4f1d"/>' +
                             '<circle class="' + cls + '" cx="' + r1(x) + '" cy="' + r1(y + 8) + '" r="9" fill="' + col + '" opacity=".4"/>' +
                             '<ellipse cx="' + r1(x) + '" cy="' + r1(y + 8) + '" rx="3.6" ry="4.8" fill="' + col + '"/>';
                }
            }
            return '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">' +
                   '<path d="' + wire + '" fill="none" stroke="#6b4f1d" stroke-width="1.6" stroke-linecap="round"/>' + bulbs + '</svg>';
        }

        /* ------------------------------------------------------------------ diya */
        function diya(cls) {
            return '<svg class="dcr-diya ' + (cls || '') + '" viewBox="0 0 64 44">' +
                '<circle class="dcr-halo" cx="32" cy="15" r="17" fill="url(#dcrHalo)"/>' +
                '<path d="M5 24 Q32 21 59 24 Q55 41 32 42 Q9 41 5 24Z" fill="url(#dcrClay)"/>' +
                '<ellipse cx="32" cy="24" rx="25" ry="2.6" fill="#7a3b12"/>' +
                '<path d="M5 24 Q32 21 59 24" fill="none" stroke="#f2c14e" stroke-width="2" stroke-linecap="round"/>' +
                '<circle cx="20" cy="33" r="1.6" fill="#f2c14e"/><circle cx="32" cy="36" r="1.6" fill="#f2c14e"/><circle cx="44" cy="33" r="1.6" fill="#f2c14e"/>' +
                '<rect x="31" y="19" width="2" height="5" rx="1" fill="#3b2f1e"/>' +
                '<path class="dcr-flame" d="M32 3 C26 11 26 17 32 21 C38 17 38 11 32 3Z" fill="#ffb703"/>' +
                '<path class="dcr-flame in" d="M32 9 C29.5 13 29.5 16.5 32 19 C34.5 16.5 34.5 13 32 9Z" fill="#fff3b0"/>' +
                '</svg>';
        }

        /* ------------------------------------------------------------------ rangoli */
        function rangoli(size) {
            var cols = ['#ec4899', '#fb923c', '#fde047', '#a855f7'], g = '', i, a;
            g += '<circle cx="60" cy="60" r="58" fill="rgba(255,255,255,.45)"/>';
            for (i = 0; i < 24; i++) {
                a = i * 15 * Math.PI / 180;
                g += '<circle cx="' + r1(60 + 54 * Math.cos(a)) + '" cy="' + r1(60 + 54 * Math.sin(a)) + '" r="2" fill="' + (i % 2 ? '#fde047' : '#ffffff') + '"/>';
            }
            for (i = 0; i < 12; i++) g += '<ellipse cx="60" cy="27" rx="6.5" ry="14" transform="rotate(' + (i * 30) + ' 60 60)" fill="' + cols[i % 4] + '"/>';
            g += '<circle cx="60" cy="60" r="46" fill="none" stroke="#ffffff" stroke-width="1.5" stroke-dasharray="1 4" stroke-linecap="round"/>';
            for (i = 0; i < 8; i++) g += '<path d="M60 36 Q67 47 60 57 Q53 47 60 36Z" transform="rotate(' + (i * 45) + ' 60 60)" fill="' + cols[(i + 1) % 4] + '" stroke="#fff" stroke-width=".8"/>';
            g += '<circle cx="60" cy="60" r="9" fill="#ffffff"/><circle cx="60" cy="60" r="5" fill="#ec4899"/>';
            return '<svg viewBox="0 0 120 120" width="' + size + '" height="' + size + '"><g class="dcr-spin">' + g + '</g></svg>';
        }

        /* ------------------------------------------------------------------ crackers */
        function anaar() {                         /* flower-pot fountain */
            var sp = '', cols = ['#ffd54a', '#fff3b0', '#ff8a3d', '#ffffff', '#ffb703'];
            for (var i = 0; i < 10; i++) {
                sp += '<circle class="dcr-spark" cx="28" cy="48" r="' + (1.5 + (i % 2)) + '" fill="' + cols[i % 5] + '" ' +
                      'style="--dx:' + ((i - 4.5) * 5) + 'px;--dy:' + (-(36 + (i % 3) * 10)) + 'px;animation-delay:' + (i * 0.22).toFixed(2) + 's"/>';
            }
            return '<svg viewBox="0 -14 56 104" width="50" height="93" style="overflow:visible">' + sp +
                '<path d="M10 54 L46 54 L41 90 L15 90Z" fill="url(#dcrPot)"/>' +
                '<rect x="6" y="46" width="44" height="9" rx="2" fill="#be123c"/>' +
                '<rect x="12" y="68" width="32" height="5" fill="#ffc107"/>' +
                '<circle cx="28" cy="80" r="3" fill="#ffc107"/></svg>';
        }
        function rocket() {                        /* standing rocket with a glowing fuse */
            return '<svg viewBox="0 0 28 100" width="26" height="92">' +
                '<rect x="13" y="46" width="2" height="54" fill="#a16207"/>' +
                '<path d="M6 48 L1 58 L6 54Z M22 48 L27 58 L22 54Z" fill="#dc2626"/>' +
                '<rect x="6" y="16" width="16" height="32" rx="2" fill="#ef4444"/>' +
                '<rect x="6" y="26" width="16" height="5" fill="#fde047"/>' +
                '<path d="M6 16 L14 1 L22 16Z" fill="#f59e0b"/>' +
                '<path d="M14 48 Q19 52 16 57" fill="none" stroke="#6b4f1d" stroke-width="1.2"/>' +
                '<circle class="dcr-fuse" cx="16" cy="57" r="2.4" fill="#ffd54a"/></svg>';
        }
        function sparkler() {                      /* phuljhadi */
            var rays = '';
            for (var i = 0; i < 10; i++) {
                var a = i * 36 * Math.PI / 180;
                rays += '<line class="dcr-ray" x1="20" y1="22" x2="' + r1(20 + 12 * Math.cos(a)) + '" y2="' + r1(22 + 12 * Math.sin(a)) +
                        '" stroke="#ffd54a" stroke-width="1.6" stroke-linecap="round" style="animation-delay:' + (i * 0.11).toFixed(2) + 's"/>';
            }
            return '<svg viewBox="0 0 40 90" width="34" height="76">' +
                '<rect x="19" y="26" width="2" height="64" fill="#b45309"/>' + rays + '<circle cx="20" cy="22" r="3" fill="#ffffff"/></svg>';
        }

        /* ------------------------------------------------------------------ build + place */
        var garland = document.createElement('div');
        garland.className = 'dcr-garland';
        ctx.root.appendChild(garland);

        ctx.root.appendChild(ctx.html('<div class="dcr-dc">' + diya('sm') + diya('') + diya('sm') + '</div>'));
        ctx.root.appendChild(ctx.html('<div class="dcr-dm l">' + diya('') + '</div>'));
        ctx.root.appendChild(ctx.html('<div class="dcr-dm r">' + diya('') + '</div>'));

        var lastW = 0;
        ctx.onResize(function () {
            var h = ctx.$(cfg.headerSelector || 'header');
            ctx.root.style.setProperty('--hb', (h ? Math.round(h.getBoundingClientRect().bottom) : 0) + 'px');
            var W = Math.round(document.documentElement.clientWidth);
            if (W !== lastW) { lastW = W; garland.innerHTML = garlandSVG(W); }
        }, cfg.headerSelector || 'header');

        /* blinking border lights on the chosen cards */
        ctx.addClass(cfg.lights || [], 'dcr-lit');

        /* bottom strip: rangoli + crackers + greeting */
        var strip = ctx.strip();
        var it = function (svg, extra) { return '<div class="dcr-it ' + (extra || '') + '">' + svg + '</div>'; };
        strip.innerHTML =
            it(rangoli(92)) + it(anaar()) + it(sparkler(), 'dcr-hide-sm') + it(rocket()) +
            '<div class="dcr-greet"></div>' +
            it(rocket()) + it(sparkler(), 'dcr-hide-sm') + it(anaar()) + it(rangoli(92));
        strip.querySelector('.dcr-greet').textContent = '\u2726 ' + (cfg.greeting || 'Happy Diwali') + ' \u2726';
    }
});
