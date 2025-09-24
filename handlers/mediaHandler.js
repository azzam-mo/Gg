const fs = require('fs');
const path = require('path');
const { Markup } = require('telegraf');
const { escapeMarkdownV2 } = require('../utils/markdown');
const { handleApiError } = require('./errorHandler');
const { generateContent } = require('../services/ai');
const { extractTextFromFile } = require('../services/parser');
const { addUserFile } = require('../utils/database');
const { sendTextAsFile } = require('../utils/messaging');

const ARCHIVE_CHANNEL_ID = process.env.ARCHIVE_CHANNEL_ID;

const handleMedia = async (ctx) => {
    // Ensure session properties exist
    ctx.session.lecture ??= null;

    const chatId = ctx.chat.id;
    let fileId, mimeType, fileName, fileSize;

    if (ctx.message.document) { ({ file_id: fileId, mime_type: mimeType, file_name: fileName, file_size: fileSize } = ctx.message.document); }
    else if (ctx.message.audio) { ({ file_id: fileId, mime_type: mimeType, file_name: fileName, file_size: fileSize } = ctx.message.audio); fileName = fileName || 'audio.mp3'; }
    else if (ctx.message.voice) { ({ file_id: fileId, mime_type: mimeType, file_size: fileSize } = ctx.message.voice); fileName = `voice_message_${ctx.message.message_id}.ogg`; }
    else if (ctx.message.photo) { const photo = ctx.message.photo[ctx.message.photo.length - 1]; ({ file_id: fileId, file_size: fileSize } = photo); mimeType = 'image/jpeg'; fileName = `photo_${ctx.message.message_id}.jpg`; }
    else { return; }

    if (fileSize > 20 * 1024 * 1024) { // 20 MB limit
        return ctx.reply('عذرًا، حجم الملف يتجاوز الحد المسموح به (20 ميجابايت).');
    }

    let statusMessage;
    try {
        statusMessage = await ctx.reply(`⏳ [1/3] جاري الحصول على معلومات الملف: *${escapeMarkdownV2(fileName)}*...`, { parse_mode: 'MarkdownV2' });

        const file = await ctx.telegram.getFile(fileId);
        const localFilePath = file.file_path; // This assumes a local bot API server is running

        if (!localFilePath || !fs.existsSync(localFilePath)) {
            throw new Error("Could not find the file on the local server. Is the Bot API running correctly?");
        }

        await ctx.telegram.editMessageText(chatId, statusMessage.message_id, undefined, `⏳ [2/3] جاري استخراج النص من *${escapeMarkdownV2(fileName)}*...`, { parse_mode: 'MarkdownV2' });

        let extractedText = '';
        if (mimeType.startsWith('image/')) {
            const imagePart = { inlineData: { data: fs.readFileSync(localFilePath).toString("base64"), mimeType } };
            extractedText = await generateContent(["Extract all written text from this image.", imagePart]);
        } else if (mimeType.startsWith('audio/')) {
            await ctx.telegram.editMessageText(chatId, statusMessage.message_id, undefined, `🎤 [2/3] جارٍ تحويل الصوت إلى نص... قد يستغرق هذا بعض الوقت.`, { parse_mode: 'MarkdownV2' });
            const audioPart = { inlineData: { data: fs.readFileSync(localFilePath).toString("base64"), mimeType } };
            extractedText = await generateContent(["Please accurately transcribe the following audio recording.", audioPart]);
        } else {
            extractedText = await extractTextFromFile(localFilePath, mimeType, fileName);
        }

        await ctx.telegram.editMessageText(chatId, statusMessage.message_id, undefined, `✅ [3/3] تم استخراج النص بنجاح!`, { parse_mode: 'MarkdownV2' });

        if (!extractedText || extractedText.trim().length < 10) {
            const message = ctx.session.lecture ? `⚠️ لم يتم العثور على محتوى في *${escapeMarkdownV2(fileName)}*.` : 'لم أتمكن من استخراج محتوى كافٍ.';
            await ctx.telegram.editMessageText(chatId, statusMessage.message_id, undefined, message, { parse_mode: 'MarkdownV2' });
            return;
        }

        if (ctx.session.lecture) {
            ctx.session.lecture.texts.push(extractedText);
            if (!ctx.session.lecture.firstFileMessage && ARCHIVE_CHANNEL_ID) {
                ctx.session.lecture.firstFileMessage = await ctx.forwardMessage(ARCHIVE_CHANNEL_ID);
            }
            await ctx.telegram.editMessageText(chatId, statusMessage.message_id, undefined, `✅ تمت إضافة *${escapeMarkdownV2(fileName)}* بنجاح إلى المحاضرة.`, { parse_mode: 'MarkdownV2' });
        } else {
            // Store data in the user's session
            ctx.session.document = { text: extractedText, originalFileName: fileName };
            await ctx.deleteMessage(statusMessage.message_id);
            await ctx.reply(`*${escapeMarkdownV2(fileName)}* جاهز للمعالجة! اختر ما تريد:`, {
                parse_mode: 'MarkdownV2',
                ...Markup.inlineKeyboard([
                    [Markup.button.callback('🎓 شرح منظم', 'summarize_text')],
                    [Markup.button.callback('❓ إنشاء أسئلة (ملف)', 'generate_questions_file')],
                    [Markup.button.callback('🧠 إنشاء اختبار تفاعلي', 'generate_quiz_interactive')],
                    [Markup.button.callback('📝 عرض النص الكامل', 'get_text')]
                ])
            });
        }
    } catch (error) {
        await handleApiError(error, ctx, statusMessage);
    }
};

module.exports = (bot) => {
    bot.on('message', handleMedia);
};