const { spawnSync } = require("node:child_process");

test("rejects hostile nesting and format sizes while preserving normal tools", () => {
	const result = spawnSync(
		process.execPath,
		[
			"-e",
			`
const assert = require('node:assert/strict');
const {apply}=require('./build-tools/security-patches'); apply(true);
const braces=require('braces');
assert.deepEqual(braces.expand('src/{admin,student}/*.tsx'),['src/admin/*.tsx','src/student/*.tsx']);
for(const fn of ['parse','compile','expand','stringify']) {
 for(const pair of [['{','}'],['(',')']]) assert.throws(()=>braces[fn](pair[0].repeat(4000)+'a'+pair[1].repeat(4000)),/PTQ: brace nesting limit/);
}
const {sprintf,vsprintf}=require('sprintf-js');
assert.equal(sprintf('%04d %.2f %s',7,1.25,'ok'),'0007 1.25 ok');
assert.equal(vsprintf('%s %d',['ok',2]),'ok 2');
for(const format of ['%1000000000s','%.1000000000f','%.1000000000g']) assert.throws(()=>sprintf(format,1),/PTQ: sprintf size limit/);
`,
		],
		{ cwd: process.cwd(), timeout: 5000, encoding: "utf8" },
	);
	expect(result.error).toBeUndefined();
	expect(result.stderr).toBe("");
	expect(result.status).toBe(0);
});

test("both ZIP walkers honor nested inclusions and exclusions", () => {
	const result = spawnSync(
		process.execPath,
		[
			"-e",
			`
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const pack = require('npm-packlist');
const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'ptq-pack-'));
async function check() {
 const files = ['src-js', '!src-js/**/*.test.tsx', 'languages/*.pot'];
 fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({name:'sample',version:'1.0.0',files}));
 for (const file of ['src-js/student/App.tsx', 'src-js/student/App.test.tsx', 'languages/quiz.pot', 'languages/quiz.mo']) {
  const target = path.join(root, file);
  fs.mkdirSync(path.dirname(target), {recursive:true});
  fs.writeFileSync(target, '');
 }
 const expected = ['languages/quiz.pot', 'package.json', 'src-js/student/App.tsx'];
 assert.deepEqual(pack.sync({path:root}).sort(), expected);
 assert.deepEqual((await pack({path:root})).sort(), expected);
 process.stdout.write('checked');
}
check().finally(() => fs.rmSync(root, {recursive:true}));
`,
		],
		{ cwd: process.cwd(), timeout: 10000, encoding: "utf8" },
	);
	expect(result.error).toBeUndefined();
	expect(result.stderr).toBe("");
	expect(result.stdout).toBe("checked");
	expect(result.status).toBe(0);
});

// Exercise the installed CommonJS consumers with Node's own ESM loader.
test("the patched parsers work in jsdom, SVGO and PostCSS", () => {
	const result = spawnSync(
		process.execPath,
		[
			"-e",
			`
const assert = require('node:assert/strict');
const {createRequire} = require('node:module');
const {JSDOM} = createRequire(require.resolve('jest-environment-jsdom'))('jsdom');
const {window} = new JSDOM('<main></main>');
const main = window.document.querySelector('main');
main.innerHTML = '<p>Soru &amp; cevap</p>';
assert.equal(main.firstChild.textContent, 'Soru & cevap');
assert.equal(main.innerHTML, '<p>Soru &amp; cevap</p>');
window.close();

const {optimize} = require('svgo');
const svg = '<svg xmlns="http://www.w3.org/2000/svg"><style>g > path.ink {fill:#6541de}</style><g><path class="ink" d="M0 0H9V9H0Z"/></g></svg>';
const {data} = optimize(svg, {plugins: ['inlineStyles']});
assert.ok(data.includes('style="fill:#6541de"'), data);

const selector = '.answer:is(.active,[aria-pressed="true"])';
assert.equal(require('postcss-selector-parser')().processSync(selector), selector);
`,
		],
		{ cwd: process.cwd(), timeout: 10000, encoding: "utf8" },
	);
	expect(result.error).toBeUndefined();
	expect(result.stderr).toBe("");
	expect(result.status).toBe(0);
});

test.each([
	["@wordpress/env/package.json", "version"],
	["@wordpress/env/lib/download-sources.js", "fingerprint"],
	[
		"@wordpress/env/lib/runtime/docker/download-wp-phpunit.js",
		"fingerprint",
	],
])("rejects an unreviewed wp-env change to %s", (file, change) => {
	const result = spawnSync(
		process.execPath,
		[
			"-e",
			`
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {fingerprint} = require('./build-tools/security-patches');
fingerprint();
const target = path.resolve('node_modules', ${JSON.stringify(file)});
const readFileSync = fs.readFileSync;
fs.readFileSync = function(file, ...args) {
 const source = readFileSync.call(this, file, ...args);
 if (String(file) !== target) return source;
 return ${JSON.stringify(change)} === 'version'
  ? JSON.stringify({...JSON.parse(source), version: '0.0.0-unreviewed'})
  : source + '\\n// unreviewed source change\\n';
};
assert.throws(() => fingerprint(), /Review security mitigation|Security mitigation integrity failed/);
`,
		],
		{ cwd: process.cwd(), timeout: 5000, encoding: "utf8" },
	);
	expect(result.error).toBeUndefined();
	expect(result.stderr).toBe("");
	expect(result.status).toBe(0);
});
