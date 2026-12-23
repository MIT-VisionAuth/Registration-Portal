# decorative/  -  festival decorations (permanent folder)

Keep this folder in the project forever. Each festival = one small file; the website returns to
normal by itself after the end date.

```
decorative/
  decorative.js        engine (never changes)
  config.js            which festival + start/end dates   <- the file you edit
  festivals/
    diwali.js          diyas, string lights, blinking card borders, rangoli, crackers
```

## Switch on a page (one line, already added to index.html)
```html
<script src="decorative/decorative.js" defer></script>
```

## Every festival
1. Copy `festivals/diwali.js` to `festivals/<name>.js` and change the drawings/colours.
2. In `config.js` set `festival: '<name>'`, `start`, `end`.
3. Done. After `end` nothing is shown or downloaded except the two tiny files (engine + config).

## Quick controls
- `enabled: false` in config.js  -> off immediately.
- Add `?decor=on` to the URL to preview ignoring dates, `?decor=off` to hide.
- Everything is click-through, hidden when printing, and respects "reduce motion".

## Use on the Flask attendance portal
Copy this folder to `static/decorative/` and add to `templates/base.html` (before `</body>`):
```html
<script src="{{ url_for('static', filename='decorative/decorative.js') }}" defer></script>
```
In that copy of `config.js` adjust `headerSelector` and `lights` to match that page's header and
cards. (The Streamlit page can't load page scripts like this.)

## New festival file shape
```js
Decorative.register('holi', {
  css: `.my-class{...}`,                 // styles for your decorations
  mount: function (ctx) {                // ctx.root, ctx.strip(), ctx.html(), ctx.addClass(), ctx.onResize(), ctx.config
    ctx.root.appendChild(ctx.html('<div class="my-class">...</div>'));
  }
});
```
Everything added through `ctx` is removed automatically when the festival ends.
