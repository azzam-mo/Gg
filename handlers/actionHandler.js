const path = require('path');
const { Markup } = require('telegraf');
const { escapeMarkdownV2 } = require('../utils/markdown');
const { handleApiError } = require('./errorHandler');
const { generateContent } = require('../services/ai');
const { sendLongMessage, sendTextAsFile } = require('../utils/messaging');
const { readDb } = require('../utils/database');
const { sendQuestion } = require('../utils/quiz');

// Helper to check for session data
const ensureDocumentInSession = (ctx) => {
    if (!ctx.session || !ctx.session.document || !ctx.session.document.text) {
        ctx.reply('عذرًا، انتهت صلاحية الجلسة أو لم يتم العثور على نص. يرجى إرسال الملف مرة أخرى.');
        ctx.answerCbQuery();
        return false;
    }
    return true;
};

// --- Main Action Handlers ---

const getFullText = async (ctx) => {
    await ctx.answerCbQuery();
    if (!ensureDocumentInSession(ctx)) return;

    const { text, originalFileName } = ctx.session.document;
    const txtFileName = `FullText_${path.parse(originalFileName || 'file').name}.txt`;
    await sendTextAsFile(ctx.telegram, ctx.chat.id, text, txtFileName);
};

const summarizeText = async (ctx) => {
    await ctx.answerCbQuery();
    if (!ensureDocumentInSession(ctx)) return;

    let processingMessage;
    try {
        processingMessage = await ctx.reply(`⏳ جاري إنشاء الشرح المنظم...`);
        const { text } = ctx.session.document;
        const prompt = `أنت أستاذ جامعي متخصص. قم بشرح النص التالي بطريقة منظمة وعميقة، مع التركيز على المفاهيم الأساسية وتقديمها في شكل نقاط واضحة ومترابطة. استخدم تنسيق Markdown (مثل العناوين والنقاط) لتسهيل القراءة. النص هو:\n\n---\n${text}\n---`;

        const resultText = await generateContent([prompt]);

        await ctx.deleteMessage(processingMessage.message_id);
        await sendLongMessage(ctx, escapeMarkdownV2(resultText), { parse_mode: 'MarkdownV2' });
    } catch (error) {
        await handleApiError(error, ctx, processingMessage);
    }
};

const generateQuestionsFile = async (ctx) => {
    await ctx.answerCbQuery();
    if (!ensureDocumentInSession(ctx)) return;

    let processingMessage;
    try {
        processingMessage = await ctx.reply(`⏳ جاري إنشاء ملف الأسئلة...`);
        const { text, originalFileName } = ctx.session.document;
        const prompt = `أنت خبير في وضع أسئلة الاختبارات. بناءً على النص التالي، قم بإنشاء 20 سؤالاً متنوعًا (اختيار من متعدد، أسئلة مقالية، صح وخطأ) مع إجاباتها النموذجية. يجب أن تغطي الأسئلة جميع جوانب النص. النص هو:\n\n---\n${text}\n---`;

        const resultText = await generateContent([prompt]);

        await ctx.deleteMessage(processingMessage.message_id);
        const txtFileName = `Questions_${path.parse(originalFileName || 'file').name}.txt`;
        await sendTextAsFile(ctx.telegram, ctx.chat.id, resultText, txtFileName);
    } catch (error) {
        await handleApiError(error, ctx, processingMessage);
    }
};

// --- Quiz Feature Handlers ---

const generateQuizInteractive = async (ctx) => {
    await ctx.answerCbQuery();
    if (!ensureDocumentInSession(ctx)) return;

    const chatId = ctx.chat.id;
    let processingMessage;
    try {
        processingMessage = await ctx.reply('⏳ [1/2] جاري تحليل النص لإنشاء الاختبار...');
        const { text } = ctx.session.document;
        const prompt = `Based on the following text, generate a JSON array of 5 multiple-choice questions. Each question MUST have a "question" field (string), an "options" field (array of 4 strings like "A) Option"), and an "answer" field (string, which is ONLY the correct letter like "A", "B", "C", or "D"). Ensure the JSON is valid. Text: \n\n---\n${text}\n---`;

        await ctx.telegram.editMessageText(chatId, processingMessage.message_id, undefined, '⏳ [2/2] جاري التواصل مع الذكاء الاصطناعي لصياغة الأسئلة...');

        const responseText = await generateContent([prompt]);
        let questions;

        try {
            const jsonMatch = responseText.match(/```json\n([\s\S]*?)\n```/);
            const jsonString = jsonMatch ? jsonMatch[1] : responseText;
            questions = JSON.parse(jsonString);

            if (!Array.isArray(questions) || questions.length === 0 || !questions[0].question || !questions[0].options || !questions[0].answer) {
                throw new Error("Invalid questions format received from AI.");
            }
        } catch (e) {
            console.error("Failed to parse or validate quiz JSON:", e);
            console.error("AI Response was:", responseText);
            await ctx.telegram.editMessageText(chatId, processingMessage.message_id, undefined, 'عذرًا، لم أتمكن من إنشاء اختبار. قد تكون استجابة الذكاء الاصطناعي غير صالحة.');
            return;
        }

        ctx.session.quiz = { index: 0, score: 0, questions };

        await ctx.deleteMessage(processingMessage.message_id);
        await ctx.reply("🚀 بدأنا الاختبار! جاوب على الأسئلة التالية:");
        sendQuestion(ctx);

    } catch (error) {
        await handleApiError(error, ctx, processingMessage);
    }
};

// --- Retrieve File Handler ---

const retrieveFile = async (ctx) => {
    await ctx.answerCbQuery();
    const fileMessageId = ctx.match[1];
    const db = readDb();
    const userData = db[`user_${ctx.from.id}`];

    if (!userData || !userData.files) {
        return ctx.reply('لم يتم العثور على ملفات لك.');
    }

    const fileData = userData.files.find(f => f.archiveMessageId == fileMessageId);

    if (!fileData) {
        return ctx.reply('لم يتم العثور على بيانات الملف.');
    }

    try {
        // We need to fetch the archived text content
        const archivedText = await ctx.telegram.getFile(fileData.textArchiveMessageId);
        // This part is tricky with a public bot API, as it requires direct file access.
        // For now, we assume a local bot API server setup where file_path is accessible.
        // A more robust solution would download the file via getFileLink.
        const localFilePath = archivedText.file_path;
        const extractedText = fs.readFileSync(localFilePath, 'utf-8');

        ctx.session.document = { text: extractedText, originalFileName: fileData.originalFileName };

        await ctx.reply('✅ Content retrieved successfully!', Markup.inlineKeyboard([
            [Markup.button.callback('🎓 شرح منظم', 'summarize_text')],
            [Markup.button.callback('❓ إنشاء أسئلة (ملف)', 'generate_questions_file')],
            [Markup.button.callback('🧠 إنشاء اختبار تفاعلي', 'generate_quiz_interactive')],
            [Markup.button.callback('📝 عرض النص الكامل', 'get_text')]
        ]));
    } catch (error) {
        console.error("Error retrieving file content:", error);
        await ctx.reply('عذرًا، حدث خطأ أثناء استرجاع محتوى الملف.');
    }
};


module.exports = (bot) => {
    bot.action('get_text', getFullText);
    bot.action('summarize_text', summarizeText);
    bot.action('generate_questions_file', generateQuestionsFile);
    bot.action('generate_quiz_interactive', generateQuizInteractive);
    bot.action(/retrieve_(.+)/, retrieveFile);
};