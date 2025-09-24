/**
 * Centralized error handler for API calls.
 * @param {Error} error - The error object.
 * @param {object} ctx - The Telegraf context object.
 * @param {object} [statusMessage] - An optional message object to edit with the error.
 */
async function handleApiError(error, ctx, statusMessage) {
    console.error(`Error for chat ${ctx.chat.id}:`, error.message);
    let userMessage = 'حدث خطأ فني أثناء معالجة طلبك.';

    if (error.message) {
        if (error.message.includes('429') || error.message.toLowerCase().includes('quota')) {
            userMessage = '⚠️ عذرًا، لقد استهلكنا الحد الأقصى من الطلبات المجانية اليوم.';
        } else if (error.message.includes('bad XRef entry')) {
            userMessage = '⚠️ عذرًا، يبدو أن ملف الـ PDF هذا تالف أو غير مدعوم. هل يمكنك تجربة ملف آخر؟';
        } else if (error.message.includes('Could not find the file')) {
            userMessage = '⚠️ خطأ في الخادم المحلي. لم أتمكن من العثور على الملف. يرجى التأكد من أن `telegram-bot-api` يعمل بشكل صحيح.';
        }
    }

    try {
        if (statusMessage) {
            await ctx.telegram.editMessageText(ctx.chat.id, statusMessage.message_id, undefined, userMessage);
        } else {
            await ctx.reply(userMessage);
        }
    } catch (e) {
        console.error("Failed to send error message to user:", e.message);
        await ctx.reply(userMessage).catch(fallbackError => console.error("Fallback reply also failed:", fallbackError.message));
    }
}

module.exports = { handleApiError };