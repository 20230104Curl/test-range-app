const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '../docs');
const output = process.env.RANGE_PRINT_QA_DIR || path.join(os.tmpdir(), 'range-print-qa');
fs.mkdirSync(output, {recursive:true});
const subject = (date, range, points='') => ({date, range, points, noRange:false});
const test = (id, school, subjects, grade=3) => ({id, school, kana:school, grade, year:2026, testName:'２学期期末テスト', status:'draft', version:1, reviewed:false, issues:[], subjects});
const tests = [
  test('future-a', '桜中学校', {
    english:subject('2026-11-18', '教科書 P60～82'), math:subject('2026-11-19', '教科書 P90～115'),
    japanese:subject('2026-11-20', '教科書 P100～130'), science:subject('2026-11-18', '教科書 P80～106'),
    social:subject('2026-11-17', '教科書 P120～145\nワーク P40～49\n除外：P130の問３', '資料の読み取りを復習する。<img src=x onerror=alert(1)>')
  }),
  test('future-b', '若葉中学校', {social:subject('', '教科書 P150～170\n除外問題の番号：不明')}),
  test('past-a', '桜中学校', {social:subject('2026-10-20', '前回の範囲 P80～99')}),
  test('grade2-a', '桜中学校', {social:subject('2026-11-17', '中２専用の範囲')}, 2),
  test('outside', '他校舎限定中学校', {social:subject('2026-11-17', '他校舎専用の範囲')})
];
const schools = [{id:'a',name:'桜中学校',grades:[1,2,3]}, {id:'b',name:'若葉中学校',grades:[1,2,3]}];
(async () => {
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_PATH || undefined});
  const errors = [], requests = []; let page;
  try {
    page = await browser.newPage({viewport:{width:1440,height:1000}});
    page.on('pageerror', error => errors.push(error.message));
    await page.route('http://range.test/**', async route => {
      const pathname = new URL(route.request().url()).pathname;
      const filename = path.join(root, pathname.endsWith('/') ? pathname+'index.html' : pathname);
      assert.ok(filename.startsWith(root + path.sep));
      await route.fulfill({path:filename, contentType:({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'})[path.extname(filename)]});
    });
    await page.route('https://script.google.com/**', async route => {
      const body = route.request().postDataJSON(); requests.push(body.action);
      assert.ok(['list','catalog','state'].includes(body.action), 'Printing must not write to shared data');
      const result = body.action === 'list' ? {ok:true,today:'2026-11-16',tests} : body.action === 'catalog' ? {status:200,exam:{id:'current'}} : {status:200,data:{schools}};
      await route.fulfill({json:result, headers:{'access-control-allow-origin':'*'}});
    });
    await page.goto('http://range.test/school-ranges/');
    await page.locator('#campus option[value="chikusa-honbu"]').waitFor({state:'attached'});
    assert.equal(await page.locator('#printButton').isDisabled(), true);
    await page.selectOption('#campus', 'chikusa-honbu');
    await page.locator('#printButton').waitFor({state:'visible'});
    await page.waitForFunction(() => !document.getElementById('printButton').disabled);
    await page.locator('#printButton').click();
    const report = () => page.frameLocator('.print-preview');
    await report().locator('.report-table').first().waitFor();
    assert.equal(await report().locator('.report-table').count(), 2);
    let text = await report().locator('body').innerText();
    assert.ok(text.includes('千種本部校') && text.includes('中学3年') && text.includes('社会'));
    assert.ok(text.includes('試験日：不明') && text.includes('除外：P130の問３'));
    assert.ok(text.includes('<img src=x onerror=alert(1)>'));
    assert.equal(await report().locator('img,script').count(), 0);
    assert.ok(!text.includes('他校舎専用') && !text.includes('中２専用') && !text.includes('前回の範囲 P80'));
    assert.equal(await page.locator('#printExecute').isDisabled(), false);
    await report().locator('body').evaluate(() => {window.print = () => {window.printInvoked = true;};});
    await page.locator('#printExecute').click();
    assert.equal(await report().locator('body').evaluate(() => window.printInvoked), true);
    async function pdf(name) {
      const html = await report().locator('html').evaluate(node => node.outerHTML);
      const printPage = await browser.newPage();
      await printPage.setContent('<!doctype html>'+html);
      await printPage.evaluate(() => document.fonts.ready);
      await printPage.pdf({path:path.join(output,name+'.pdf'),preferCSSPageSize:true,printBackground:true});
      await printPage.close();
    }
    await pdf('current-social');
    await page.screenshot({path:path.join(output,'desktop-preview.png')});
    await page.selectOption('#printSubject','all');
    assert.equal(await report().locator('tbody tr').count(), 6);
    await page.selectOption('#printOrientation','landscape');
    await pdf('all-subjects-landscape');
    await page.selectOption('#printMode','previous');
    text = await report().locator('body').innerText();
    assert.ok(text.includes('前回の範囲 P80～99') && !text.includes('教科書 P120'));
    await page.getByRole('button',{name:'印刷プレビューを閉じる'}).click();
    await page.selectOption('#school','桜中学校');
    await page.locator('#printButton').click();
    await report().locator('.report-table').waitFor();
    assert.equal(await report().locator('.report-table').count(),1);
    assert.ok(!(await report().locator('body').innerText()).includes('若葉中学校'));
    await page.getByRole('button',{name:'印刷プレビューを閉じる'}).click();
    await page.setViewportSize({width:375,height:812});
    await page.locator('#printButton').click();
    await report().locator('.report-table').waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),false,'Mobile page overflow');
    assert.equal(await page.locator('.print-panel').evaluate(node => node.scrollWidth > node.clientWidth+1),false,'Mobile dialog overflow');
    assert.equal(await page.locator('#printExecute').evaluate(node => node.getBoundingClientRect().bottom <= innerHeight),true,'Print button below viewport');
    await page.screenshot({path:path.join(output,'mobile-preview.png')});
    await page.getByRole('button',{name:'印刷プレビューを閉じる'}).click();
    await page.evaluate(({tests}) => window.RangePrint.open({campus:'確認校舎',grade:3,subject:'science',school:'若葉中学校',today:'2026-11-16',tests,local:true,connected:false}),{tests});
    await report().locator('.empty').waitFor({timeout:5000});
    assert.equal(await page.locator('#printExecute').isDisabled(),true,'Empty PDF must not be printed');
    assert.equal(await report().locator('.notice').count(),1);
    assert.ok((await report().locator('body').innerText()).includes('確認用データの出力'));
    await page.selectOption('#printSubject','all');
    assert.equal(await page.locator('#printExecute').isDisabled(),false);
    await page.getByRole('button',{name:'印刷プレビューを閉じる'}).click();
    const longRange = Array.from({length:180},(_,i)=>'【行'+String(i+1).padStart(3,'0')+'】教科書の資料・グラフを確認する。除外条件を省略しない。').join('\n')+'\n【長文の末尾】';
    const longTest = test('long','長文確認中学校',{social:subject('2026-11-17',longRange)});
    await page.evaluate(({test}) => window.RangePrint.open({campus:'長文確認校舎',grade:3,subject:'social',school:'',today:'2026-11-16',tests:[test],local:false,connected:true}),{test:longTest});
    await report().locator('.report-table').waitFor();
    await pdf('long-range');
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({passed:true,checks:['campus/grade/school filters','current/all subjects','previous ranges','unknown dates and exceptions','safe text rendering','print action','empty output','mobile layout','A4 portrait/landscape','long multi-page range'],output,requests}));
  } catch (error) {
    if (page) {await page.screenshot({path:path.join(output,'failure.png')}); console.error(JSON.stringify({errors,dialogs:await page.locator('dialog[open]').count(),frames:await Promise.all(page.frames().map(async frame=>({url:frame.url(),text:await frame.locator('body').innerText().catch(()=>'' )})))}));}
    throw error;
  } finally {await browser.close();}
})().catch(error => {console.error(error);process.exitCode=1;});
