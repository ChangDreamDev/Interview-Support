# Quick Start Guide

## Prerequisites
- Node.js v16+ installed
- OpenAI API key

## Step 1: Backend Setup

```bash
cd backend
npm install
```

Create `.env` file:
```
OPENAI_API_KEY=your_api_key_here
OPENAI_MODEL=gpt-4
PORT=5000
```

Start backend:
```bash
npm start
```

## Step 2: Frontend Setup

Open a new terminal:

```bash
cd frontend
npm install
```

Start React dev server:
```bash
npm start
```

## Step 3: Launch Electron App

Open another terminal:

```bash
cd frontend
npm run electron-dev
```

## Usage

1. **Prepare**: Upload files and add pre-interview notes in the sidebar
2. **Start Recording**: Click "Start Recording" button
3. **Toggle Speaker**: Click "You" or "Opponent" to indicate who is speaking
4. **View Responses**: AI will automatically provide answers when opponent asks questions
5. **Manual Input**: Type messages manually if needed

## Troubleshooting

- **Backend not connecting**: Ensure backend is running on port 5000
- **Speech recognition not working**: Check microphone permissions
- **OpenAI errors**: Verify API key and credits

