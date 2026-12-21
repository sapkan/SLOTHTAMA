// Copyright (c) 2026 sapkan. All rights reserved.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { UUID } = require('./protocol');

function review(directory, action, value, destination) {
  if (!directory) throw new Error('Set SLOTH_REPORT_DIRECTORY to your private reporting directory.');
  const db = new DatabaseSync(path.join(directory, 'inbox.sqlite'), { readOnly: true });
  try {
    if (action === 'list') {
      if (value && !/^[a-f0-9]{8,64}$/.test(value)) throw new Error('Enter a valid report reference.');
      const reports = db
        .prepare(`
        SELECT id,received,SUBSTR(fingerprint,1,16) AS reference
        FROM reports WHERE fingerprint LIKE ? ORDER BY received DESC LIMIT 100
      `)
        .all((value || '') + '%');
      return reports.map(entry => ({ ...entry, received: new Date(entry.received).toISOString() }));
    }

    if (!UUID.test(value)) throw new Error('Enter a full report ID from the list.');
    const entry = db.prepare('SELECT payload FROM reports WHERE id=?').get(value);
    if (!entry) throw new Error('The report is missing or past its retention limit.');
    const report = JSON.parse(entry.payload);
    if (action === 'show') {
      const { screenshot, backup, ...summary } = report;
      return { ...summary, hasScreenshot: Boolean(screenshot), hasBackup: Boolean(backup) };
    }
    if (!['screenshot', 'backup'].includes(action) || !destination) {
      throw new Error('Use list, show, screenshot or backup. An attachment needs an output path.');
    }
    if (!report[action]) throw new Error('The reporter did not attach this file.');
    fs.writeFileSync(destination, Buffer.from(report[action].data, 'base64'), { flag: 'wx', mode: 0o600 });
    return { written: true };
  } finally {
    db.close();
  }
}

if (require.main === module) {
  try {
    const result = review(process.env.SLOTH_REPORT_DIRECTORY, ...process.argv.slice(2));
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { review };
