const pdf = require('pdf-parse');
const mammoth = require('mammoth');
const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');

/**
 * Extracts text from a file based on its MIME type and extension.
 * @param {string} localFilePath - The local path to the file.
 *
 * @param {string} mimeType - The MIME type of the file.
 * @param {string} fileName - The original name of the file.
 * @returns {Promise<string>} The extracted text.
 */
async function extractTextFromFile(localFilePath, mimeType, fileName) {
    const fileExtension = path.extname(fileName).toLowerCase();

    if (mimeType === 'application/pdf' || fileExtension === '.pdf') {
        const data = await pdf(localFilePath).catch(pdfError => {
            console.error("[PDF_PARSE_ERROR] Failed to parse PDF:", pdfError.message);
            throw new Error(`bad XRef entry: ${pdfError.message}`);
        });
        return data.text;
    }

    if (['.docx', '.doc'].includes(fileExtension)) {
        const { value } = await mammoth.extractRawText({ path: localFilePath });
        return value;
    }

    if (['.pptx', '.ppsx'].includes(fileExtension)) {
        return new Promise((resolve, reject) => {
            exec(`python parser.py "${localFilePath}"`, (err, stdout) => {
                if (err) {
                    console.error("Error executing python parser:", err);
                    return reject(new Error("Failed to parse PowerPoint file."));
                }
                resolve(stdout);
            });
        });
    }

    if (mimeType.startsWith('text/')) {
        return fs.readFileSync(localFilePath, 'utf-8');
    }

    // Image and audio are handled by the AI service, so we don't handle them here.
    // If we reach this point, the file type is unsupported by this parser.
    throw new Error(`Unsupported file type for standard parsing: ${fileName}`);
}

module.exports = { extractTextFromFile };