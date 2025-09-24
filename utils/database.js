const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, '../database.json');

/**
 * Reads the JSON database file from the disk.
 * @returns {object} The parsed database object, or an empty object if it fails.
 */
function readDb() {
    if (!fs.existsSync(DB_PATH)) return {};
    try {
        const data = fs.readFileSync(DB_PATH, 'utf-8');
        return data ? JSON.parse(data) : {};
    } catch (e) {
        console.error('Error reading database:', e);
        return {};
    }
}

/**
 * Writes a JavaScript object to the JSON database file.
 * @param {object} data - The object to write to the database.
 */
function writeDb(data) {
    try {
        fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
    } catch (e) {
        console.error('Error writing to database:', e);
    }
}

/**
 * Adds a file record to a specific user's file list in the database.
 * It keeps a maximum of 20 most recent files for each user.
 * @param {number|string} userId - The user's Telegram ID.
 * @param {object} fileInfo - An object containing file metadata.
 */
function addUserFile(userId, fileInfo) {
    const db = readDb();
    const userKey = `user_${userId}`;
    if (!db[userKey]) {
        db[userKey] = { files: [] };
    }
    db[userKey].files.unshift(fileInfo);
    db[userKey].files = db[userKey].files.slice(0, 20);
    writeDb(db);
}

module.exports = {
    readDb,
    writeDb,
    addUserFile,
};