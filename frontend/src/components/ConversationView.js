import React, { useEffect, useLayoutEffect, useRef, useState, useCallback, useMemo } from 'react';
import './ConversationView.css';import LoadingSpinner from './LoadingSpinner';
import { FaMicrophone, FaCircle, FaChevronDown } from 'react-icons/fa';

const SCROLL_THRESHOLD = 50;

function isNearBottom(container, threshold = SCROLL_THRESHOLD) {
  return container.scrollHeight - container.scrollTop - container.clientHeight < threshold;
}

function getLastMessageId(messageList) {
  const last = messageList[messageList.length - 1];
  return last?.id ?? null;
}
function ConversationView({
  messages = [],
  isProcessing,
  loadingMessages = false,
  isInterviewStarted = false,
  isRecording = false,
  mode = 'auto',
  onStartRecording,
  onStopRecording,
  onAiSuggestionsInputMount
}) {
  const aiMessagesContainerRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const conversationAtBottomRef = useRef(true);
  const prevLastRegularMessageIdRef = useRef(null);
  const [showConversationScrollDown, setShowConversationScrollDown] = useState(false);

  const scrollToBottom = (containerRef) => {
    const container = containerRef.current;
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  };

  const handleConversationScroll = useCallback(() => {
    const container = messagesContainerRef.current;
    if (!container) return;

    const atBottom = isNearBottom(container);
    conversationAtBottomRef.current = atBottom;
    setShowConversationScrollDown(!atBottom);
  }, []);

  const scrollConversationToBottom = useCallback(() => {
    scrollToBottom(messagesContainerRef);
    conversationAtBottomRef.current = true;
    setShowConversationScrollDown(false);
  }, []);

  useEffect(() => {
    if (loadingMessages) {
      prevLastRegularMessageIdRef.current = null;
      conversationAtBottomRef.current = true;
      setShowConversationScrollDown(false);
    }
  }, [loadingMessages]);

  const aiSuggestions = useMemo(
    () => messages.filter(
      message => message.role === 'assistant' && message.speaker === 'ai'
    ),
    [messages]
  );
  const regularMessages = useMemo(
    () => messages.filter(
      message => !(message.role === 'assistant' && message.speaker === 'ai')
    ),
    [messages]
  );

  useLayoutEffect(() => {
    scrollToBottom(aiMessagesContainerRef);

    const lastRegularMessageId = getLastMessageId(regularMessages);
    const hasNewRegularMessage =
      lastRegularMessageId !== null &&
      lastRegularMessageId !== prevLastRegularMessageIdRef.current;

    prevLastRegularMessageIdRef.current = lastRegularMessageId;

    if (hasNewRegularMessage) {
      scrollToBottom(messagesContainerRef);
      conversationAtBottomRef.current = true;
      setShowConversationScrollDown(false);
    } else if (conversationAtBottomRef.current) {
      scrollToBottom(messagesContainerRef);
    }
  }, [regularMessages]);

  if (loadingMessages) {    return (
      <div className="conversation-view">
        <div className="empty-state">
          <LoadingSpinner text="Loading messages..." />
        </div>
      </div>
    );
  }

  return (    <div className="conversation-view">
      <div className="conversation-split">
        <div className="conversation-section ai-suggestions-section">
          <div className="conversation-header">
            <h3>AI Suggestions</h3>
            {isProcessing && (
              <span className="processing-indicator">Processing...</span>
            )}
          </div>
          <div className="messages-container" ref={aiMessagesContainerRef}>
            {aiSuggestions.length === 0 ? (
              <div className="empty-state">
                No AI suggestions yet
              </div>
            ) : (
              aiSuggestions.map((message, index) => (
                <div
                  key={index}
                  className="message assistant-message"
                >
                  <div className="message-header">
                    <span className="message-role">AI Assistant</span>
                    {message.timestamp && (
                      <span className="message-time">
                        {new Date(message.timestamp).toLocaleTimeString()}
                      </span>
                    )}
                  </div>
                  <div className="message-content">{message.content}</div>
                </div>
              ))
            )}
          </div>
          <div
            ref={onAiSuggestionsInputMount}
            className="ai-suggestions-input"
          />
        </div>

        <div className="conversation-section messages-section">
          <div className="conversation-header">
            <h3>Conversation</h3>
            {isInterviewStarted && (
              <div className="conversation-header-actions">
                {isRecording && (
                  <span className="recording-indicator">
                    <FaCircle className="recording-dot" />
                    Recording
                  </span>
                )}
                {!isRecording ? (
                  <button
                    type="button"
                    className="record-btn start"
                    onClick={onStartRecording}
                  >
                    <span className="record-icon"><FaMicrophone /></span>
                    Start Recording
                  </button>
                ) : (
                  <button
                    type="button"
                    className="record-btn stop"
                    onClick={onStopRecording}
                  >
                    <span className="record-icon recording"><FaCircle /></span>
                    Stop Recording
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="messages-scroll-area">
            <div
              className="messages-container"
              ref={messagesContainerRef}
              onScroll={handleConversationScroll}
            >
              {regularMessages.length === 0 ? (
                <div className="empty-state">
                  No messages yet
                </div>
              ) : (
                regularMessages.map((message, index) => {
                  const isUser = message.role === 'user';

                  return (
                    <div
                      key={index}
                      className={`message ${isUser ? 'user-message' : 'opponent-message'}`}
                    >
                      <div className="message-header">
                        <span className="message-role">
                          {isUser ? 'You' : 'Opponent'}
                        </span>
                        {message.timestamp && (
                          <span className="message-time">
                            {new Date(message.timestamp).toLocaleTimeString()}
                          </span>
                        )}
                      </div>
                      <div className="message-content">{message.content}</div>
                    </div>
                  );
                })
              )}
            </div>
            {showConversationScrollDown && (
              <button
                type="button"
                className="scroll-to-bottom-btn"
                onClick={scrollConversationToBottom}
                title="Scroll to bottom"
                aria-label="Scroll to bottom"
              >
                <FaChevronDown />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default ConversationView;
