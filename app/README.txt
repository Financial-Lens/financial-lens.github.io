Financial Lens: Classic + Lite in one app
=========================================
Open index.html (double-click). No server, no install. Works offline.

A small "Classic | Lite" switch sits at the top of the page in both designs.
Click the other name to change design. The page reloads (about a second) and remembers your choice.

Both designs use the same data. Before each design starts, bridge.js copies your positions, history,
targets, yield overrides and the hide-amounts setting from whichever design you last used into the other.
Settings that exist in only one design (Classic's journal, notes and checking accounts; Lite's retirement
sliders) stay with that design and are untouched.

Everything stays in this browser's local storage. Nothing is uploaded. (Classic itself loads its fonts
from Google Fonts when you are online, as the original does; Lite does not.)

Files
  index.html      the page you open
  bridge.js       the switch and the data copy
  classic/app.js  the original app, unchanged
  lite/app.js, lite/app.css   the Lite app, unchanged
Note: use the same browser each time; browsers keep data per browser. Backups made in either design still work.
