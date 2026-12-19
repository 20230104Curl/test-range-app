"""Read the approved 2026 round-five XLS; never modify the source workbook.

Usage: python tools/import-exam5.py SOURCE.xls OUTPUT.json
Requires xlrd. Produces a catalogue draft, never campus selections.
"""
import json,re,sys,unicodedata
from pathlib import Path
import xlrd

NAMES={'english':'英語','math':'数学','science':'理科','social':'社会','japanese':'国語'}
SECTIONS={
    '1':{'english':(5,8),'math':(9,13),'science':(14,19),'social':(20,27),'japanese':(28,31)},
    '2':{'english':(34,37),'math':(38,40),'science':(41,47),'social':(48,55),'japanese':(56,59)},
}
def extract(source):
    book=xlrd.open_workbook(str(source))
    assert book.nsheets==1 and book.sheet_names()==['Sheet1'],'Unexpected workbook layout'
    sheet=book.sheet_by_name('Sheet1')
    assert (sheet.nrows,sheet.ncols)==(59,4),'Unexpected worksheet dimensions'
    assert '１' in sheet.cell_value(3,0) and '２' in sheet.cell_value(32,0),'Unexpected grade headings'
    draft={'year':2026,'round':5,'subjects':{id:{'name':name,'units':{'1':[],'2':[],'3':[]}} for id,name in NAMES.items()},'common':{},'selectionCounts':{}}
    for grade,subjects in SECTIONS.items():
        draft['selectionCounts'][grade]={}
        for id,(start,end) in subjects.items():
            assert sheet.cell_value(start-1,1)==NAMES[id],f'Unexpected subject at B{start}'
            choice=unicodedata.normalize('NFKC',sheet.cell_value(end-1,1))
            # The approved sheet omits this footer only for first-year Japanese;
            # retain the application's established two-choice rule for that panel.
            assert choice=='2題選択' or (grade=='1' and id=='japanese' and choice==''),f'Check choice count at B{end}'
            for row in range(start,end+1):
                text=sheet.cell_value(row-1,2)
                match=re.fullmatch(r'([A-ZＡ-Ｚ])[:：](.+)',text)
                assert match,f'Invalid code/name at C{row}'
                code=unicodedata.normalize('NFKC',match[1])
                expected=chr(65+row-start)
                assert code==expected,f'Missing or duplicate code at C{row}'
                pages=sheet.cell_value(row-1,3)
                assert isinstance(pages,str) and pages.strip(),f'Missing pages at D{row}'
                draft['subjects'][id]['units'][grade].append([code,match[2].strip(),'','',pages.strip()])
            draft['selectionCounts'][grade][id]=2
    assert sum(len(s['units'][g]) for s in draft['subjects'].values() for g in ['1','2'])==53
    return draft

if __name__=='__main__':
    source,target=map(Path,sys.argv[1:3])
    draft=extract(source)
    target.parent.mkdir(parents=True,exist_ok=True)
    target.write_text(json.dumps(draft,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print('Imported 53 units, grades 1 and 2, five subjects, two choices per subject.')
