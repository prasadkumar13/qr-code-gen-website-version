# QR Code Generator — Website Version (AXON)

![HTML5](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)
![Three.js](https://img.shields.io/badge/Three.js-WebGL-black?logo=threedotjs&logoColor=white)

The **website version** of my [QR code generator](https://github.com/prasadkumar13/qr-code-generator) — a glassmorphic web app layered over an AXON-style three.js GPU particle cloud and fluid simulation. Type anything, get a QR code, download the PNG — entirely in the browser, no server, no uploads.

Built on the **1000 Projects** ladder as the designer companion to the Day 6 Python CLI version.

## ✨ Features

- **Instant in-browser generation** — enter any text, URL, or Wi-Fi string and the QR renders immediately
- **Downloadable PNG** — name your file and save the code with one click
- **Live particle background** — a GPU particle cloud + fluid simulation (three.js) that stirs with your cursor and keystrokes, AXON-style
- **Glassmorphism UI** — frosted dark panel floating over the particle field
- **Zero backend** — generation happens 100% client-side; your text never leaves the page

## 🚀 How to Run

Open `index.html` in any modern web browser — no build step, no install.

```bash
git clone https://github.com/prasadkumar13/qr-code-gen-website-version.git
```

## 🖥️ How to Use

1. Enter any text, URL, or Wi-Fi string, plus an optional PNG file name
2. Click **Generate QR** to render the code
3. Click **Download PNG** to save it

## ⚙️ How It Works

- The QR matrix is generated in JavaScript and drawn to a canvas, which is also what the PNG download exports
- Behind the panel, a three.js point cloud is simulated on the GPU (ping-pong float textures, curl noise, an SDF surface spring) and pushed around by a GPU fluid simulation fed by window-level mouse and keyboard events — the canvas is `pointer-events: none`, so it never blocks the app

## 📁 Project Structure

```
├── index.html   # Page markup + three.js CDN
├── style.css    # Glass panel, dark theme
└── script.js    # QR generation, PNG export, particle + fluid simulation
```

## 🔗 Related

- [qr-code-generator](https://github.com/prasadkumar13/qr-code-generator) — the original Python CLI version (Day 6)
- [typing-speed-test](https://github.com/prasadkumar13/typing-speed-test) — the same AXON background treatment on a typing test

## 👨‍💻 Author

**Prasad Kumar Pradhan** — CSE (AI & ML) undergraduate at GITA Autonomous College, Bhubaneswar.

- GitHub: [@prasadkumar13](https://github.com/prasadkumar13)
- LinkedIn: [prasad-kumar](https://www.linkedin.com/in/prasad-kumar-b47bb7378)
