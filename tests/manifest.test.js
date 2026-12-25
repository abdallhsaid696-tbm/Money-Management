'use strict';

// Locks src/appsscript.json to the approved M0 permissions (T-012; SECURITY B1, B4,
// P1). Changing it needs Shield's approval first, then this test.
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
    oauthScopes: ['https://www.googleapis.com/auth/userinfo.email']
  });
});
