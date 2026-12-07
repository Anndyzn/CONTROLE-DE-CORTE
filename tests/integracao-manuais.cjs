const {test}=require('node:test')
const assert=require('node:assert/strict')
const crypto=require('node:crypto')
const {Pool}=require('pg')
const express=require('express')
const {executar}=require('../scripts/backup-lib.cjs')
test('manuais: cadastro, reenvio, fotos, edição concorrente e arquivo em PostgreSQL isolado',{timeout:120000},async()=>{
  const nome='corte-manuais-fixture-'+crypto.randomBytes(8).toString('hex'),senha=crypto.randomBytes(32).toString('hex')
  let criado=false,pool,servidor
  try{
    await executar('docker',['run','--detach','--rm','--name',nome,'--label','controle-corte.manuais-test=true','--publish','127.0.0.1::5432','--tmpfs','/var/lib/postgresql/data:rw,nosuid,nodev,size=268435456','--env','POSTGRES_PASSWORD','--env','POSTGRES_USER=manuais_fixture','--env','POSTGRES_DB=manuais_fixture','postgres:17'],{env:{POSTGRES_PASSWORD:senha}});criado=true
    for(let i=0;;i++){try{await executar('docker',['exec',nome,'pg_isready','-h','127.0.0.1','-U','manuais_fixture','-d','manuais_fixture']);break}catch(e){if(i>40)throw e;await new Promise(r=>setTimeout(r,500))}}
    const porta=Number((await executar('docker',['port',nome,'5432/tcp'])).trim().split(':').pop())
    pool=new Pool({host:'127.0.0.1',port:porta,user:'manuais_fixture',password:senha,database:'manuais_fixture',ssl:false})
    require.cache[require.resolve('../dist/database-pg')]={exports:{__esModule:true,default:pool}}
    const {prepararManuaisCorte}=require('../dist/services/manuais-corte');await prepararManuaisCorte()
    const legado=await pool.query("INSERT INTO manuais_corte(chave_envio,produto,medidas,orientacoes,foto,foto_tipo) VALUES($1,'LEGADO','80 cm','Não alterar',$2,'image/png') RETURNING id",[crypto.randomUUID(),Buffer.from('89504e470d0a1a0a','hex')])
    await prepararManuaisCorte();await prepararManuaisCorte()
    const migrado=(await pool.query('SELECT * FROM manuais_corte_pecas WHERE manual_id=$1',[legado.rows[0].id])).rows
    assert.equal(migrado.length,1);assert.equal(migrado[0].medidas,'80 cm');assert.equal(migrado[0].orientacoes,'Não alterar');assert.deepEqual(migrado[0].foto,Buffer.from('89504e470d0a1a0a','hex'))
    const app=express();app.use('/manuais-corte',require('../dist/routes/manuais-corte.routes').default)
    servidor=await new Promise(r=>{const s=app.listen(0,'127.0.0.1',()=>r(s))})
    const baseurl=`http://127.0.0.1:${servidor.address().port}/manuais-corte`
    const req=async(p='',method='GET',body)=>{const r=await fetch(baseurl+p,{method,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json()}}
    const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='
    const novo=()=>({chave_envio:crypto.randomUUID(),produto:' edredon  liso inferior ',variacao:'casal',medidas:'Largura 80 cm\nMargem 1 cm',orientacoes:'<script>texto literal</script>',foto:{tipo:'image/png',base64:png}})
    const base=novo(),[a,b]=await Promise.all([req('','POST',base),req('','POST',base)])
    assert.equal(a.status,201);assert.equal(b.status,201);assert.equal(a.data.manual.id,b.data.manual.id)
    const id=a.data.manual.id
    assert.equal(a.data.manual.produto,'EDREDON LISO INFERIOR');assert.equal(a.data.manual.tem_foto,true)
    assert.equal((await req('','POST',novo())).status,409)
    assert.equal((await req('','POST',{...base,medidas:'mudou'})).status,409)
    assert.equal((await req('','POST',{...novo(),variacao:'queen'})).status,201)
    const foto=await fetch(baseurl+'/'+id+'/foto');assert.equal(foto.headers.get('content-type'),'image/png');assert.equal(foto.headers.get('x-content-type-options'),'nosniff');assert.deepEqual(Buffer.from(await foto.arrayBuffer()),Buffer.from(png,'base64'))
    let lista=(await req('?produto=EDREDON%20LISO%20INFERIOR')).data;assert.equal(lista.manuais.length,2);assert.ok(!JSON.stringify(lista).includes(png));assert.equal(lista.manuais[0].medidas,undefined)
    assert.equal((await req('?busca=QUEEN')).data.manuais.length,1);assert.equal((await req('?busca=%25')).data.manuais.length,0)
    const update={...base,foto:null,versao:0,medidas:'Nova medida 90 cm'}
    const disputa=await Promise.all([req('/'+id,'PUT',update),req('/'+id,'PUT',update)])
    assert.deepEqual(disputa.map(r=>r.status).sort(),[200,412]);assert.equal((await req('/'+id)).data.manual.tem_foto,true)
    assert.equal((await req('/'+id,'PUT',{...update,versao:1,remover_foto:true})).status,200)
    assert.equal((await req('/'+id+'/foto')).status,404)
    assert.equal((await req('/'+id,'DELETE',{versao:1})).status,412)
    assert.equal((await req('/'+id,'DELETE',{versao:2})).status,200)
    assert.equal((await req('/'+id)).status,404);assert.equal((await req('','POST',base)).status,409)
    assert.equal((await req('','POST',novo())).status,201)
    assert.ok((await pool.query('SELECT arquivado_em FROM manuais_corte WHERE id=$1',[id])).rows[0].arquivado_em)
    assert.equal((await req('','POST',{...novo(),medidas:''})).status,400)
    assert.equal((await req('','POST',{...novo(),foto:{tipo:'image/svg+xml',base64:'PHN2Zy8+'}})).status,400)
    assert.equal((await req('','POST',{...novo(),foto:{tipo:'image/png',base64:'A'.repeat(3200000)}})).status,400)
    // Um conjunto é salvo e editado inteiro, com foto e identificação próprias de cada peça.
    const conjunto={chave_envio:crypto.randomUUID(),produto:'CONJUNTO FEMININO',resultado:'1 blazer e 1 vestido. Conferir a mesma cor.',foto_resultado:{tipo:'image/png',base64:png},pecas:[
      {nome:'Blazer',medidas:'Manga 60 cm',foto:{tipo:'image/png',base64:png}},
      {nome:'Vestido',medidas:'Comprimento 90 cm',foto:{tipo:'image/png',base64:png}}
    ]}
    const c=(await req('','POST',conjunto)).data.manual
    assert.equal(c.pecas.length,2);assert.deepEqual(c.pecas.map(p=>p.nome),['BLAZER','VESTIDO'])
    assert.equal(c.resultado,conjunto.resultado);assert.equal(c.tem_foto_resultado,true);assert.equal(c.resultado_foto,undefined)
    const pedidoCopia={produto:c.produto,variacao:'NOVA VERSÃO',versao:c.versao,chave_envio:crypto.randomUUID()}
    const [copiaA,copiaB]=await Promise.all([req(`/${c.id}/duplicar`,'POST',pedidoCopia),req(`/${c.id}/duplicar`,'POST',pedidoCopia)])
    assert.equal(copiaA.status,201);assert.equal(copiaB.status,201);assert.equal(copiaA.data.manual.id,copiaB.data.manual.id)
    const copia=copiaA.data.manual;assert.notEqual(copia.id,c.id);assert.equal(copia.pecas.length,2);assert.equal(copia.resultado,c.resultado);assert.equal(copia.tem_foto_resultado,true)
    assert.notEqual(copia.pecas[0].id,c.pecas[0].id)
    const fotoCopiada=await fetch(baseurl+`/${copia.id}/pecas/${copia.pecas[0].id}/foto`);assert.deepEqual(Buffer.from(await fotoCopiada.arrayBuffer()),Buffer.from(png,'base64'))
    const resultadoCopiado=await fetch(baseurl+`/${copia.id}/resultado/foto`);assert.deepEqual(Buffer.from(await resultadoCopiado.arrayBuffer()),Buffer.from(png,'base64'))
    assert.equal((await req(`/${c.id}/duplicar`,'POST',{...pedidoCopia,chave_envio:crypto.randomUUID(),variacao:''})).status,409)
    assert.equal((await req(`/${c.id}/duplicar`,'POST',{...pedidoCopia,variacao:'OUTRA'})).status,409)
    assert.equal((await req(`/${c.id}/duplicar`,'POST',{...pedidoCopia,chave_envio:'inválida'})).status,400)
    const alterarCopia={produto:copia.produto,variacao:copia.variacao,versao:0,resultado:'Somente na cópia',remover_foto_resultado:true,pecas:copia.pecas.map((p,i)=>({...p,medidas:i===0?'999 cm':p.medidas,remover_foto:i===0}))}
    assert.equal((await req('/'+copia.id,'PUT',alterarCopia)).status,200)
    const intacto=(await req('/'+c.id)).data.manual;assert.equal(intacto.versao,0);assert.equal(intacto.pecas[0].medidas,'Manga 60 cm');assert.equal(intacto.pecas[0].tem_foto,true);assert.equal(intacto.tem_foto_resultado,true)
    const resultadoFoto=await fetch(baseurl+`/${c.id}/resultado/foto`);assert.equal(resultadoFoto.status,200);assert.equal(resultadoFoto.headers.get('content-type'),'image/png');assert.deepEqual(Buffer.from(await resultadoFoto.arrayBuffer()),Buffer.from(png,'base64'))
    assert.equal((await req('','POST',conjunto)).data.manual.id,c.id)
    assert.equal((await req('','POST',{...conjunto,resultado:'Outro resultado'})).status,409)
    assert.equal((await req('','POST',{...conjunto,foto_resultado:null})).status,409)
    assert.equal((await req('','POST',{...conjunto,pecas:[conjunto.pecas[0]]})).status,409)
    for(const p of c.pecas){const r=await fetch(baseurl+`/${c.id}/pecas/${p.id}/foto`);assert.equal(r.status,200);assert.deepEqual(Buffer.from(await r.arrayBuffer()),Buffer.from(png,'base64'))}
    assert.equal((await req(`/${id}/pecas/${c.pecas[0].id}/foto`)).status,404)
    const outras=(await req('?produto=CONJUNTO%20FEMININO')).data.manuais[0]
    assert.deepEqual(outras.nomes_pecas,['BLAZER','VESTIDO']);assert.equal(outras.pecas,undefined)
    assert.equal(outras.tem_foto_resultado,true);assert.equal(outras.foto_peca_id,c.pecas[0].id);assert.equal(outras.resultado_foto,undefined)
    const modificado={produto:c.produto,variacao:c.variacao,versao:c.versao,pecas:c.pecas.map(p=>({...p,foto:null}))}
    assert.equal((await req('/'+c.id,'PUT',{...modificado,pecas:[{...modificado.pecas[0],id:migrado[0].id},modificado.pecas[1]]})).status,400)
    assert.equal((await req('/'+c.id)).data.manual.versao,c.versao) // Reversão da alteração inválida.
    assert.equal((await req('/'+c.id,'PUT',{...novo(),produto:c.produto,variacao:'',versao:c.versao})).status,400) // Cliente antigo não remove componentes.
    modificado.pecas[0].remover_foto=true;modificado.pecas[1].medidas='Comprimento 95 cm'
    const editado=await req('/'+c.id,'PUT',modificado);assert.equal(editado.status,200)
    assert.equal(editado.data.manual.pecas[0].tem_foto,false);assert.equal(editado.data.manual.pecas[1].tem_foto,true)
    assert.equal(editado.data.manual.resultado,conjunto.resultado);assert.equal(editado.data.manual.tem_foto_resultado,true)
    assert.equal((await req(`/${c.id}/duplicar`,'POST',{...pedidoCopia,chave_envio:crypto.randomUUID(),variacao:'DESATUALIZADA'})).status,412)
    assert.equal((await req(`/${c.id}/pecas/${c.pecas[0].id}/foto`)).status,404)
    assert.equal((await fetch(baseurl+`/${c.id}/pecas/${c.pecas[1].id}/foto`)).status,200)
    assert.equal((await req('/'+c.id,'PUT',modificado)).status,412)
    const invertido={produto:c.produto,variacao:'',versao:1,pecas:[...editado.data.manual.pecas].reverse()}
    const reordenado=await req('/'+c.id,'PUT',invertido);assert.equal(reordenado.status,200);assert.equal(reordenado.data.manual.pecas[0].nome,'VESTIDO')
    const uma={produto:c.produto,variacao:'',versao:2,pecas:[reordenado.data.manual.pecas[0]]}
    assert.equal((await req('/'+c.id,'PUT',uma)).data.manual.pecas.length,1)
    await prepararManuaisCorte();assert.equal((await req('/'+c.id)).data.manual.pecas.length,1) // Reiniciar não recria peças removidas.
    const limpar=await req('/'+c.id,'PUT',{...uma,versao:3,resultado:'',remover_foto_resultado:true})
    assert.equal(limpar.status,200);assert.equal(limpar.data.manual.resultado,'');assert.equal(limpar.data.manual.tem_foto_resultado,false);assert.equal(limpar.data.manual.pecas[0].tem_foto,true)
    assert.equal((await req(`/${c.id}/resultado/foto`)).status,404)
    assert.equal((await req('/'+c.id,'DELETE',{versao:4})).status,200)
    assert.equal((await req(`/${c.id}/duplicar`,'POST',{...pedidoCopia,chave_envio:crypto.randomUUID(),versao:4,variacao:'ARQUIVADA'})).status,412)
    // Todas as imagens sao testadas apenas neste banco descartavel.
    const imagem={tipo:'image/png',base64:png},galeria={chave_envio:crypto.randomUUID(),produto:'MANUAL TRES FOTOS',foto_resultado_legendas:['Resultado completo','Detalhe final','Conferencia'],foto_resultado:imagem,foto_resultado_2:imagem,foto_resultado_3:imagem,pecas:[{nome:'PECA',medidas:'60 cm',foto_legendas:['Frente','Verso','Detalhe da manga'],foto:imagem,foto_2:imagem,foto_3:imagem}]}
    const criada=await req('','POST',galeria);assert.equal(criada.status,201)
    const g=criada.data.manual;assert.deepEqual(g.foto_resultado_legendas,galeria.foto_resultado_legendas);assert.deepEqual(g.pecas[0].foto_legendas,galeria.pecas[0].foto_legendas);assert.deepEqual(g.fotos_resultado_posicoes,[1,2,3]);assert.deepEqual(g.pecas[0].fotos_posicoes,[1,2,3])
    assert.equal((await req('','POST',galeria)).data.manual.id,g.id)
    assert.equal((await req('','POST',{...galeria,foto_resultado_2:null})).status,409)
    assert.equal((await req('','POST',{...galeria,pecas:[{...galeria.pecas[0],foto_3:null}]})).status,409)
    for(const n of [1,2,3])for(const caminho of [`/${g.id}/resultado/foto?posicao=${n}`,`/${g.id}/pecas/${g.pecas[0].id}/foto?posicao=${n}`]){
      const r=await fetch(baseurl+caminho);assert.equal(r.status,200);assert.deepEqual(Buffer.from(await r.arrayBuffer()),Buffer.from(png,'base64'))
    }
    assert.equal((await req(`/${g.id}/resultado/foto?posicao=4`)).status,400)
    assert.equal((await req(`/${g.id}/pecas/${migrado[0].id}/foto?posicao=2`)).status,404)
    const duplicada=await req(`/${g.id}/duplicar`,'POST',{produto:g.produto,variacao:'COPIA',versao:0,chave_envio:crypto.randomUUID()});assert.equal(duplicada.status,201)
    assert.deepEqual(duplicada.data.manual.pecas[0].foto_legendas,['Frente','Verso','Detalhe da manga']);assert.deepEqual(duplicada.data.manual.foto_resultado_legendas,galeria.foto_resultado_legendas);assert.deepEqual(duplicada.data.manual.pecas[0].fotos_posicoes,[1,2,3]);assert.deepEqual(duplicada.data.manual.fotos_resultado_posicoes,[1,2,3])
    const edit=await req(`/${g.id}`,'PUT',{produto:g.produto,versao:0,remover_foto_resultado_2:true,pecas:[{...g.pecas[0],remover_foto:true,remover_foto_2:true}]});assert.equal(edit.status,200)
    assert.deepEqual(edit.data.manual.pecas[0].foto_legendas,['','','Detalhe da manga']);assert.deepEqual(edit.data.manual.foto_resultado_legendas,['Resultado completo','','Conferencia']);assert.deepEqual(edit.data.manual.pecas[0].fotos_posicoes,[3]);assert.deepEqual(edit.data.manual.fotos_resultado_posicoes,[1,3])
    assert.equal((await req(`/${g.id}/pecas/${g.pecas[0].id}/foto?posicao=2`)).status,404)
    assert.equal((await fetch(baseurl+`/${g.id}/pecas/${g.pecas[0].id}/foto`)).status,200)
    await prepararManuaisCorte();const preservada=(await req(`/${g.id}`)).data.manual;assert.deepEqual(preservada.pecas[0].fotos_posicoes,[3])
    const listaGaleria=(await req('?produto=MANUAL%20TRES%20FOTOS')).data.manuais.find(m=>m.id===g.id);assert.equal(listaGaleria.foto_peca_posicao,3);assert.equal(JSON.stringify(listaGaleria).includes(png),false)
    const reposta=await req(`/${g.id}`,'PUT',{produto:g.produto,versao:1,foto_resultado_2:imagem,pecas:[{...preservada.pecas[0],foto_2:imagem}]});assert.equal(reposta.status,200);assert.deepEqual(reposta.data.manual.pecas[0].fotos_posicoes,[2,3])
    const somenteLegenda=await req(`/${g.id}`,'PUT',{produto:g.produto,versao:2,foto_resultado_legendas:['Resultado revisado','','Conferencia'],pecas:[{...reposta.data.manual.pecas[0],foto_legendas:['','Verso revisado','Detalhe da manga']}]});assert.equal(somenteLegenda.status,200);assert.deepEqual(somenteLegenda.data.manual.pecas[0].fotos_posicoes,[2,3]);assert.equal(somenteLegenda.data.manual.pecas[0].foto_legendas[1],'Verso revisado')
    const origemCopia=(await req(`/${duplicada.data.manual.id}`)).data.manual;assert.deepEqual(origemCopia.pecas[0].fotos_posicoes,[1,2,3])
    const rls=await pool.query("SELECT relrowsecurity FROM pg_class WHERE relname='manuais_corte'");assert.equal(rls.rows[0].relrowsecurity,true)
  }finally{if(servidor)await new Promise(r=>servidor.close(r));if(pool)await pool.end();if(criado)await executar('docker',['rm','--force',nome])}
})
