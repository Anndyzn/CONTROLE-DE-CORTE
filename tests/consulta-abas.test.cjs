const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
test('abas dos detalhes preservam os dados e não mudam durante a atualização do mesmo corte',async()=>{
  const els={},eventos={}
  for(const id of ['abaResumoConsulta','dashboardCorte','abaProducaoConsulta','painelProducaoConsulta','abaPisConsulta','painelPisConsulta'])els[id]={eventos:{},hidden:false,conteudo:'Não apagar',addEventListener(n,f){this.eventos[n]=f},setAttribute(k,v){this[k]=v},focus(){this.focado=true}}
  globalThis.document={getElementById:id=>els[id],addEventListener(n,f){eventos[n]=f}}
  const fonte=fs.readFileSync('src/public/js/pages/consultar/abas.js','utf8')
  const m=await import(`data:text/javascript;base64,${Buffer.from(fonte).toString('base64')}`);m.inicializarAbasDetalhesConsulta()
  eventos['consulta-corte-aberto']({detail:944});els.abaPisConsulta.eventos.click()
  assert.equal(els.painelPisConsulta.hidden,false);assert.equal(els.dashboardCorte.hidden,true);assert.equal(els.painelPisConsulta.conteudo,'Não apagar')
  eventos['consulta-corte-aberto']({detail:944});assert.equal(els.painelPisConsulta.hidden,false)
  eventos['consulta-corte-aberto']({detail:945});assert.equal(els.dashboardCorte.hidden,false);assert.equal(els.painelPisConsulta.hidden,true)
  els.abaResumoConsulta.eventos.keydown({key:'ArrowRight',preventDefault(){}});assert.equal(els.painelProducaoConsulta.hidden,false);assert.equal(els.abaProducaoConsulta.focado,true)
})
