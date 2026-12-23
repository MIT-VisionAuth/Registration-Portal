/* =====================================================================================
   DECORATIVE CONFIG  -  the only file you edit for a new festival.
   Steps for the next festival (e.g. Christmas):
     1. add festivals/christmas.js   (copy festivals/diwali.js and change the drawing code)
     2. set festival: 'christmas'  and the new start / end dates below
   After the end date the website automatically goes back to normal. Nothing to delete.
   ===================================================================================== */
window.DECORATIVE_CONFIG = {
    enabled: true,               // false = switch all decorations off immediately
    festival: 'diwali',          // file name inside festivals/  (without .js)
    start: '2026-11-01',         // first day shown   (YYYY-MM-DD, device local date)
    end: '2026-11-11',           // last day shown    (page is back to normal the day after)

    greeting: 'Shubh Deepavali', // text shown in the bottom strip

    /* page-specific hooks (change these if you reuse the folder on another page) */
    headerSelector: 'header',                    // the sticky top bar the garland hangs from
    lights: ['main .bg-white.rounded-2xl']       // cards that get the blinking string-of-lights border
};
