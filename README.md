# 🐶 Blind Puppy AI: Sensory & Reinforcement Learning Lab

A playful, zero-dependency 2D browser simulation game where an AI-powered blind puppy explores custom obstacle courses from total darkness using **Tabular Q-Learning** combined with a persistent **Spatial Memory Map**.

Built with vanilla **HTML5 Canvas**, **CSS3**, **JavaScript**, and procedural **Web Audio API** sound effects — no frameworks or build steps required.

---

## ✨ Core Features

- **Dual Split-Screen Perspective**
  - **Left (`REALITY`)**: Bright cartoon grass arena, 3D brick walls, swirling vortex pitfalls, Start doghouse, glowing Golden Bone emitting wavy aroma particles, and an animated blind-puppy sprite. Click and drag to live-edit the map while the simulation runs!
  - **Right (`PUPPY'S BRAIN`)**: Starts 100% pitch black. Dynamically sketches pastel neon safe tiles, red/orange chalk wall barriers, glowing `☠️` pitfalls, a pulsing tactile whisker & directional scent cone, **Q-Value Heatmap & Policy Arrows**, and a **Click-to-Inspect `Q(s,a)` Tile Popover**.
- **Sensory & Chaos Mechanics**
  - **📡 Bark Sonar Pulse**: Expands a cyan soundwave ring every 8 steps (or on demand), revealing walls within a 3-tile radius as ghostly wireframes for `1.2s` and clearing outdated wall memories.
  - **⭐ Victory Zoomies Mode**: Unlocks after 3 clean goal runs in a row (or `≥ 90%` AI Confidence) with star eyes, `2x` speed, sparkle trails, and confetti bursts.
  - **Chaos Lab**: `🐿️ Drop a Squirrel` (5-second distraction chase), `🌪️ Earthquake` (randomly shifts 3 walls mid-run to test dynamic re-learning), and `🧠 Wipe Memory`.
- **🎛️ Live AI Lab Tuning Drawer**
  - Adjust **Learning Rate ($\alpha$)**, **Future Discount ($\gamma$)**, **Exploration ($\epsilon$)** (with auto-decay toggle), and **Nose Scent Hint** in real time, plus simulation speeds from `1x` to `MAX (Warp Training)`.

---

## 🚀 Run Locally

Open `index.html` directly in any modern browser, or serve the folder locally:

```bash
python3 -m http.server 8765
```

Then visit **http://localhost:8765**.

---

## 🧪 Hands-On RL Experiments to Try

1. **Exploration vs. Exploitation ($\epsilon$)**: Uncheck *Auto-decay* in **🎛️ AI Tuning** and drop $\epsilon$ to `0.02` after wiping memory to see the puppy lock onto the first suboptimal detour it finds, or push $\epsilon$ to `0.95` to watch it ignore its learned golden highway.
2. **Short-Sighted vs. Far-Sighted ($\gamma$)**: Lower **Future Discount ($\gamma$)** to `0.50` and toggle **🧠 Show AI Brain Weights** — notice how positive Q-values only reach a few tiles away from the Golden Bone before dying out under the `-0.5` step cost.
3. **Non-Stationary Adaptation**: Train at `MAX` speed until **Zoomies Mode** activates, return to `1x`, and draw a brick wall across the puppy's path (or click **🌪️ Earthquake**) to watch it shout `"HEY! WHO MOVED THIS?!"`, penalize stale Q-values, and route around the obstacle.
