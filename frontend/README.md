# Frontend - Electron + React App

Desktop application built with Electron and React.

## Setup

1. Install dependencies:
```bash
npm install
```

2. Start development:
```bash
# Terminal 1: Start React dev server
npm start

# Terminal 2: Start Electron
npm run electron-dev
```

## Build for Production

```bash
npm run build
npm run electron-build
```

## Environment Variables

- `REACT_APP_API_URL` - Backend API URL (default: http://localhost:5000/api)

## Features

- Real-time speech recognition
- File upload interface
- Conversation view
- Pre-interview content editor
- Speaker toggle (You/Opponent)

