const { escapeMarkdownV2 } = require('./markdown');

/**
 * Sends the current quiz question to the user.
 * @param {object} ctx - The Telegraf context object.
 */
function sendQuestion(ctx) {
    const session = ctx.session.quiz;
    if (!session || !session.questions || !session.questions[session.index]) return;

    const q = session.questions[session.index];
    const optionsText = Array.isArray(q.options) ? q.options.join("\n") : "No options available.";

    ctx.reply(
        `*سؤال ${session.index + 1} من ${session.questions.length}:*\n\n${escapeMarkdownV2(q.question)}\n\n${escapeMarkdownV2(optionsText)}\n\n✍️ *اكتب الحرف الصحيح فقط (أ، ب، ج، أو د)*`,
        { parse_mode: 'MarkdownV2' }
    );
}

module.exports = { sendQuestion };