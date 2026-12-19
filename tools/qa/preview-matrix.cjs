const assert = require('node:assert/strict');
const playwright = require('playwright');

async function check() {
  const engine=process.env.PREVIEW_ENGINE || 'chromium';
  const browser=await playwright[engine].launch({
    executablePath:process.env.PREVIEW_BROWSER || undefined,
  });
  try {
    const page=await browser.newPage({viewport:{width:1280,height:800}});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',message=>{if(message.type()==='error') errors.push(message.text());});
    await page.goto(process.env.PREVIEW_URL || 'http://127.0.0.1:3000/');
    await page.getByRole('button',{name:'Brush 2 leaves'}).waitFor();
    const sample=()=>page.locator('#animal').evaluate(canvas=>
      canvas.getContext('2d').getImageData(canvas.width/2,canvas.height/2,1,1).data.some(Boolean)
    );
    await page.waitForFunction(async()=>document.querySelector('#animal').width>400);
    assert.equal(await sample(),true);
    await page.getByRole('button',{name:'Try a sick day'}).click();
    await page.locator('#animal').click();
    await page.waitForFunction(()=>document.querySelector('#health').textContent==='Recovering');
    await page.getByRole('button',{name:'Wardrobe'}).click();
    await page.getByRole('button',{name:/Moss pullover/}).click();
    await page.getByRole('button',{name:'Rose',exact:true}).click();
    assert.equal(await page.getByRole('button',{name:/Moss pullover/}).getAttribute('aria-pressed'),'true');
    await page.getByRole('button',{name:'Ground',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('[data-place="ground"]').getAttribute('aria-pressed')==='true');
    await page.setViewportSize({width:390,height:844});
    await page.getByRole('button',{name:'Care',exact:true}).click();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
    assert.deepEqual(errors,[]);
    console.log(engine+' preview passed at 1280 and 390 CSS pixels.');
  } finally { await browser.close(); }
}
check().catch(error=>{console.error(error);process.exitCode=1;});
