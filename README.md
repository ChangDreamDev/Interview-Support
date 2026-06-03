# Interview Support Application

An AI-powered interview support desktop application that helps you during interviews by:
- Creating and managing multiple interviews
- Uploading files and training with vector database (Pinecone)
- Adding pre-interview questions with AI-generated answers
- Capturing speech from both you and your opponent
- Answering questions based on trained content and context
- Supporting both Auto and Manual modes

## Tech Stack

- **AI Service**: FastAPI microservice for AI operations (OpenAI & Pinecone)
- **Backend**: Express.js API server for business logic
- **Frontend**: Electron.js + React.js desktop application
- **AI**: OpenAI GPT-4 (configurable)
- **Vector DB**: Pinecone for semantic search

## Project Structure

```
interview supportor/
├── ai-service/           # FastAPI microservice for AI operations
│   ├── main.py           # FastAPI application
│   ├── requirements.txt   # Python dependencies
│   └── README.md
├── backend/              # Express.js API server
│   ├── server.js         # Main server file
│   ├── services/         # Service modules
│   │   ├── aiService.js  # AI service client
│   │   └── fileProcessor.js  # File processing
│   ├── uploads/          # Uploaded files storage
│   └── package.json
├── frontend/             # Electron + React app
│   ├── public/           # Electron main process
│   ├── src/              # React components
│   │   └── components/   # UI components
│   └── package.json
└── README.md
```

## Setup Instructions

### Prerequisites

- Node.js (v16 or higher)
- Python 3.8 or higher
- npm or yarn
- pip (Python package manager)
- OpenAI API key
- Pinecone API key (for vector database features)

### AI Service Setup (FastAPI)

1. Navigate to the ai-service directory:
```bash
cd ai-service
```

2. Create a virtual environment (recommended):
```bash
python -m venv venv
# On Windows:
venv\Scripts\activate
# On Linux/Mac:
source venv/bin/activate
```

3. Install dependencies:
```bash
pip install -r requirements.txt
```

4. Create a `.env` file:
```bash
OPENAI_API_KEY=your_openai_api_key_here
PINECONE_API_KEY=your_pinecone_api_key_here
PINECONE_INDEX_NAME=interview-support
AI_SERVICE_PORT=8000
```

5. Set up Pinecone:
   - Create an account at [Pinecone](https://www.pinecone.io/)
   - Create an index with:
     - Name: `interview-support` (or match your PINECONE_INDEX_NAME)
     - Dimensions: `1536` (for OpenAI embeddings)
     - Metric: `cosine`

6. Start the AI service:
```bash
python main.py
# or
uvicorn main:app --host 0.0.0.0 --port 8000
```

The AI service will run on `http://localhost:8000`
- API docs: `http://localhost:8000/docs`

### Backend Setup (Express.js)

1. Navigate to the backend directory:
```bash
cd backend
```

2. Install dependencies:
```bash
npm install
```

3. Create a `.env` file:
```bash
PORT=5000
OPENAI_MODEL=gpt-4

# AI Service Configuration
AI_SERVICE_URL=http://localhost:8000
```

4. Start the backend server:
```bash
npm start
# or for development with auto-reload:
npm run dev
```

The backend will run on `http://localhost:5000`

**Note**: Make sure the AI service is running before starting the backend!

### Frontend Setup

1. Navigate to the frontend directory:
```bash
cd frontend
```

2. Install dependencies:
```bash
npm install
```

3. Create a `.env` file (optional, defaults to localhost:5000):
```bash
REACT_APP_API_URL=http://localhost:5000/api
```

4. Start the React development server:
```bash
npm start
```

5. In a separate terminal, start Electron:
```bash
npm run electron-dev
```

## Usage

### 1. Create an Interview

1. Click "New Interview" button
2. Enter interview name and optional description
3. Click "Create"

### 2. Prepare for Interview

1. **Upload Files**: Drag and drop or select files (PDF, DOCX, TXT, MD supported)
2. **Add Context**: Enter any additional context or notes
3. **Train**: Click "Train" button to process files and store in vector database
4. **Add Pre-Questions**: Add questions you expect, and the AI will generate answers

### 3. Start Interview

1. Click "Start" button
2. Choose mode:
   - **Auto Mode**: AI automatically answers when opponent asks questions
   - **Manual Mode**: AI captures speech, but only generates answers when you click "Generate Answer" or press `Ctrl+G` (Windows/Linux) / `Cmd+G` (Mac)

### 4. During Interview

- Click "Start Recording" to begin capturing speech
- Toggle between "You" and "Opponent" to indicate who is speaking
- In **Auto Mode**: AI automatically provides answers for opponent questions
- In **Manual Mode**: Click "Generate Answer" button or press hotkey to get AI response
- View conversation history in real-time

## Features

- ✅ **Interview Management**: Create, manage multiple interviews
- ✅ **File Upload**: Support for PDF, DOCX, TXT, MD files
- ✅ **Vector Database Training**: Process files and store in Pinecone for semantic search
- ✅ **Pre-Interview Questions**: Add questions and get AI-generated answers
- ✅ **Auto/Manual Modes**: Choose how answers are generated
- ✅ **Real-time Speech Recognition**: Web Speech API for capturing speech
- ✅ **Conversation History**: Track all messages with timestamps
- ✅ **Hotkey Support**: `Ctrl+G` / `Cmd+G` for manual answer generation
- ✅ **Modern UI**: Responsive and intuitive interface

## API Endpoints

### Interview Management
- `POST /api/interviews` - Create new interview
- `GET /api/interviews` - Get all interviews
- `GET /api/interviews/:id` - Get interview by ID
- `PUT /api/interviews/:id` - Update interview
- `DELETE /api/interviews/:id` - Delete interview

### File Management
- `POST /api/interviews/:id/upload` - Upload files
- `POST /api/interviews/:id/train` - Train interview (process files to vector DB)

### Pre-Interview Questions
- `POST /api/interviews/:id/pre-questions` - Add pre-question
- `GET /api/interviews/:id/pre-questions` - Get pre-questions
- `DELETE /api/interviews/:id/pre-questions/:questionId` - Delete pre-question

### Interview Session
- `POST /api/interviews/:id/start` - Start interview session
- `POST /api/conversations/:id/process` - Process transcript
- `POST /api/conversations/:id/generate-answer` - Generate answer (manual mode)
- `GET /api/conversations/:id` - Get conversation

### Health
- `GET /api/health` - Health check

## Notes

- Speech recognition requires microphone permissions
- Supported file types: `.txt`, `.md`, `.pdf`, `.docx`
- Vector database training is optional but recommended for better context retrieval
- The app uses in-memory storage for interviews (restarting the server will clear data)
- For production, consider adding persistent storage (database)

## Architecture

The application uses a microservices architecture:

1. **AI Service (FastAPI)**: Handles all AI operations
   - OpenAI API calls
   - Pinecone vector database operations
   - Text embeddings generation
   - Chat completions

2. **Backend Service (Express.js)**: Handles business logic
   - Interview management
   - File uploads and processing
   - Conversation management
   - Calls AI service for AI operations

3. **Frontend (Electron + React)**: User interface
   - Desktop application
   - Communicates with Express backend

## Troubleshooting

- **Speech recognition not working**: Ensure microphone permissions are granted
- **Backend connection error**: Make sure the backend server is running on port 5000
- **AI Service connection error**: Ensure the AI service is running on port 8000
- **OpenAI API errors**: Verify your API key is correct and you have sufficient credits
- **Pinecone errors**: Check your Pinecone API key and index configuration
- **Training fails**: Ensure files are uploaded and Pinecone is properly configured
- **Service communication**: Check that `AI_SERVICE_URL` in backend `.env` matches the AI service URL

## License

ISC
