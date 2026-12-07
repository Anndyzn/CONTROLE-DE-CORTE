const {test}=require('node:test')
const assert=require('node:assert/strict')
require.cache[require.resolve('../dist/database-pg')]={exports:{__esModule:true,default:{}}}
const {validarManual,validarFotoManual,validarIdManual}=require('../dist/services/manuais-corte')
test('manual: nomes seguem o padrão existente; variação e orientações são opcionais',()=>{
  const m=validarManual({produto:' edredon   liso inferior ',medidas:' Corpo: 80 cm\nMargem: 1 cm '})
  assert.equal(m.produto,'EDREDON LISO INFERIOR');assert.equal(m.variacao,'');assert.equal(m.medidas,'Corpo: 80 cm\nMargem: 1 cm');assert.equal(m.orientacoes,'');assert.equal(m.foto,null)
  assert.equal(validarManual({produto:'conjunto',variacao:' frente  e punho ',medidas:'10 cm'}).variacao,'FRENTE E PUNHO')
})
test('manual: campos obrigatórios, limites e remoção de foto são validados',()=>{
  const base={produto:'MANTA',medidas:'1 m'}
  for(const d of [{...base,produto:''},{...base,medidas:''},{...base,variacao:'a'.repeat(101)},{...base,medidas:'a'.repeat(6001)},{...base,orientacoes:42},{...base,remover_foto:'sim'},{...base,remover_foto:true,foto:{}}])assert.throws(()=>validarManual(d),e=>e.status===400)
  assert.equal(validarManual({...base,remover_foto:true}).removerFoto,true)
  for(const id of ['0','-1','1.2','2147483648','1 OR 1=1'])assert.throws(()=>validarIdManual(id))
  assert.equal(validarIdManual('123'),123)
})
test('manual: aceita assinaturas de imagem e recusa SVG, MIME incorreto e base64 inválido',()=>{
  for(const [tipo,hex] of [['image/png','89504e470d0a1a0a'],['image/jpeg','ffd8ffe0'],['image/webp','524946460000000057454250']]){
    const dados=Buffer.from(hex,'hex');assert.deepEqual(validarFotoManual({tipo,base64:dados.toString('base64')}).dados,dados)
  }
  for(const foto of [{tipo:'image/svg+xml',base64:Buffer.from('<svg/>').toString('base64')},{tipo:'image/png',base64:'abcd!'},{tipo:'image/jpeg',base64:'YWJjZA=='},{tipo:'image/png',base64:''}])assert.throws(()=>validarFotoManual(foto),e=>e.status===400)
})
test('manual: foto de 2 MB não estoura a pilha; excesso é recusado',()=>{
  const b=Buffer.alloc(2097152);Buffer.from('89504e470d0a1a0a','hex').copy(b)
  assert.equal(validarFotoManual({tipo:'image/png',base64:b.toString('base64')}).dados.length,2097152)
  assert.throws(()=>validarFotoManual({tipo:'image/png',base64:Buffer.concat([b,Buffer.alloc(1)]).toString('base64')}),e=>e.status===400)
})
test('manual: peças do conjunto têm medidas e fotos independentes, com nomes claros',()=>{
  const base={produto:'CONJUNTO FEMININO',pecas:[{nome:' Blazer ',medidas:'Manga 60 cm'},{nome:'Vestido',medidas:'Comprimento 90 cm',orientacoes:'Sentido do fio'}]}
  const m=validarManual(base)
  assert.deepEqual(m.pecas.map(p=>p.nome),['BLAZER','VESTIDO']);assert.equal(m.pecas[1].medidas,'Comprimento 90 cm')
  for(const pecas of [[],Array.from({length:7},(_,i)=>({nome:String(i),medidas:'1 cm'})),[{nome:'Blazer',medidas:'1 cm'},{nome:' blazer ',medidas:'2 cm'}],[{medidas:'1 cm'},{nome:'Vestido',medidas:'2 cm'}],[{id:2,nome:'Blazer',medidas:'1 cm'},{id:2,nome:'Vestido',medidas:'2 cm'}]])assert.throws(()=>validarManual({...base,pecas}),e=>e.status===400)
})
test('manual: resultado geral é opcional e valida texto e foto sem alterar as peças',()=>{
  const base={produto:'CONJUNTO',pecas:[{nome:'BLAZER',medidas:'60 cm'},{nome:'VESTIDO',medidas:'90 cm'}]}
  assert.equal(validarManual(base).resultado,undefined)
  const m=validarManual({...base,resultado:'  1 blazer + 1 vestido\nMesma cor.  '})
  assert.equal(m.resultado,'1 blazer + 1 vestido\nMesma cor.');assert.equal(m.pecas.length,2)
  for(const d of [{resultado:'a'.repeat(6001)},{resultado:42},{resultado:null},{remover_foto_resultado:'sim'},{foto_resultado:{tipo:'image/svg+xml',base64:'PHN2Zy8+'}},{remover_foto_resultado:true,foto_resultado:{}}])assert.throws(()=>validarManual({...base,...d}),e=>e.status===400)
})

test('manual valida cada foto extra e sua exclusao independente',()=>{
  const foto={tipo:'image/png',base64:'iVBORw0KGgo='},base={produto:'CONJUNTO',medidas:'60 cm',foto,foto_2:foto,foto_3:foto,foto_resultado:foto,foto_resultado_2:foto,foto_resultado_3:foto}
  const m=validarManual(base);assert.equal(m.pecas[0].fotosExtras.length,2);assert.equal(m.fotosResultadoExtras.length,2)
  for(const dados of [{foto_2:{tipo:'image/svg+xml',base64:'PHN2Zy8+'}},{remover_foto_3:true},{remover_foto_resultado_2:true},{remover_foto_2:'sim'},{foto_4:foto},{foto_resultado_4:foto}])assert.throws(()=>validarManual({...base,...dados}),e=>e.status===400)
  assert.equal(validarManual({...base,foto_2:null,remover_foto_2:true}).pecas[0].fotosExtras[0].remover,true)
})

test('legendas sao opcionais, preservam texto literal e tem limite por foto',()=>{
  const base={produto:'MANTA',medidas:'60 cm'},legendas=['  Frente  ','<b>Verso</b>','a'.repeat(200)]
  const m=validarManual({...base,foto_legendas:legendas,foto_resultado_legendas:legendas})
  assert.deepEqual(m.pecas[0].legendas,['Frente','<b>Verso</b>','a'.repeat(200)]);assert.deepEqual(m.legendasResultado,m.pecas[0].legendas)
  assert.equal(validarManual(base).legendasResultado,undefined)
  for(const invalida of [null,'texto',[],['uma'],['','','',''],['a'.repeat(201),'',''],['',3,'']]){
    assert.throws(()=>validarManual({...base,foto_legendas:invalida}),e=>e.status===400)
    assert.throws(()=>validarManual({...base,foto_resultado_legendas:invalida}),e=>e.status===400)
  }
})
