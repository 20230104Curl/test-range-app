/* global RangeCore */
(() => {
  'use strict';
  const C = RangeCore;
  const reportStyle = `
    *{box-sizing:border-box}html{color:#162b32;background:#fff;font-family:'Yu Gothic','Meiryo',sans-serif}
    body{margin:0;font-size:11pt;line-height:1.75}h1,p{margin:0}h1{font-size:22pt;line-height:1.4;letter-spacing:.03em}
    .report-head{border-bottom:2px solid #263f43;padding-bottom:5mm;margin-bottom:5mm;break-inside:avoid}
    .eyebrow{font-size:10pt;font-weight:bold;letter-spacing:.08em;margin-bottom:2mm}.filters{font-size:12pt;font-weight:bold;margin-top:3mm}
    .meta{font-size:9pt;color:#47585d;margin-top:1.5mm}.notice{border:1px solid #777;padding:2mm 3mm;margin:4mm 0;font-size:10pt}
    .source-note{font-size:9pt;margin:3mm 0 5mm}.report-table{border-collapse:collapse;width:100%;table-layout:fixed;margin:0 0 6mm}
    .report-table col:first-child{width:34mm}thead{display:table-header-group}th,td{border:1px solid #748086;padding:3mm;vertical-align:top}
    .school-head{text-align:left;border:0;border-bottom:2px solid #263f43;padding:0 0 2mm}.school-head h2{font-size:16pt;margin:0;line-height:1.5}
    .school-meta{font-size:10pt;font-weight:normal;display:block;margin-top:1mm}.column-head th{text-align:left;background:#f1f3f3;font-size:10pt;padding:2mm 3mm}
    .subject{text-align:left;font-size:12pt}.exam-date{display:block;font-size:10pt;font-weight:normal;margin-top:2mm;white-space:normal}
    .range,.points-text{white-space:pre-wrap;overflow-wrap:anywhere;word-break:normal}.points{border-top:1px dotted #9ba5a9;margin-top:3mm;padding-top:2mm;font-size:10pt}
    .points-label{font-weight:bold;margin-bottom:1mm}.empty{padding:10mm 0;text-align:center;border:1px dashed #9ba5a9}
    @media screen{body{padding:24px;max-width:var(--preview-width,210mm);margin:auto}.report-table{background:#fff}}
    @media print{html,body{background:#fff}body{padding:0;max-width:none}thead{break-inside:avoid;break-after:avoid}tr{break-inside:auto}th,td{overflow:visible}.column-head th{background:#f1f3f3;print-color-adjust:exact}}
  `;
  function el(doc, tag, content, cls) {
    const node = doc.createElement(tag);
    if (content !== undefined) node.textContent = content;
    if (cls) node.className = cls;
    return node;
  }
  function examDate(value) {
    if (!C.validDate(value)) return '試験日：不明';
    const day = new Date(value + 'T00:00:00+09:00');
    const weekday = new Intl.DateTimeFormat('ja-JP', {timeZone:'Asia/Tokyo', weekday:'short'}).format(day);
    return Number(value.slice(5,7)) + '月' + Number(value.slice(8,10)) + '日（' + weekday + '）';
  }
  function selectedRows(context, subject, mode) {
    const codes = subject === 'all' ? Object.keys(C.SUBJECTS) : [subject];
    return codes.flatMap(code => C.select(context.tests, {
      grade:context.grade, subject:code, school:context.school, today:context.today, mode
    }).map(row => ({...row, code}))).sort((a,b) => C.sortCards(a,b) || codes.indexOf(a.code)-codes.indexOf(b.code));
  }
  function writeReport(doc, context, options, rows) {
    const subjectName = options.subject === 'all' ? '５教科' : C.SUBJECTS[options.subject];
    const period = options.mode === 'previous' ? '前回のテスト範囲' : 'これからのテスト範囲';
    const schools = new Set(rows.map(row => row.test.school));
    doc.documentElement.lang = 'ja';
    doc.head.replaceChildren();
    const charset = el(doc, 'meta'); charset.setAttribute('charset', 'utf-8');
    const viewport = el(doc, 'meta'); viewport.name = 'viewport'; viewport.content = 'width=device-width,initial-scale=1';
    const style = el(doc, 'style', reportStyle + '\n@page{size:A4 ' + options.orientation + ';margin:12mm 12mm 14mm 16mm}');
    doc.head.append(charset, viewport, el(doc, 'title', context.campus + '_中' + context.grade + '_' + subjectName + '_' + period + '_' + context.today), style);
    doc.documentElement.style.setProperty('--preview-width', options.orientation === 'landscape' ? '297mm' : '210mm');
    doc.body.replaceChildren();
    const header = el(doc, 'header', undefined, 'report-head');
    header.append(el(doc, 'p', context.campus + ' / ' + C.yearOf(context.today) + '年度', 'eyebrow'), el(doc, 'h1', 'テスト範囲一覧'));
    header.append(el(doc, 'p', '中学' + context.grade + '年　' + subjectName + '　｜　' + period, 'filters'));
    header.append(el(doc, 'p', (context.school || 'すべての学校') + '　・　' + schools.size + '校 / ' + rows.length + '教科分', 'meta'));
    header.append(el(doc, 'p', '表示基準日：' + context.today.replaceAll('-', '/') + '　出力：' + new Intl.DateTimeFormat('ja-JP', {timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date()) + '（日本時間）', 'meta'));
    doc.body.append(header);
    if (context.local || !context.connected) doc.body.append(el(doc, 'p', context.local ? '確認用データの出力です。共有データとの一致を確認してください。' : '共有保存に未接続です。画面に読み込み済みのデータを出力しています。', 'notice'));
    doc.body.append(el(doc, 'p', '読み取れなかった箇所は「不明」と表示しています。不明な箇所や詳細は原本を確認してください。', 'source-note'));
    if (!rows.length) {doc.body.append(el(doc, 'p', '選択した条件に該当するテスト範囲はありません。', 'empty')); return;}
    const groups = new Map();
    rows.forEach(row => {if (!groups.has(row.test.id)) groups.set(row.test.id, []); groups.get(row.test.id).push(row);});
    for (const group of groups.values()) {
      const test = group[0].test;
      const table = el(doc, 'table', undefined, 'report-table');
      const cols = el(doc, 'colgroup'); cols.append(el(doc, 'col'), el(doc, 'col')); table.append(cols);
      const head = el(doc, 'thead'), titleRow = el(doc, 'tr'), title = el(doc, 'th', undefined, 'school-head');
      title.colSpan = 2;
      title.append(el(doc, 'h2', test.school), el(doc, 'span', '中学' + test.grade + '年　' + test.testName, 'school-meta'));
      titleRow.append(title);
      const labels = el(doc, 'tr', undefined, 'column-head');
      for (const label of ['教科・試験日', 'テスト範囲']) {const th = el(doc, 'th', label); th.scope = 'col'; labels.append(th);}
      head.append(titleRow, labels); table.append(head);
      const body = el(doc, 'tbody');
      for (const row of group) {
        const tr = el(doc, 'tr'), subject = el(doc, 'th', C.SUBJECTS[row.code], 'subject'); subject.scope = 'row';
        subject.append(el(doc, 'span', examDate(row.subject.date), 'exam-date'));
        const range = el(doc, 'td'); range.append(el(doc, 'p', C.displayRange(row.subject), 'range'));
        if (row.subject.points) {
          const points = el(doc, 'div', undefined, 'points');
          points.append(el(doc, 'p', '学校が示した学習のポイント', 'points-label'), el(doc, 'p', row.subject.points, 'points-text'));
          range.append(points);
        }
        tr.append(subject, range); body.append(tr);
      }
      table.append(body); doc.body.append(table);
    }
  }
  function open(value) {
    if (document.getElementById('rangePrintDialog')) return;
    const context = JSON.parse(JSON.stringify(value));
    const doc = document, dialog = el(doc, 'dialog', undefined, 'print-dialog'); dialog.id = 'rangePrintDialog';
    dialog.setAttribute('aria-labelledby', 'rangePrintTitle');
    const panel = el(doc, 'div', undefined, 'print-panel'), head = el(doc, 'div', undefined, 'modal-head');
    const heading = el(doc, 'div'); heading.append(el(doc, 'h2', '印刷・PDF出力'));
    heading.firstChild.id = 'rangePrintTitle';
    heading.append(el(doc, 'p', context.campus + '・中学' + context.grade + '年・' + (context.school || 'すべての学校')));
    const dismiss = () => {dialog.close(); dialog.remove();};
    const close = el(doc, 'button', '×', 'close'); close.type = 'button'; close.setAttribute('aria-label', '印刷プレビューを閉じる'); close.onclick = dismiss;
    head.append(heading, close); panel.append(head);
    const controls = el(doc, 'div', undefined, 'print-options');
    function select(label, id, items) {
      const field = el(doc, 'label', label), input = el(doc, 'select'); input.id = id;
      items.forEach(([name, value]) => input.append(new Option(name, value)));
      field.append(input); controls.append(field); return input;
    }
    const subjects = [];
    if (C.SUBJECTS[context.subject]) subjects.push([C.SUBJECTS[context.subject] + '（表示中の教科）', context.subject]);
    subjects.push(['５教科まとめて', 'all']);
    const subject = select('教科', 'printSubject', subjects);
    const mode = select('出力する範囲', 'printMode', [['これからのテスト範囲', 'upcoming'], ['前回のテスト範囲', 'previous']]);
    const orientation = select('用紙', 'printOrientation', [['A4縦（バインダー向け）', 'portrait'], ['A4横（掲示向け）', 'landscape']]);
    panel.append(controls);
    const instructions = el(doc, 'p', 'PDFにする場合は、印刷画面の送信先で「PDFに保存」を選択してください。', 'print-hint');
    const summary = el(doc, 'p', undefined, 'print-summary'); summary.setAttribute('role', 'status'); summary.setAttribute('aria-live', 'polite');
    const frame = el(doc, 'iframe', undefined, 'print-preview'); frame.title = '出力内容のプレビュー';
    const actions = el(doc, 'div', undefined, 'print-actions'), print = el(doc, 'button', '印刷・PDF保存', 'primary'); print.type = 'button'; print.id = 'printExecute';
    const cancel = el(doc, 'button', '閉じる', 'quiet'); cancel.type = 'button'; cancel.onclick = dismiss;
    actions.append(cancel, print); panel.append(instructions, summary, frame, actions); dialog.append(panel);
    let ready = false;
    function renderPreview() {
      if (!ready) return;
      const options = {subject:subject.value, mode:mode.value, orientation:orientation.value};
      const rows = selectedRows(context, options.subject, options.mode);
      writeReport(frame.contentDocument, context, options, rows);
      const count = new Set(rows.map(row => row.test.school)).size;
      summary.textContent = rows.length ? count + '校・' + rows.length + '教科分を出力します。' : '該当する範囲がありません。教科・出力する範囲を変更してください。';
      print.disabled = !rows.length;
    }
    subject.onchange = mode.onchange = orientation.onchange = renderPreview;
    frame.onload = () => {ready = true; renderPreview();};
    frame.srcdoc = '<!doctype html><html lang="ja"><head><meta charset="utf-8"></head><body></body></html>';
    print.disabled = true;
    print.onclick = async () => {
      print.disabled = true;
      try {
        if (frame.contentDocument.fonts) await frame.contentDocument.fonts.ready;
        frame.contentWindow.focus(); frame.contentWindow.print();
      } catch (_) {summary.textContent = '印刷画面を開けませんでした。端末の印刷機能をご確認のうえ、もう一度お試しください。';}
      finally {print.disabled = false; print.focus();}
    };
    dialog.addEventListener('cancel', event => {event.preventDefault(); dismiss();});
    doc.body.append(dialog);
    dialog.showModal();
  }
  window.RangePrint = {open};
})();
