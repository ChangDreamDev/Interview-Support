import React, { useState, useEffect } from 'react';
import './PreInterviewContent.css';

function PreInterviewContent({ content, onChange }) {
  const [text, setText] = useState(content || '');

  useEffect(() => {
    setText(content || '');
  }, [content]);

  const handleChange = (e) => {
    const newText = e.target.value;
    setText(newText);
    onChange(newText);
  };

  return (
    <div className="pre-interview-content">
      <label htmlFor="pre-interview-textarea">
        Pre-Interview Notes
      </label>
      <textarea
        id="pre-interview-textarea"
        value={text}
        onChange={handleChange}
        placeholder="Enter any notes, key points, or information you want the AI to remember during the interview..."
        rows={8}
      />
    </div>
  );
}

export default PreInterviewContent;

