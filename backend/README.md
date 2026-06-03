# Backend API

Express.js backend server for Interview Support Application with MySQL database.

## Setup

1. Install dependencies:
```bash
npm install
```

2. Create `.env` file:
```
PORT=5000
OPENAI_MODEL=gpt-4

# AI Service Configuration
AI_SERVICE_URL=http://localhost:8000

# MySQL Database Configuration
DB_HOST=localhost
DB_PORT=3306
DB_NAME=interview_supportor
DB_USER=root
DB_PASSWORD=your_password_here
```

3. Initialize database:
```bash
npm run init-db
```

This will create the database if it doesn't exist.

4. Run migrations to create tables:
```bash
npm run migrate
```

Or using sequelize-cli directly:
```bash
npx sequelize-cli db:migrate
```

5. Start server:
```bash
npm start
# or
npm run dev  # with nodemon for auto-reload
```

## Database Migrations

The application uses Sequelize migrations for database schema management.

### Available Migration Commands

- `npm run migrate` - Run pending migrations
- `npm run migrate:undo` - Undo last migration
- `npm run migrate:undo:all` - Undo all migrations
- `npm run migrate:status` - Check migration status

### Migration Files

- `20241211000001-create-interviews.js` - Creates interviews table
- `20241211000002-create-files.js` - Creates files table
- `20241211000003-create-pre-questions.js` - Creates pre_questions table
- `20241211000004-create-conversations.js` - Creates conversations table
- `20241211000005-create-messages.js` - Creates messages table

## Database Schema

The application uses Sequelize ORM with the following models:

- **interviews** - Interview records
- **files** - Uploaded files for interviews
- **pre_questions** - Pre-interview questions and answers
- **conversations** - Interview conversation sessions
- **messages** - Messages within conversations

## API Endpoints

- `POST /api/interviews` - Create new interview
- `GET /api/interviews` - Get all interviews
- `GET /api/interviews/:id` - Get interview by ID
- `PUT /api/interviews/:id` - Update interview
- `DELETE /api/interviews/:id` - Delete interview
- `POST /api/interviews/:id/upload` - Upload files (multipart/form-data)
- `POST /api/interviews/:id/train` - Train interview (process files to vector DB)
- `POST /api/interviews/:id/pre-questions` - Add pre-question
- `GET /api/interviews/:id/pre-questions` - Get pre-questions
- `DELETE /api/interviews/:id/pre-questions/:questionId` - Delete pre-question
- `POST /api/interviews/:id/start` - Start interview session
- `POST /api/conversations/:id/process` - Process transcript
- `POST /api/conversations/:id/generate-answer` - Generate answer (manual mode)
- `GET /api/conversations/:id` - Get conversation
- `GET /api/health` - Health check

## Environment Variables

- `PORT` - Server port (default: 5000)
- `OPENAI_MODEL` - OpenAI model to use (default: gpt-4)
- `AI_SERVICE_URL` - AI service URL (default: http://localhost:8000)
- `DB_HOST` - MySQL host (default: localhost)
- `DB_PORT` - MySQL port (default: 3306)
- `DB_NAME` - Database name (default: interview_supportor)
- `DB_USER` - MySQL username (default: root)
- `DB_PASSWORD` - MySQL password

## Notes

- **Always run migrations before starting the server in production**
- Make sure MySQL is running before starting the server
- The server will warn if tables don't exist but won't exit (migrations should be run separately)
- Migrations are idempotent - safe to run multiple times
