const {test,beforeEach}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
let preparar,dimensoes,qualidades,tamanhos,seq=0,decodificar
beforeEach(async()=>{
  dimensoes=[];qualidades=[];tamanhos=[3*1024*1024,1500000];decodificar=async()=>{}
  globalThis.FileReader=class{readAsDataURL(blob){this.result=`data:${blob.type||'image/jpeg'};base64,${blob.marcador||'Rk9UTw=='}`;queueMicrotask(()=>this.onload())}}
  globalThis.Image=class{constructor(){this.naturalWidth=6000;this.naturalHeight=4000}decode(){return decodificar()}}
  globalThis.document={createElement:tag=>{assert.equal(tag,'canvas');return {width:0,height:0,getContext(){return {fillRect(){},drawImage:(_i,_x,_y,w,h)=>dimensoes.push([w,h])}},toBlob(fn,tipo,q){qualidades.push(q);fn({type:tipo,size:tamanhos.shift()??1000000,marcador:'UkVEVVpJREE='})}}}}
  const source=fs.readFileSync('src/public/js/pages/manuais/preparar-foto.js','utf8')
  preparar=(await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}#${++seq}`)).prepararFotoManual
})
test('foto de câmera acima de 2 MB é redimensionada e comprimida antes do envio',async()=>{
  const d=await preparar({name:'CAMERA.JPG',type:'image/jpeg',size:12*1024*1024})
  assert.equal(d.ajustada,true);assert.equal(d.foto.tipo,'image/jpeg');assert.equal(d.foto.base64,'UkVEVVpJREE=');assert.deepEqual(dimensoes,[[2600,1733]]);assert.deepEqual(qualidades,[0.92,0.82])
})
test('imagem dentro do limite mantém seu conteúdo e PNG com transparência',async()=>{
  const d=await preparar({name:'risco.png',type:'image/png',size:10000,marcador:'T1JJR0lOQUw='})
  assert.equal(d.ajustada,false);assert.equal(d.foto.tipo,'image/png');assert.equal(d.foto.base64,'T1JJR0lOQUw=');assert.equal(dimensoes.length,0)
})
test('foto com MIME vazio pode usar a extensão; formato não suportado e arquivo corrompido têm erros claros',async()=>{
  assert.equal((await preparar({name:'camera.JPG',type:'',size:10000})).foto.tipo,'image/jpeg')
  await assert.rejects(()=>preparar({name:'camera.heic',type:'image/heic',size:10000}),/HEIC/)
  await assert.rejects(()=>preparar({name:'camera.jpg',type:'image/jpeg',size:31*1024*1024}),/30 MB/)
  decodificar=async()=>{throw new Error('Arquivo inválido')};await assert.rejects(()=>preparar({type:'image/jpeg',size:10000}),/abrir esta foto/)
})
