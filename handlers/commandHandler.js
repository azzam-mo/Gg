const { Markup } = require('telegraf');
const { escapeMarkdownV2 } = require('../utils/markdown');
const { readDb, addUserFile } = require('../utils/database');
const { sendTextAsFile } = require('../utils/messaging');

const ARCHIVE_CHANNEL_ID = process.env.ARCHIVE_CHANNEL_ID;

module.exports = (bot) => {
    bot.start((ctx) => ctx.reply('أهلاً بك! أرسل ملفًا للمعالجة، أو استخدم /quiz لبدء اختبار معلومات عامة.'));

    bot.help((ctx) => {
        const helpMessage = `
أهلاً بك في بوت المذاكرة المتقدم!

*الاستخدام العام:*
- أرسل أي ملف (PDF, Word, TXT, PPTX)، ملف صوتي، أو صورة تحتوي على نص.
- بعد معالجة الملف، استخدم الأزرار التفاعلية للتفاعل مع المحتوى.

*وضع المحاضرة (لتجميع عدة ملفات):*
1.  ابدأ جلسة باستخدام \`/startlecture اسم المحاضرة\`.
    *مثال: \`/startlecture مقدمة في الفيزياء\`*
2.  أرسل كل ملفاتك وصورك وملفاتك الصوتية.
3.  عندما تنتهي، استخدم أمر \`/endlecture\` لتجميع كل شيء في وحدة واحدة.

*الأوامر الرئيسية:*
/start - بدء البوت وعرض رسالة الترحيب.
/help - عرض هذه الرسالة.
/myfiles - عرض ملفاتك ومحاضراتك السابقة المحفوظة.
/quiz - بدء اختبار معلومات عامة سريع.
`;
        ctx.reply(helpMessage, { parse_mode: 'Markdown' });
    });

    bot.command('startlecture', (ctx) => {
        const lectureName = ctx.message.text.substring(ctx.message.entities[0].length).trim();
        if (!lectureName) {
            return ctx.reply('يرجى تحديد اسم للمحاضرة. مثال: /startlecture مقدمة في الفيزياء');
        }

        // Initialize lecture object in the session
        ctx.session.lecture = { name: lectureName, texts: [], firstFileMessage: null };

        ctx.reply(`🟢 بدأت جلسة المحاضرة: *${escapeMarkdownV2(lectureName)}*.\n\nأرسل الآن كل الملفات. عندما تنتهي، استخدم /endlecture.`, { parse_mode: 'MarkdownV2' });
    });

    bot.command('endlecture', async (ctx) => {
        const chatId = ctx.chat.id;
        // Access lecture data from the session
        const session = ctx.session.lecture;

        if (!session) {
            return ctx.reply('أنت لست في وضع محاضرة حاليًا. ابدأ جلسة باستخدام /startlecture.');
        }
        if (session.texts.length === 0) {
            ctx.session.lecture = null; // Clear the session
            return ctx.reply('لم يتم إرسال أي محتوى. تم إلغاء جلسة المحاضرة.');
        }

        const processingMessage = await ctx.reply('🔴 جاري إنهاء الجلسة وتجميع المحتوى...');

        try {
            const combinedText = session.texts.join('\n\n---\n\n');
            const lectureFileName = `محاضرة: ${session.name}`;

            if (ARCHIVE_CHANNEL_ID && session.firstFileMessage) {
                const sentTextFile = await sendTextAsFile(bot, ARCHIVE_CHANNEL_ID, combinedText, `${session.name.replace(/ /g, '_')}.txt`, {
                    reply_to_message_id: session.firstFileMessage.message_id,
                    caption: `النص المجمع لمحاضرة: ${session.name}`
                });
                addUserFile(chatId, {
                    originalFileName: lectureFileName,
                    archiveMessageId: session.firstFileMessage.message_id,
                    textArchiveMessageId: sentTextFile.message_id,
                    isLecture: true,
                    extractionDate: new Date().toISOString()
                });
            }

            // Store combined text in the session for subsequent actions
            ctx.session.document = { text: combinedText, originalFileName: lectureFileName };

            await ctx.deleteMessage(processingMessage.message_id);
            await ctx.reply(`✅ اكتملت محاضرة *${escapeMarkdownV2(session.name)}* وتم تجميعها بنجاح!`, {
                parse_mode: 'MarkdownV2',
                ...Markup.inlineKeyboard([
                    [Markup.button.callback('🎓 شرح منظم', 'summarize_text')],
                    [Markup.button.callback('❓ إنشاء أسئلة (ملف)', 'generate_questions_file')],
                    [Markup.button.callback('🧠 إنشاء اختبار تفاعلي', 'generate_quiz_interactive')],
                    [Markup.button.callback('📝 عرض النص الكامل', 'get_text')]
                ])
            });
        } catch (error) {
            await handleApiError(error, ctx, processingMessage);
        } finally {
            ctx.session.lecture = null; // Clear the lecture session
        }
    });

    bot.command('myfiles', (ctx) => {
        if (!ARCHIVE_CHANNEL_ID) {
            return ctx.reply('ميزة الأرشفة غير مفعلة في إعدادات البوت.');
        }

        const db = readDb();
        const userData = db[`user_${ctx.from.id}`];

        if (!userData || !userData.files || !userData.files.length === 0) {
            return ctx.reply('لم تقم بمعالجة أي ملفات بعد.');
        }

        const buttons = userData.files.slice(0, 10).map(file => {
            const icon = file.isLecture ? '📚' : '📄';
            const shortName = file.originalFileName.length > 25 ? `${file.originalFileName.substring(0, 22)}...` : file.originalFileName;
            return [Markup.button.callback(`${icon} ${shortName}`, `retrieve_${file.archiveMessageId}`)];
        });

        ctx.reply('هذه هي آخر الملفات والمحاضرات التي قمت بمعالجتها:', Markup.inlineKeyboard(buttons));
    });

    // Set bot commands for Telegram UI
    bot.telegram.setMyCommands([
        { command: 'start', description: 'بدء البوت' },
        { command: 'help', description: 'عرض المساعدة وطريقة الاستخدام' },
        { command: 'myfiles', description: 'عرض واسترجاع ملفاتك السابقة' },
        { command: 'startlecture', description: 'بدء جلسة محاضرة جديدة' },
        { command: 'endlecture', description: 'إنهاء وتجميع جلسة المحاضرة' },
    ]);
};