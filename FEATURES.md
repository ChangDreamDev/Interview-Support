# Features Overview

## Core Features

### 1. Interview Management
- Create multiple interviews with names and descriptions
- List all interviews with status indicators
- Select and switch between interviews
- Delete interviews

### 2. File Upload & Training
- Upload multiple files (PDF, DOCX, TXT, MD)
- Process files and extract content
- Train interview by storing content in Pinecone vector database
- View training results

### 3. Pre-Interview Questions
- Add questions you expect to be asked
- AI automatically generates answers based on uploaded files and context
- View all pre-questions with their answers
- Delete pre-questions

### 4. Context Management
- Add custom context/notes for each interview
- Context is used when generating answers

### 5. Interview Modes

#### Auto Mode
- Automatically generates answers when opponent asks questions
- Real-time assistance during interview
- No manual intervention needed

#### Manual Mode
- Captures all speech (yours and opponent's)
- Generates answers only when requested
- "Generate Answer" button
- Hotkey support: `Ctrl+G` (Windows/Linux) or `Cmd+G` (Mac)

### 6. Speech Capture
- Real-time speech recognition using Web Speech API
- Toggle between "You" and "Opponent" speakers
- Manual text input option
- Visual recording indicators

### 7. Conversation View
- Real-time conversation display
- Color-coded messages (You, Opponent, AI Assistant)
- Timestamps for all messages
- Auto-scroll to latest messages

## Technical Features

### Vector Database Integration
- Pinecone for semantic search
- OpenAI embeddings (text-embedding-ada-002)
- Chunked text storage for efficient retrieval
- Context-aware answer generation

### File Processing
- PDF parsing with pdf-parse
- DOCX parsing with mammoth
- Text file support
- Error handling for unsupported formats

### API Architecture
- RESTful API design
- Separate endpoints for different features
- Error handling and validation
- Health check endpoint

## User Workflow

1. **Preparation Phase**
   - Create interview
   - Upload files
   - Add context
   - Train interview (process files to vector DB)
   - Add pre-interview questions

2. **Interview Phase**
   - Start interview
   - Select mode (Auto/Manual)
   - Start recording
   - Toggle speakers as needed
   - View AI-generated answers

3. **Post-Interview**
   - Review conversation history
   - Export if needed (future feature)

## Keyboard Shortcuts

- `Ctrl+G` / `Cmd+G`: Generate answer (Manual mode only)

## Future Enhancements

- Export conversation to PDF/Text
- Persistent storage (database)
- Multi-language support
- Voice synthesis for answers
- Interview templates
- Analytics and insights

