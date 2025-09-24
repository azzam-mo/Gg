const { escapeMarkdownV2 } = require('../utils/markdown');
const { sendQuestion } = require('../utils/quiz');

const handleTextMessage = async (ctx) => {
    // Ignore commands
    if (ctx.message.text.startsWith('/')) return;

    // Check for an active quiz session
    const session = ctx.session.quiz;
    if (!session) return;

    const userAnswer = ctx.message.text.trim().replace(/[.)]/g, '').toUpperCase();
    const currentQ = session.questions[session.index];

    if (!currentQ || !currentQ.answer) {
        // Should not happen, but a good safeguard
        delete ctx.session.quiz;
        return ctx.reply('حدث خطأ في جلسة الاختبار. تم إنهاؤها.');
    }

    const correctAnswer = currentQ.answer.trim().replace(/[.)]/g, '').toUpperCase();

    if (userAnswer === correctAnswer) {
        session.score++;
        await ctx.reply("✅ إجابة صحيحة!");
    } else {
        await ctx.reply(`❌ إجابة خاطئة. الإجابة الصحيحة هي: *${escapeMarkdownV2(correctAnswer)}*`, { parse_mode: 'MarkdownV2' });
    }

    session.index++;

    if (session.index < session.questions.length) {
        sendQuestion(ctx);
    } else {
        await ctx.reply(`🎉 *انتهى الاختبار!*\n\nنتيجتك النهائية: *${session.score}* من *${session.questions.length}*`, { parse_mode: 'MarkdownV2' });
        delete ctx.session.quiz; // End the quiz session
    }
};

module.exports = (bot) => {
    bot.on('text', handleTextMessage);
};