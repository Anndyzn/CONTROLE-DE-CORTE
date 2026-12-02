let contexto=null
export function somAvisosLiberado(){return contexto?.state==='running'}
export async function liberarSomAvisos(){
  try {
    const Audio=window.AudioContext||window.webkitAudioContext
    if(!Audio)return false
    contexto ||= new Audio()
    if(contexto.state!=='running')await contexto.resume()
    return somAvisosLiberado()
  }catch{return false}
}
// Executado apenas depois de uma interação do usuário liberar o áudio.
export function tocarSomAviso(){
  if(!somAvisosLiberado())return false
  try {
    const agora=contexto.currentTime
    for(const [frequencia,atraso] of [[660,0],[880,0.22]]) {
      const nota=contexto.createOscillator(),volume=contexto.createGain(),inicio=agora+atraso
      nota.type='sine';nota.frequency.setValueAtTime(frequencia,inicio)
      volume.gain.setValueAtTime(0,inicio);volume.gain.linearRampToValueAtTime(0.12,inicio+0.025);volume.gain.exponentialRampToValueAtTime(0.001,inicio+0.3)
      nota.connect(volume);volume.connect(contexto.destination)
      nota.onended=()=>{nota.disconnect();volume.disconnect()};nota.start(inicio);nota.stop(inicio+0.32)
    }
    return true
  }catch{return false}
}
