'use strict';

// Locks src/appsscript.json to the approved permissions (SECURITY B1, B4, P1).
// The Owner approved spreadsheets.currentonly on 29 Dec (M1 step 4). Any change
// He approved drive.file and script.scriptapp the same day (step 7).
// He approved drive.metadata.readonly for the sharing check (M5 step 2).
// He approved script.external_request, limited to the gold price address (step 4).
// He approved script.send_mail for the reminder email (step 5).
// He chose gmail.readonly to read bank messages (step 6).
// Any change needs his yes and a review first, then this test.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const MANIFEST = path.join(__dirname, '..', 'src', 'appsscript.json');

test('manifest is exactly the approved permission set', () => {
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(MANIFEST, 'utf8')), {
    timeZone: 'Africa/Cairo',
    runtimeVersion: 'V8',
    webapp: { executeAs: 'USER_DEPLOYING', access: 'MYSELF' },
    urlFetchWhitelist: ['https://api.gramaty.app/v1/', 'https://calendar.google.com/calendar/ical/'],
    oauthScopes: [
      'https://www.googleapis.com/auth/userinfo.email',
      'https://www.googleapis.com/auth/spreadsheets.currentonly',
      'https://www.googleapis.com/auth/drive.file',
      'https://www.googleapis.com/auth/drive.metadata.readonly',
      'https://www.googleapis.com/auth/script.external_request',
      'https://www.googleapis.com/auth/script.send_mail',
      'https://www.googleapis.com/auth/gmail.readonly',
      'https://www.googleapis.com/auth/script.scriptapp'
    ],
    dependencies: {
      enabledAdvancedServices: [{ userSymbol: 'Drive', serviceId: 'drive', version: 'v3' },
        { userSymbol: 'Gmail', serviceId: 'gmail', version: 'v1' }]
    }
  });
});
