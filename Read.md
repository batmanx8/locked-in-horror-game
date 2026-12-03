# Locked In: Horror Escape Game

A top-down horror maze game that runs in the browser. The lights are out, something is hunting you, and the exit is locked. Find the key and escape.

**Play it live:** https://batmanx8.github.io/locked-in-horror-game/

## Screenshot
![Gameplay screenshot](screenshot.png)

## Features
- 5 levels, each with a new randomly generated maze (depth-first search) and a faster monster
- Flashlight vision drawn with the HTML canvas radial gradients
- Monster that chases you with BFS pathfinding and speeds up over time
- Danger feedback: screen shake, red vignette and a heartbeat that quickens
- Hidden key, locked exit door, survival timer and saved best time
- Pause (P), mute (M), auto-pause when the tab loses focus
- Touch controls on phones
- Sound effects generated in code with the Web Audio API (no audio files)

## Controls
| Action | Keys |
|---|---|
| Move | W A S D or arrow keys |
| Pause | P or Esc |
| Sound on/off | M |

## Tech
HTML, CSS and vanilla JavaScript. No frameworks or build step.

## Run locally
Download the repo and open `index.html` in a browser.

## What I learned
- Game loops with `requestAnimationFrame` and delta time
- Tile-map collision detection
- Breadth-first search for enemy pathfinding
- Deploying a static site with GitHub Pages

## Ideas for next versions
A second monster type, power-ups, an online leaderboard.