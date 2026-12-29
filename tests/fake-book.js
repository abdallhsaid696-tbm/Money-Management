// A pretend spreadsheet for tests. Not a test file itself.
/** A pretend spreadsheet. Like Google, it hides a leading apostrophe on reading. */
function fakeBook() {
  const tabs = new Map();
  const sheet = () => {
    const s = { rows: [], raw: [] };
    s.getLastRow = () => s.rows.length;
    s.getLastColumn = () => (s.rows[0] || []).length;
    s.getMaxRows = () => Math.max(3, s.rows.length); // small, so rows must be added
    s.insertRowsAfter = () => {};
    s.getMaxColumns = () => 26;
    s.insertColumnsAfter = () => {};
    s.setFrozenRows = () => {};
    s.deleteRow = (n) => { s.rows.splice(n - 1, 1); };
    s.deleteRows = (n, count) => { s.rows.splice(n - 1, count); };
    s.getRange = (row, col, n = 1, width = 1) => ({
      getValues: () => Array.from({ length: n }, (_, i) =>
        Array.from({ length: width }, (_, j) => (s.rows[row - 1 + i] || [])[col - 1 + j] ?? '')),
      setValues: (values) => values.forEach((v, i) => {
        s.raw[row - 1 + i] = [...v];
        s.rows[row - 1 + i] = [...v].map((c) => (typeof c === 'string' && c.startsWith("'") ? c.slice(1) : c));
      }),
      clearContent: () => { s.rows.splice(row - 1, n); }, // tests only clear to the end
      setNumberFormat: () => {}
    });
    return s;
  };
  return {
    tabs,
    getId: () => 'sheet',
    getSpreadsheetTimeZone: () => 'Africa/Cairo',
    getSheets: () => [...tabs].map(([name, s]) => Object.assign(s, { getName: () => name,
      getDataRange: () => s.getRange(1, 1, s.rows.length, Math.max(1, ...s.rows.map((r) => r.length))) })),
    getSheetByName: (name) => tabs.get(name) || null,
    insertSheet: (name) => { tabs.set(name, sheet()); return tabs.get(name); },
    deleteSheet: (s) => { for (const [name, t] of tabs) if (t === s) tabs.delete(name); }
  };
}

module.exports = { fakeBook };
