const fs = require('fs-extra');
const path = require('path');
const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');

// Read file content based on extension
async function readFileContent(filePath) {
  try {
    const ext = path.extname(filePath).toLowerCase();
    const buffer = await fs.readFile(filePath);

    switch (ext) {
      case '.txt':
      case '.md':
        return buffer.toString('utf-8');

      case '.pdf':
        const pdfData = await pdfParse(buffer);
        return pdfData.text;

      case '.docx':
        const docxResult = await mammoth.extractRawText({ buffer });
        return docxResult.value;

      case '.doc':
        // .doc files require additional libraries
        return '[.doc files are not fully supported. Please convert to .docx or .pdf]';

      default:
        // Try to read as text
        try {
          return buffer.toString('utf-8');
        } catch (e) {
          return `[Binary file: ${path.basename(filePath)}]`;
        }
    }
  } catch (error) {
    console.error('Error reading file:', error);
    throw error;
  }
}

// Split content into pages (by double newlines or approximate page size)
function splitIntoPages(content, approximatePageSize = 3000) {
  const pages = [];
  
  // First try splitting by double newlines (paragraph breaks)
  const paragraphs = content.split(/\n\n+/);
  
  let currentPage = '';
  for (const paragraph of paragraphs) {
    // If adding this paragraph would exceed page size, start a new page
    if (currentPage && (currentPage.length + paragraph.length) > approximatePageSize) {
      pages.push(currentPage.trim());
      currentPage = paragraph;
    } else {
      currentPage += (currentPage ? '\n\n' : '') + paragraph;
    }
  }
  
  // Add the last page
  if (currentPage.trim()) {
    pages.push(currentPage.trim());
  }
  
  // If no pages were created (no double newlines), split by single newlines
  if (pages.length === 0) {
    const lines = content.split('\n');
    currentPage = '';
    for (const line of lines) {
      if (currentPage && (currentPage.length + line.length) > approximatePageSize) {
        pages.push(currentPage.trim());
        currentPage = line;
      } else {
        currentPage += (currentPage ? '\n' : '') + line;
      }
    }
    if (currentPage.trim()) {
      pages.push(currentPage.trim());
    }
  }
  
  return pages.length > 0 ? pages : [content];
}

// Process multiple files
async function processFiles(files) {
  const processedFiles = [];

  for (const file of files) {
    try {
      const content = await readFileContent(file.path);
      // Split content into pages
      const pages = splitIntoPages(content);
      
      processedFiles.push({
        id: file.filename,
        filename: file.originalname,
        path: file.path,
        content: content, // Keep full content for compatibility
        pages: pages, // Add pages array
        size: content.length
      });
    } catch (error) {
      console.error(`Error processing file ${file.originalname}:`, error);
      processedFiles.push({
        id: file.filename,
        filename: file.originalname,
        path: file.path,
        content: '',
        pages: [],
        error: error.message
      });
    }
  }

  return processedFiles;
}

module.exports = {
  readFileContent,
  processFiles
};

