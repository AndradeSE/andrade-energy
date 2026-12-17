const { test } = require("node:test");
const assert = require("node:assert/strict");
const { transformFileSync, transformSync } = require("@babel/core");
const { night, nightStyle, nightColor } = require("../theme/nightPalette.ts");
const { resolve } = require("node:path");
const plugin = require("../mobile-theme.cjs");
const opts = { babelrc:false, configFile:false, plugins:[plugin], parserOpts:{plugins:["jsx","typescript"]} };

test("cores de fundo, texto e ícone são independentes", () => {
  const original = Object.freeze({color:"#032F25",backgroundColor:"#FFFFFF",borderColor:"#dce7e0",padding:12});
  const adapted = nightStyle(original);
  assert.deepEqual(adapted,{color:night.text,backgroundColor:night.surface,borderColor:night.border,padding:12});
  assert.equal(adapted,nightStyle(original));
  assert.equal(nightColor("#FFFFFF"),"#FFFFFF");
  assert.equal(nightColor("#005C40"),night.green);
  assert.equal(nightColor("#005C40","background"),"#005C40");
});
test("composição de estilos, animações e toque preservados", () => {
  const animated = {};
  const style = nightStyle(({pressed})=>[null, false,{backgroundColor:"#F7F9F7",opacity:animated},pressed&&{color:"#DC2626"}]);
  assert.deepEqual(style({pressed:true}),[null,false,{backgroundColor:night.background,opacity:animated},{color:night.danger}]);
  assert.equal(nightStyle({backgroundColor:"transparent"}).backgroundColor,"transparent");
});
test("legibilidade dos pares de cores do tema", () => {
  const y = c => c.slice(1).match(/../g).reduce((sum,s,i) => {
    const x=parseInt(s,16)/255;
    return sum + [0.2126,0.7152,0.0722][i]*(x<=0.04045?x/12.92:((x+.055)/1.055)**2.4);
  },0);
  for (const bg of [night.background,night.field,night.surface]) {
    for (const ink of [night.text,night.muted,night.green,night.danger,night.link,night.warning]) {
      assert.ok((y(ink)+.05)/(y(bg)+.05)>=4.5);
    }
  }
});
test("um hook incondicional por componente, sem hooks dentro do map", () => {
  const code = transformSync("function Card({items}) {if(!items)return null;return items.map(i=><Text style={i.s}>{i.label}</Text>)}",
    {...opts,filename:resolve("components/Card.tsx")}).code;
  assert.equal(code.match(/useMobileTheme\(\)/g)?.length,1);
  assert.ok(code.indexOf("useMobileTheme()")<code.indexOf("if (!items)"));
  assert.ok(code.includes(".text(i.s)"));
});
test("home, perfil, gráficos e telas protegidas recebem o tema, logo preservada", () => {
  for (const file of ["components/cliente/ClienteHome.tsx","components/dashboard/DashboardGestor.tsx","app/(tabs)/perfil.tsx","components/ui/MonthlyBars.tsx","app/autoleitura.tsx"]) {
    assert.match(transformFileSync(file,opts).code,/useMobileTheme\(\)/,file);
  }
  assert.match(transformFileSync("components/cliente/EconomiaChart.tsx",opts).code,/<MonthlyBars/);
  assert.doesNotMatch(transformFileSync("components/brand/PortalBrandLogo.tsx",opts).code,/useMobileTheme/);
});

test("atalhos e cabeçalhos seguem o fundo escuro", () => {
  assert.match(transformFileSync("components/QuickAccessCarousel.tsx",opts).code,/<Pressable.*?style=\{.*?\.style\(/s);
  assert.match(transformFileSync("components/ui/AppHeader.tsx",opts).code,/\.gradient\(/);
  assert.match(transformSync("function Card(){return <ShortcutButton style={s}/>}",{...opts,filename:resolve("components/Card.tsx")}).code,/\.style\(s\)/); assert.equal(nightColor("#C8F3D4","background"),"#17483D");
});
