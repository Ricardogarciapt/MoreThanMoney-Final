const {chromium}=require('playwright');(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:1080,height:1920}});p.on('console',m=>console.log('c',m.text()));p.on('pageerror',e=>console.log('err',e.message));
await p.goto('http://localhost:8765/index2.html');await p.waitForFunction('window.pronto',null,{timeout:60000});
const only=process.argv[2];const fps=30,T=4.0;const frames=only?only.split(',').map(Number):[...Array(Math.round(fps*T)).keys()];
for(const f of frames){await p.evaluate(t=>window.renderAt(t),f/fps*1.5);await p.screenshot({path:`/tmp/intro/f3/${String(f).padStart(4,'0')}.png`});}
await b.close()})()
