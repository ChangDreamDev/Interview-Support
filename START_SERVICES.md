# Starting All Services

This guide explains how to start all services for the Interview Support application.

## Quick Start

You need to start services in this order:

1. **AI Service** (FastAPI) - Port 8000
2. **Backend Service** (Express.js) - Port 5000
3. **Frontend** (React + Electron)

## Step-by-Step

### Terminal 1: AI Service

```bash
cd ai-service
python -m venv venv
# Activate virtual environment:
# Windows: venv\Scripts\activate
# Linux/Mac: source venv/bin/activate

pip install -r requirements.txt
python main.py
```

The AI service will start on `http://localhost:8000`
- Check health: `http://localhost:8000/health`
- API docs: `http://localhost:8000/docs`

### Terminal 2: Backend Service

```bash
cd backend
npm install
npm start
```

The backend will start on `http://localhost:5000`
- Check health: `http://localhost:5000/api/health`

### Terminal 3: Frontend

```bash
cd frontend
npm install
npm start
```

### Terminal 4: Electron App

```bash
cd frontend
npm run electron-dev
```

## Environment Variables

### AI Service (.env in ai-service/)
```
OPENAI_API_KEY=your_openai_api_key_here
PINECONE_API_KEY=your_pinecone_api_key_here
PINECONE_INDEX_NAME=interview-support
AI_SERVICE_PORT=8000
```

### Backend (.env in backend/)
```
PORT=5000
OPENAI_MODEL=gpt-4
AI_SERVICE_URL=http://localhost:8000
```

### Frontend (.env in frontend/) - Optional
```
REACT_APP_API_URL=http://localhost:5000/api
```

## Verification

1. Check AI service: `curl http://localhost:8000/health`
2. Check backend: `curl http://localhost:5000/api/health`
3. Open Electron app and create an interview

## Troubleshooting

- **AI Service not starting**: Check Python version (3.8+), verify dependencies installed
- **Backend can't connect to AI service**: Verify AI service is running and `AI_SERVICE_URL` is correct
- **Port already in use**: Change ports in `.env` files or stop conflicting services

