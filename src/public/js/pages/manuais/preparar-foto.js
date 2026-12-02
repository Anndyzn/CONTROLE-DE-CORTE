const limite=2*1024*1024
const ler=blob=>new Promise((resolve,reject)=>{
  const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(new Error('Não foi possível ler a foto. Tente novamente.'));r.readAsDataURL(blob)
})

export async function prepararFotoManual(arquivo){
  const tipo=arquivo.type||(/\.jpe?g$/i.test(arquivo.name)?'image/jpeg':/\.png$/i.test(arquivo.name)?'image/png':/\.webp$/i.test(arquivo.name)?'image/webp':'')
  if(!['image/jpeg','image/png','image/webp'].includes(tipo))throw new Error('Use uma foto JPG, PNG ou WebP. Se a câmera gerar HEIC, escolha o formato JPG.')
  if(!arquivo.size||arquivo.size>30*1024*1024)throw new Error('Escolha uma foto de até 30 MB para ajustar automaticamente.')
  const original=await ler(arquivo),img=new Image();img.src=original
  let canvas
  try{
    try{await img.decode()}catch{throw new Error('Não foi possível abrir esta foto. Tire outra ou escolha uma imagem válida.')}
    if(!img.naturalWidth||!img.naturalHeight)throw new Error('A foto está vazia. Selecione outra imagem.')
    if(arquivo.size<=limite)return {foto:{tipo,base64:original.split(',')[1]},url:original,ajustada:false}
    canvas=document.createElement('canvas')
    const contexto=canvas.getContext('2d');if(!contexto)throw new Error('Este navegador não conseguiu ajustar a foto. Tente outro navegador.')
    let escala=Math.min(1,2600/Math.max(img.naturalWidth,img.naturalHeight))
    for(let tentativa=0;tentativa<4;tentativa++,escala*=0.75){
      canvas.width=Math.max(1,Math.round(img.naturalWidth*escala));canvas.height=Math.max(1,Math.round(img.naturalHeight*escala))
      contexto.fillStyle='#fff';contexto.fillRect(0,0,canvas.width,canvas.height);contexto.drawImage(img,0,0,canvas.width,canvas.height)
      for(const qualidade of [0.92,0.82,0.7,0.56]){
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',qualidade))
        if(!blob)throw new Error('Não foi possível ajustar esta foto. Tire outra ou escolha uma imagem menor.')
        if(blob.size<=limite){const url=await ler(blob);return {foto:{tipo:blob.type,base64:url.split(',')[1]},url,ajustada:true}}
      }
    }
    throw new Error('Não foi possível reduzir a foto. Tente tirar outra mais perto do risco.')
  }finally{img.src='';if(canvas){canvas.width=0;canvas.height=0}}
}
