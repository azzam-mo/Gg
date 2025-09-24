const fs = require('fs');
const path = require('path');

const TEMP_DIR = path.join(__dirname, '../temp');
if (!fs.existsSync(TEMP_DIR)) {
    fs.mkdirSync(TEMP_DIR);
}

/**
 * Splits a long message into multiple smaller messages and sends them sequentially.
 * @param {object} ctx - The Telegraf context object.
 * @param {string} text - The text to send.
 * @param {object} extra - Extra parameters for the Telegraf reply function.
 */
async function sendLongMessage(ctx, text, extra = {}) {
    const limit = 4096;
    if (text.length <= limit) {
        return ctx.reply(text, extra);
    }
    const lines = text.split('\n');
    let currentChunk = '';
    for (const line of lines) {
        if (currentChunk.length + line.length + 1 > limit) {
            await ctx.reply(currentChunk, extra);
            currentChunk = '';
        }
        currentChunk += line + '\n';
    }
    if (currentChunk.trim()) {
        await ctx.reply(currentChunk, extra);
    }
}

/**
 * Sends a block of text as a .txt file to the user.
 * @param {object} bot - The Telegraf bot instance.
 * @param {number|string} chatId - The ID of the chat to send the file to.
 * @param {string} text - The text content of the file.
 * @param {string} fileName - The desired name for the file.
 * @param {object} extraOptions - Extra options for the sendDocument method.
 * @returns
 */
async function sendTextAsFile(bot, chatId, text, fileName, extraOptions = {}) {
    const tempFilePath = path.join(TEMP_DIR, path.basename(fileName));
    try {
        fs.writeFileSync(tempFilePath, text);
        return await bot.telegram.sendDocument(chatId, { source: tempFilePath }, extraOptions);
    } finally {
        if (fs.existsSync(tempFilePath)) fs.unlinkSync(tempFilePath);
    }
}


module.exports = {
    sendLongMessage,
    sendTextAsFile,
};