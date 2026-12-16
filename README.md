# The Bottomless Cup · study diner

A cozy diner Pomodoro timer + Tiimo-style to-do list (HTML, CSS, JavaScript).

## Open it in VS Code
1. Unzip `GilrmoreGirls-Pomodoro.zip`.
2. In VS Code: **File → Open Folder…** → choose `GilrmoreGirls-Pomodoro`.
3. Open `index.html` in your browser (or right-click → *Open with Live Server* if you have that extension).

## Files
- `index.html` – the diner scene (SVG drawing) + timer panel + order-pad modal
- `style.css` – colors, fonts, animations (steam, blinking, walking, bubbles)
- `script.js` – timer logic, the owner's visits, sips/chat loop, to-do list (saved in localStorage)

## How it works
- **Timer:** big diner clock in the middle of the wall. − / + sit right beside it (tap, or hold to go fast): starts at 25 min, min 5 min, max 8 h. ▶ / ❚❚ and ↺ are inside the dial.
- **Start:** the owner comes out of the kitchen and serves two coffees. While the timer runs, the friends sip and chat. When both cups are empty he comes back to refill.
- **Done:** a bell chimes and he announces "Order up!".
- **To-do:** click the ticket on the wall (or "Open order pad"). Each task gets an icon, a color and minutes. Tick it to clear it, or press ▶ to set the timer to that task.
