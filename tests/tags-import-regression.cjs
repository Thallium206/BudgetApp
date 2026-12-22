// Run: node tests/tags-import-regression.cjs <path-to-playwright>
// Uses an isolated browser context; never touches the user's browser storage.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require(process.argv[2] || 'playwright');

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const html = fs.readFileSync(path.join(__dirname, '..', 'old', 'BudgetApp.html'), 'utf8');
    const instrumented = html.replace(/(<script type="module">)([\s\S]*?)(<\/script>)/,
      (_, open, code, close) => open + code + '\nwindow.budgetTests = {N, Jt, vz, yT, oS, ts, VS, LS, wS, SS, r0, u1, Ky, a9, i9, a3, D9, UM, EW, cT, nS, budgetEnsureClassification, budgetNoTag, budgetNoSubcategory};' + close);
    await page.route('http://budgetapp.test/**', route => route.fulfill({ contentType: 'text/html', body: instrumented }));
    await page.goto('http://budgetapp.test/');
    await page.waitForFunction(() => window.budgetTests);
    const results = await page.evaluate(async () => {
      const b = window.budgetTests;
      const checks = [];
      function check(name, actual, expected) {
        if (JSON.stringify(actual) !== JSON.stringify(expected)) throw Error(`${name}: ${JSON.stringify(actual)} != ${JSON.stringify(expected)}`);
        checks.push(name);
      }
      const categories = [{id:'food', name:'Alimentation', color:'#123456', archived:false,
        customFields:[], subcategories:[{id:'groceries', name:'Courses', archived:false}]}];
      const transactions = [
        {id:'t1', accountId:'Compte test', date:'2026-09-01', amountCents:-1234, description:'Achat test', categoryId:'food', subcategoryId:'groceries', tags:['Maison']},
        {id:'t2', accountId:'Compte test', date:'2026-09-02', amountCents:-250, description:'Autre achat', categoryId:'food', tags:[]},
        {id:'t3', accountId:'Compte test', date:'2026-09-03', amountCents:500, description:'Remboursement', categoryId:'food', tags:['maison', 'Vacances']}
      ];
      const filters = {yearKeys:[],monthKeys:[],accountIds:[],categoryIds:[],subcategoryKeys:[],tags:[]};
      const options = b.VS(transactions,categories,filters);
      check('tag options are normalized', options.tags, ['Maison','Vacances',b.budgetNoTag]);
      check('tag counts include case variants', options.stats.tags.get('Maison').transactionCount, 2);
      check('no tag count', options.stats.tags.get(b.budgetNoTag).transactionCount, 1);
      check('case-insensitive tag filter', b.ts(transactions,{...filters,tags:['MAISON']}).map(t=>t.id), ['t1','t3']);
      const selected = b.SS(['Maison','Vacances'],options.allValues.tags);
      check('selecting every named tag excludes untagged',b.ts(transactions,{...filters,tags:selected}).map(t=>t.id),['t1','t3']);
      check('without tags',b.ts(transactions,{...filters,tags:[b.budgetNoTag]}).map(t=>t.id),['t2']);
      check('without subcategory',b.ts(transactions,{...filters,subcategoryKeys:[b.budgetNoSubcategory]}).map(t=>t.id),['t2','t3']);
      check('single subcategory remains a filter',b.ts(transactions,{...filters,subcategoryKeys:b.SS(['food::groceries'],options.allValues.subcategoryKeys)}).map(t=>t.id),['t1']);
      check('stale tag selection does not show all',b.ts(transactions,b.LS({...filters,tags:['Removed']},options.allValues)).length,0);
      check('combined filters',b.ts(transactions,{...filters,tags:['Maison'],subcategoryKeys:['food::groceries']}).map(t=>t.id),['t1']);

      const backup=b.EW({categories,transactions,tags:['Unused'],trackedAccounts:['Compte test'],
        classificationMemory:[],accountBalanceChecks:[],initialAccountBalances:{'Compte test':0},
        monitoringOptions:{},tagReminderFrequencies:{Maison:'monthly'},accountNumbers:{}});
      const restored=b.cT(JSON.stringify(backup));
      check('dodo preserves transactions',restored.transactions,backup.transactions);
      check('dodo preserves subcategories',restored.categories,backup.categories);
      check('dodo preserves unused tags',restored.tags,['Unused']);
      check('dodo preserves tag frequency',restored.tagReminderFrequencies,{Maison:'monthly'});
      const csv=b.a9(backup);
      const bytes=new TextEncoder().encode(csv);
      const inspection=b.UM(bytes);
      check('CSV tag column recognized',inspection.headers[inspection.mapping.tagsIndex],'Tags');
      check('CSV subcategory column recognized',inspection.headers[inspection.mapping.subcategoryIndex],'Sous-categorie');
      const imports = [await b.D9(bytes,'roundtrip.csv'),await b.a3(b.nS(b.i9(backup)),'roundtrip.xlsx')];
      for (const [index,analysis] of imports.entries()) {
        const format=index===0?'CSV':'XLSX';
        check(`${format} transaction count`,analysis.transactions.length,3);
        check(`${format} amount`,analysis.transactions[0].amountCents,-1234);
        check(`${format} tags`,analysis.transactions[0].importedTags,['Maison']);
        check(`${format} subcategory`,analysis.transactions[0].importedSubcategory,'Courses');
        const rows=b.r0(analysis.transactions,[],[],[]);
        check(`${format} review tags`,rows[0].classification.tags,['Maison']);
        check(`${format} review subcategory`,rows[0].classification.subcategory,'Courses');
        let importedCategories=[];
        const saved=rows.map(row=>{
          importedCategories=b.budgetEnsureClassification(importedCategories,row.classification);
          return b.u1(row,analysis,[],importedCategories);
        });
        check(`${format} saved tags`,saved.map(t=>t.tags),transactions.map(t=>t.tags));
        check(`${format} saved subcategory`,importedCategories[0].subcategories.find(s=>s.id===saved[0].subcategoryId).name,'Courses');
        check(`${format} no duplicate category`,importedCategories.length,1);
        const matchedRows=b.r0(analysis.transactions,[],transactions,categories);
        check(`${format} duplicate review keeps tags`,matchedRows[0].classification.tags,['Maison']);
        check(`${format} duplicate review keeps subcategory`,matchedRows[0].classification.subcategory,'Courses');
      }
      const plain = new TextEncoder().encode('Date;Description;Montant;Compte\n2026-09-10;Achat simple;-12,50;Compte test');
      const plainImport = await b.D9(plain,'bank.csv');
      check('ordinary bank CSV still imports',plainImport.transactions.length,1);
      check('missing tags column remains unspecified',plainImport.transactions[0].importedTags,undefined);
      const filterHost = document.createElement('div');
      filterHost.id = 'regression-filters';
      document.body.appendChild(filterHost);
      function FilterHarness() {
        const [state, setState] = b.Jt.useState(filters);
        window.regressionVisibleIds = b.ts(transactions, state).map(t => t.id);
        return b.N.jsx(b.yT, {availableOptions:b.VS(transactions,categories,state),categories,filters:state,
          onChangeFilters:setState,onResetFilters:()=>setState(filters),report:{rows:[]}});
      }
      b.vz.createRoot(filterHost).render(b.N.jsx(FilterHarness,{}));
      const reviewHost = document.createElement('div');
      reviewHost.id = 'regression-review';
      document.body.appendChild(reviewHost);
      const row = b.r0(imports[0].transactions,[],[],[])[0];
      b.vz.createRoot(reviewHost).render(b.N.jsx(b.oS,{accountOptions:['Compte test'],accountValidated:true,
        categories:[],existingTransactions:[],row,tagCatalog:[],onChange:()=>{}}));
      return checks;
    });
    const tags = page.locator('#regression-filters fieldset').filter({has:page.getByText('Tags',{exact:true})});
    await tags.getByRole('button',{name:'Tout désélectionner'}).click();
    await page.waitForFunction(() => window.regressionVisibleIds.length === 0);
    await tags.getByRole('checkbox',{name:/^Maison/}).check();
    await page.waitForFunction(() => JSON.stringify(window.regressionVisibleIds) === '["t1","t3"]');
    await tags.getByRole('checkbox',{name:/^Vacances/}).check();
    await page.waitForFunction(() => JSON.stringify(window.regressionVisibleIds) === '["t1","t3"]');
    await tags.getByRole('checkbox',{name:/^Sans tag/}).check();
    await page.waitForFunction(() => window.regressionVisibleIds.length === 3);
    assert.equal(await page.locator('#regression-review').getByRole('combobox',{name:'Catégorie',exact:true}).inputValue(),'Alimentation');
    assert.equal(await page.locator('#regression-review').getByRole('combobox',{name:'Sous-catégorie',exact:true}).inputValue(),'Courses');
    results.push('filter checkbox interaction', 'imported category visible before saving', 'imported subcategory visible before saving');
    assert.deepEqual(errors, [], 'Application startup errors');
    console.log(`${results.length} regression checks passed.`);
    results.forEach(name => console.log(`  OK ${name}`));
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
