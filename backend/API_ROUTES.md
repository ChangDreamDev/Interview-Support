# API Routes Documentation

## Base URL
`http://localhost:5000/api`

## Routes Structure

### Interviews (`/api/interviews`)

| Method | Endpoint | Description | Controller |
|--------|----------|-------------|------------|
| GET | `/interviews` | Get all interviews | `interviewController.getAllInterviews` |
| POST | `/interviews` | Create new interview | `interviewController.createInterview` |
| GET | `/interviews/:interviewId` | Get interview by ID | `interviewController.getInterviewById` |
| PUT | `/interviews/:interviewId` | Update interview | `interviewController.updateInterview` |
| DELETE | `/interviews/:interviewId` | Delete interview | `interviewController.deleteInterview` |
| POST | `/interviews/:interviewId/train` | Train interview (vector DB) | `interviewController.trainInterview` |
| POST | `/interviews/:interviewId/start` | Start interview session | `interviewController.startInterview` |
| POST | `/interviews/:interviewId/upload` | Upload files | `fileController.uploadFiles` |
| GET | `/interviews/:interviewId/pre-questions` | Get pre-questions | `preQuestionController.getPreQuestions` |
| POST | `/interviews/:interviewId/pre-questions` | Add pre-question | `preQuestionController.addPreQuestion` |
| DELETE | `/interviews/:interviewId/pre-questions/:questionId` | Delete pre-question | `preQuestionController.deletePreQuestion` |

### Conversations (`/api/conversations`)

| Method | Endpoint | Description | Controller |
|--------|----------|-------------|------------|
| GET | `/conversations/:conversationId` | Get conversation | `conversationController.getConversation` |
| POST | `/conversations/:conversationId/process` | Process transcript | `conversationController.processTranscript` |
| POST | `/conversations/:conversationId/generate-answer` | Generate answer (manual mode) | `conversationController.generateAnswer` |

### Health Check

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/health` | Health check |

## Route Files Structure

```
backend/
├── routes/
│   ├── index.js          # Main router (combines all routes)
│   ├── interviews.js     # Interview routes
│   └── conversations.js  # Conversation routes
├── controllers/
│   ├── interviewController.js
│   ├── fileController.js
│   ├── preQuestionController.js
│   └── conversationController.js
└── server.js             # Main server file
```

## Route Ordering

Routes are ordered from most specific to least specific to avoid conflicts:
1. Collection routes (`/`, `POST /`)
2. Action routes (`/:id/action`)
3. Nested resource routes (`/:id/nested-resource`)
4. Resource routes (`/:id`, `PUT /:id`, `DELETE /:id`)

