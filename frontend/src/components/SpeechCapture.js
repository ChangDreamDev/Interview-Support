import React, { useState, useEffect, useRef, useCallback, forwardRef, useImperativeHandle } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import './SpeechCapture.css';
import { FaMicrophone, FaCircle, FaExclamationTriangle } from 'react-icons/fa';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';
const IS_ELECTRON = /electron/i.test(window.navigator.userAgent);
const CHUNK_MS = 3000;
const MIN_AUDIO_BYTES = 1000;
const MAX_AUDIO_BYTES = 8 * 1024 * 1024;

function getSupportedMimeType() {
  const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
  return types.find((type) => MediaRecorder.isTypeSupported(type)) || '';
}

function getExtensionForMimeType(mimeType) {
  if (mimeType.includes('ogg')) return 'ogg';
  if (mimeType.includes('mp4')) return 'mp4';
  return 'webm';
}

function SpeechCapture({
  interviewId,
  isRecording,
  onRecordingChange,
  onTranscript,
  mode = 'auto',
  isInterviewStarted,
  isProcessing = false,
  onAskQuestion,
  portalTarget = null
}, ref) {
  const [transcript, setTranscript] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [systemAudioActive, setSystemAudioActive] = useState(false);
  const [recognitionError, setRecognitionError] = useState(null);
  const [usingBackendStt, setUsingBackendStt] = useState(IS_ELECTRON);

  const userRecognitionRef = useRef(null);
  const systemAudioStreamRef = useRef(null);
  const micStreamRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const recorderChunksRef = useRef([]);
  const chunkIntervalRef = useRef(null);
  const recorderMimeTypeRef = useRef('audio/webm');
  const isListeningRef = useRef(false);
  const isRecognitionActiveRef = useRef(false);
  const startInProgressRef = useRef(false);
  const useBackendSttRef = useRef(IS_ELECTRON);
  const isTranscribingRef = useRef(false);
  const modeRef = useRef(mode);
  const onTranscriptRef = useRef(onTranscript);
  const networkRetryTimeoutRef = useRef(null);
  const lastRecognitionErrorRef = useRef(null);
  const recordingPausedByUserRef = useRef(false);
  const isInterviewStartedRef = useRef(isInterviewStarted);
  const isShuttingDownRef = useRef(false);

  const safeStartRecognition = useCallback((recognition) => {
    if (!recognition || isRecognitionActiveRef.current) {
      return isRecognitionActiveRef.current;
    }

    try {
      recognition.start();
      isRecognitionActiveRef.current = true;
      return true;
    } catch (error) {
      if (error?.name === 'InvalidStateError') {
        isRecognitionActiveRef.current = true;
        return true;
      }
      throw error;
    }
  }, []);

  const safeStopRecognition = useCallback((recognition) => {
    if (!recognition) return;

    if (networkRetryTimeoutRef.current) {
      clearTimeout(networkRetryTimeoutRef.current);
      networkRetryTimeoutRef.current = null;
    }

    isRecognitionActiveRef.current = false;

    try {
      recognition.stop();
    } catch (error) {
      // ignore stop errors when recognition is already stopped
    }
  }, []);

  const stopBackendRecording = useCallback(() => {
    isShuttingDownRef.current = true;

    if (chunkIntervalRef.current) {
      clearInterval(chunkIntervalRef.current);
      chunkIntervalRef.current = null;
    }

    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.ondataavailable = null;
      mediaRecorderRef.current.onstop = null;

      if (mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch (error) {
          // ignore
        }
      }
    }
    mediaRecorderRef.current = null;
    recorderChunksRef.current = [];

    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((track) => track.stop());
      micStreamRef.current = null;
    }
  }, []);

  const sendAudioChunk = useCallback(async (blob, extension = 'webm') => {
    if (
      !interviewId ||
      !isInterviewStartedRef.current ||
      !isListeningRef.current ||
      isShuttingDownRef.current ||
      blob.size < MIN_AUDIO_BYTES ||
      blob.size > MAX_AUDIO_BYTES
    ) {
      return;
    }

    if (isTranscribingRef.current) {
      return;
    }

    isTranscribingRef.current = true;

    try {
      const formData = new FormData();
      formData.append('audio', blob, `recording.${extension}`);

      const response = await axios.post(
        `${API_BASE_URL}/interviews/${interviewId}/transcribe`,
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );

      const text = response.data?.text?.trim();
      if (text) {
        setTranscript(text);
        onTranscriptRef.current(text, 'user', modeRef.current);
        setTranscript('');
      }
      setRecognitionError(null);
    } catch (error) {
      console.error('Error transcribing audio:', error);
      setRecognitionError('Cloud transcription failed. Check that the backend and AI service are running.');
    } finally {
      isTranscribingRef.current = false;
    }
  }, [interviewId]);

  const startBackendRecording = useCallback(async () => {
    isShuttingDownRef.current = false;
    useBackendSttRef.current = true;
    setUsingBackendStt(true);
    setRecognitionError(null);

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    micStreamRef.current = stream;

    const mimeType = getSupportedMimeType();
    if (!mimeType) {
      throw new Error('No supported audio recording format found in this browser.');
    }

    recorderMimeTypeRef.current = mimeType;
    const extension = getExtensionForMimeType(mimeType);

    const recorder = new MediaRecorder(stream, { mimeType });
    mediaRecorderRef.current = recorder;
    recorderChunksRef.current = [];

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        recorderChunksRef.current.push(event.data);
      }
    };

    recorder.onstop = async () => {
      if (isShuttingDownRef.current || !isListeningRef.current || !isInterviewStartedRef.current) {
        return;
      }

      const chunks = recorderChunksRef.current;
      recorderChunksRef.current = [];

      if (chunks.length > 0) {
        const blob = new Blob(chunks, { type: mimeType });
        await sendAudioChunk(blob, extension);
      }

      if (
        !isShuttingDownRef.current &&
        isListeningRef.current &&
        isInterviewStartedRef.current &&
        !recordingPausedByUserRef.current &&
        mediaRecorderRef.current === recorder &&
        recorder.state === 'inactive'
      ) {
        try {
          recorder.start();
        } catch (error) {
          console.error('Error restarting audio recorder:', error);
        }
      }
    };

    recorder.start();

    chunkIntervalRef.current = setInterval(() => {
      if (
        isShuttingDownRef.current ||
        !isListeningRef.current ||
        !isInterviewStartedRef.current ||
        recorder.state !== 'recording'
      ) {
        return;
      }

      try {
        recorder.requestData();
      } catch (error) {
        // ignore
      }
      recorder.stop();
    }, CHUNK_MS);
  }, [sendAudioChunk]);

  const switchToBackendStt = useCallback(async () => {
    if (useBackendSttRef.current) return;

    if (userRecognitionRef.current) {
      safeStopRecognition(userRecognitionRef.current);
    }

    try {
      await startBackendRecording();
    } catch (error) {
      console.error('Error starting backend transcription:', error);
      setRecognitionError('Could not start cloud transcription. Please type messages manually.');
    }
  }, [safeStopRecognition, startBackendRecording]);

  useEffect(() => {
    isInterviewStartedRef.current = isInterviewStarted;
  }, [isInterviewStarted]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  useEffect(() => {
    isListeningRef.current = isListening;
  }, [isListening]);

  const scheduleRecognitionRestart = useCallback((recognition, delayMs = 1000) => {
    if (!isListeningRef.current || !recognition || networkRetryTimeoutRef.current || useBackendSttRef.current) {
      return;
    }

    networkRetryTimeoutRef.current = setTimeout(() => {
      networkRetryTimeoutRef.current = null;
      if (!isListeningRef.current || !recognition || useBackendSttRef.current) return;

      try {
        safeStartRecognition(recognition);
        setRecognitionError(null);
      } catch (error) {
        console.error('Error restarting recognition:', error);
      }
    }, delayMs);
  }, [safeStartRecognition]);

  // Initialize browser speech recognition (Chrome only; not used in Electron)
  useEffect(() => {
    if (IS_ELECTRON || !('webkitSpeechRecognition' in window || 'SpeechRecognition' in window)) {
      return undefined;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    recognition.onresult = (event) => {
      let interimTranscript = '';
      let finalTranscript = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const text = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalTranscript += `${text} `;
        } else {
          interimTranscript += text;
        }
      }

      if (interimTranscript) {
        setTranscript(interimTranscript);
      }

      if (finalTranscript.trim()) {
        onTranscriptRef.current(finalTranscript.trim(), 'user', modeRef.current);
        setTranscript('');
      }
    };

    recognition.onerror = (event) => {
      if (event.error === 'no-speech' || event.error === 'aborted') {
        return;
      }

      isRecognitionActiveRef.current = false;
      lastRecognitionErrorRef.current = event.error;

      if (event.error === 'network') {
        switchToBackendStt();
        return;
      }

      if (event.error === 'not-allowed') {
        setRecognitionError('Microphone access was denied. Please allow microphone permission.');
        return;
      }

      console.error('Speech recognition error:', event.error);
    };

    recognition.onend = () => {
      isRecognitionActiveRef.current = false;

      if (!isListeningRef.current || useBackendSttRef.current) {
        return;
      }

      if (lastRecognitionErrorRef.current === 'network') {
        lastRecognitionErrorRef.current = null;
        return;
      }

      lastRecognitionErrorRef.current = null;
      scheduleRecognitionRestart(recognition, 500);
    };

    userRecognitionRef.current = recognition;

    return () => {
      if (networkRetryTimeoutRef.current) {
        clearTimeout(networkRetryTimeoutRef.current);
        networkRetryTimeoutRef.current = null;
      }
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      safeStopRecognition(recognition);
      userRecognitionRef.current = null;
    };
  }, [scheduleRecognitionRestart, safeStopRecognition, switchToBackendStt]);

  const captureSystemAudio = useCallback(async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false
        }
      });

      stream.getVideoTracks().forEach((track) => track.stop());

      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length === 0) {
        stream.getTracks().forEach((track) => track.stop());
        return false;
      }

      systemAudioStreamRef.current = stream;
      setSystemAudioActive(true);

      audioTracks[0].onended = () => {
        systemAudioStreamRef.current = null;
        setSystemAudioActive(false);
      };

      return true;
    } catch (error) {
      setSystemAudioActive(false);
      return false;
    }
  }, []);

  const startRecording = useCallback(async () => {
    if (isListeningRef.current || startInProgressRef.current || !isInterviewStartedRef.current) return;

    isShuttingDownRef.current = false;
    recordingPausedByUserRef.current = false;
    startInProgressRef.current = true;
    setRecognitionError(null);

    try {
      setIsListening(true);
      isListeningRef.current = true;
      onRecordingChange(true);
      setTranscript('');

      if (useBackendSttRef.current) {
        await startBackendRecording();
      } else if (userRecognitionRef.current) {
        if (navigator.mediaDevices?.getUserMedia) {
          const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          micStream.getTracks().forEach((track) => track.stop());
        }
        safeStartRecognition(userRecognitionRef.current);
      } else {
        await startBackendRecording();
      }

      captureSystemAudio();
    } catch (error) {
      console.error('Error starting recognition:', error);
      isListeningRef.current = false;
      setIsListening(false);
      onRecordingChange(false);
      setRecognitionError('Could not start speech recognition. Please check microphone permissions.');
    } finally {
      startInProgressRef.current = false;
    }
  }, [captureSystemAudio, onRecordingChange, safeStartRecognition, startBackendRecording]);

  const stopRecording = useCallback((userInitiated = false) => {
    try {
      if (userInitiated) {
        recordingPausedByUserRef.current = true;
      }
      isListeningRef.current = false;

      if (userRecognitionRef.current) {
        safeStopRecognition(userRecognitionRef.current);
      }
      stopBackendRecording();
      if (systemAudioStreamRef.current) {
        systemAudioStreamRef.current.getTracks().forEach((track) => track.stop());
        systemAudioStreamRef.current = null;
      }
      setSystemAudioActive(false);
      setIsListening(false);
      lastRecognitionErrorRef.current = null;
      onRecordingChange(false);
      setRecognitionError(null);
    } catch (error) {
      console.error('Error stopping recording:', error);
    }
  }, [onRecordingChange, safeStopRecognition, stopBackendRecording]);

  const startRecordingRef = useRef(startRecording);
  const stopRecordingRef = useRef(stopRecording);
  startRecordingRef.current = startRecording;
  stopRecordingRef.current = stopRecording;

  useEffect(() => {
    if (isInterviewStarted) {
      recordingPausedByUserRef.current = false;
      if (!isListeningRef.current) {
        startRecordingRef.current();
      }
    } else {
      stopRecordingRef.current(false);
    }
  }, [isInterviewStarted]);

  useEffect(() => {
    return () => {
      isListeningRef.current = false;
      isInterviewStartedRef.current = false;
      stopRecordingRef.current(false);
    };
  }, []);

  useImperativeHandle(ref, () => ({
    startRecording,
    stopRecording: () => stopRecording(true),
  }), [startRecording, stopRecording]);

  const handleSubmit = useCallback(async () => {
    const text = transcript.trim();
    if (!text || !isInterviewStarted || isSubmitting || isProcessing) return;

    setIsSubmitting(true);
    try {
      if (onAskQuestion) {
        await onAskQuestion(text);
      } else {
        await onTranscript(text, 'user', mode);
      }
      setTranscript('');
    } catch (error) {
      console.error('Error submitting:', error);
    } finally {
      setIsSubmitting(false);
    }
  }, [
    transcript,
    mode,
    isInterviewStarted,
    isSubmitting,
    isProcessing,
    onTranscript,
    onAskQuestion
  ]);

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  useEffect(() => {
    const handleGlobalKeyPress = (e) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'g' || e.key === 'Enter')) {
        e.preventDefault();
        handleSubmit();
      }
    };

    window.addEventListener('keydown', handleGlobalKeyPress);
    return () => window.removeEventListener('keydown', handleGlobalKeyPress);
  }, [handleSubmit]);

  const aiSuggestionsInputPanel = portalTarget
    ? createPortal(
        <div className="transcript-area">
          {mode === 'manual' ? (
            <div className="manual-mode-info">
              <p className="info-text">
                <strong>Manual Mode:</strong> Paste conversation history here, then press <kbd>Enter</kbd> or click the button to get an AI suggestion.
              </p>
            </div>
          ) : (
            <div className="manual-mode-info">
              <p className="info-text">
                Type a question or paste conversation history here, then press <kbd>Enter</kbd> to get AI suggestions.
              </p>
            </div>
          )}
          <textarea
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder={
              mode === 'manual'
                ? 'Paste conversation history here...'
                : 'Type a question or paste conversation history for AI suggestions...'
            }
            rows={5}
            disabled={!isInterviewStarted || isProcessing || isSubmitting}
          />
          <div className="transcript-actions">
            <button
              type="button"
              className="submit-btn"
              onClick={handleSubmit}
              disabled={!transcript.trim() || !isInterviewStarted || isProcessing || isSubmitting}
              title={mode === 'manual' ? 'Get AI suggestion (Enter)' : 'Send (Enter)'}
            >
              {isSubmitting ? 'Processing...' : mode === 'manual' ? 'Generate Answer' : 'Send'}
            </button>
          </div>
        </div>,
        portalTarget
      )
    : null;

  const showWarnings = recognitionError
    || (!IS_ELECTRON && !('webkitSpeechRecognition' in window || 'SpeechRecognition' in window));

  if (!aiSuggestionsInputPanel && !showWarnings) {
    return null;
  }

  return (
    <>
      {aiSuggestionsInputPanel}
      {showWarnings && (
        <div className={`speech-capture ${isInterviewStarted ? '' : 'speech-capture-hidden'}`}>
          {recognitionError && (
            <div className="warning">
              <FaExclamationTriangle /> {recognitionError}
            </div>
          )}
          {!IS_ELECTRON && !('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) && (
            <div className="warning">
              <FaExclamationTriangle /> Speech recognition is not supported in this browser. Cloud transcription will be used instead.
            </div>
          )}
        </div>
      )}
    </>
  );
}

export default forwardRef(SpeechCapture);
