<p align="center">
  <img src="docs/assets/banner.svg" alt="FingerVault" width="100%"/>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-18-22d3ee?style=for-the-badge&logo=react&logoColor=white" alt="React"/>
  <img src="https://img.shields.io/badge/TypeScript-strict-a78bfa?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript"/>
  <img src="https://img.shields.io/badge/Vite-fast-facc15?style=for-the-badge&logo=vite&logoColor=white" alt="Vite"/>
  <img src="https://img.shields.io/badge/Arduino-Uno-00979d?style=for-the-badge&logo=arduino&logoColor=white" alt="Arduino"/>
  <img src="https://img.shields.io/badge/Web%20Serial-no%20drivers-f472b6?style=for-the-badge" alt="Web Serial"/>
</p>

<p align="center"><b>A fingerprint attendance system: a tiny board at the door, a live dashboard on the screen.</b></p>

---

## ✨ What it does

| | |
|---|---|
| 👆 **One touch in, one touch out** | Rest a finger on the sensor and you're counted. |
| 🧠 **Always knows who's inside** | Live head-count with a clean attendance log. |
| 🔒 **Nobody sneaks a change past it** | Role access codes gate the People page (HR, manager, employee). |
| 📄 **CV upload** | Drop a PDF and details are read straight from it. |
| 📊 **Spreadsheet-ready** | Every day exports neatly to CSV. |
| 🧪 **Works with no hardware** | Dev replay acts like a fake board, so every button works. |

## 🔌 How it flows

```mermaid
flowchart LR
  A[👆 Finger] --> B[Arduino Uno]
  B -- USB / Web Serial --> C[LineParser]
  C --> D[(Zustand store)]
  D --> E[🖥️ Dashboard · Attendance · People · Control]
```

## 🚀 Quick start

```bash
npm install
npm run dev      # open http://localhost:5173 in Chrome or Edge
npm test         # run the unit tests
npm run build    # type-check + production build
```

- **Dev replay**: no board needed, plays a sample session.
- **Connect Uno**: uses Web Serial. Close the Arduino IDE Serial Monitor first, only one program can hold the port.

## 🗂️ Project map

```
src/
├─ site/        marketing site, animated scenes, demo
├─ pages/       Dashboard, Attendance, Control, Certificates...
├─ data/        serial sources, parser, store, CV parsing, access codes
├─ arch/        counter model (Gray, BCD, T-flip-flop)
└─ types/       shared types
firmware/       Arduino sketch (ArchBio_EMS)
docs/           build report, blueprint, link & operations guide
```

More detail: [docs/link-and-operations.md](docs/link-and-operations.md) · [Build report](docs/FingerVault-Build-Report.pdf)

## 🧰 Built with

React 18 · TypeScript · Vite · Zustand · GSAP · Lenis · pdf.js · Vitest

---

<p align="center"><sub>Made with ☕ and a lot of fingerprints.</sub></p>
