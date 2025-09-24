const { GoogleGenerativeAI, HarmCategory, HarmBlockThreshold } = require('@google/generative-ai');

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

if (!GEMINI_API_KEY) {
    console.error('❌ [FATAL] Gemini API key is missing! Check .env file for GEMINI_API_KEY.');
    // We don't process.exit(1) here to allow the bot to run even if AI features are disabled.
    // The error will be caught where generateContent is called.
}

const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);
const safetySettings = [
    { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
    { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
    { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
    { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
];
const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash", safetySettings });

/**
 * Generates content using the Gemini AI model.
 * @param {Array<string|object>} promptParts - The parts of the prompt to send to the model.
 * @returns {Promise<string>} The generated text.
 */
async function generateContent(promptParts) {
    if (!GEMINI_API_KEY) {
        throw new Error("GEMINI_API_KEY is not configured.");
    }
    try {
        const result = await model.generateContent(promptParts);
        return result.response.text();
    } catch (error) {
        console.error("Error in generateContent:", error);
        // Re-throw the error to be caught by the calling function's error handler
        throw error;
    }
}

module.exports = { generateContent };