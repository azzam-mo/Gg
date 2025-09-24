/**
 * **CRITICAL FIX**: Escapes characters for Telegram's MarkdownV2 format.
 * This prevents the "can't parse entities" error.
 * @param {string} text The text to escape.
 * @returns {string} The escaped text.
 */
function escapeMarkdownV2(text) {
    if (!text) return '';
    const specialChars = ['_', '*', '[', ']', '(', ')', '~', '`', '>', '#', '+', '-', '=', '|', '{', '}', '.', '!'];
    let escapedText = text;
    for (const char of specialChars) {
        escapedText = escapedText.replace(new RegExp(`\\${char}`, 'g'), `\\${char}`);
    }
    return escapedText;
}

module.exports = { escapeMarkdownV2 };