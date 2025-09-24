// =================================================================
//      BOT.JS - v2.0 (Refactored for Stability and Maintainability)
// =================================================================

// 1. ===== ENV and LIBRARY IMPORTS =====
require('dotenv').config();
const { Telegraf, session } = require('telegraf');
const path = require('path');
const fs = require('fs');

// 2. ===== LOCAL MODULE IMPORTS =====
const commandHandler = require('./handlers/commandHandler');
const mediaHandler = require('./handlers/mediaHandler');
const actionHandler = require('./handlers/actionHandler');
const textHandler = require('./handlers/textHandler');

// 3. ===== CONFIGURATION and INITIALIZATION =====
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
if (!TELEGRAM_BOT_TOKEN) {
    console.error('❌ [FATAL] TELEGRAM_BOT_TOKEN is missing! Check your .env file.');
    process.exit(1);
}

// Ensure the temp directory exists
const TEMP_DIR = path.join(__dirname, 'temp');
if (!fs.existsSync(TEMP_DIR)) {
    fs.mkdirSync(TEMP_DIR);
}

const bot = new Telegraf(TELEGRAM_BOT_TOKEN, {
    // Assuming public API mode by default.
    // For local Bot API server, add: telegram: { apiRoot: 'http://localhost:8081' }
    handlerTimeout: 900_000, // 15 minutes
});

// 4. ===== MIDDLEWARE and HANDLERS =====

// Session middleware is used to store data per user.
// It automatically handles creating and loading the session for each incoming update.
bot.use(session({
    // Optional: Define a default session object.
    defaultSession: () => ({
        document: null, // To store extracted text and filename
        lecture: null,  // To store lecture session data
        quiz: null,     // To store active quiz data
    })
}));

// Register all our handlers from their respective modules
commandHandler(bot);
mediaHandler(bot);
actionHandler(bot);
textHandler(bot);

// 5. ===== LAUNCH AND ERROR HANDLING =====

// Generic error handler for Telegraf
bot.catch((err, ctx) => {
    console.error(`[TELEGRAF_ERROR] Uncaught error for ${ctx.updateType}`, err);
    ctx.reply('عذرًا، حدث خطأ غير متوقع. يرجى المحاولة مرة أخرى لاحقًا.').catch(() => {});
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('[FATAL] Unhandled Rejection at:', promise, 'reason:', reason);
});
process.on('uncaughtException', (err, origin) => {
    console.error('[FATAL] Uncaught Exception:', err, 'origin:', origin);
});

bot.launch().then(() => {
    console.log('✅ Bot v2.0 is connected and running.');
}).catch(err => {
    console.error('❌ Bot failed to launch:', err);
});

// Enable graceful stop
process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));