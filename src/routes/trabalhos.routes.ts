import { Router } from "express"
import { assumirTrabalho, listarTrabalhos, alterarTrabalho, comecarCorte, etapaDoCorte } from "../services/trabalho-corte"
import { numeroCorteValido } from "../utils/validacoes"
import { ErroRegra } from "../services/corte-bloqueado"
const router=Router()
router.put('/cortes/:numero/trabalhos/:id/horario',async(req,res)=>{
  if(!numeroCorteValido(req.params.numero)||!numeroCorteValido(req.params.id))return res.status(400).json({erro:'Corte ou início inválido.'})
  const permitidos=new Set(['hora_inicio','versao','responsavel','motivo'])
  if(!req.body||Object.keys(req.body).some(campo=>!permitidos.has(campo)))return res.status(403).json({erro:'Esta ação permite alterar somente a hora de início.'})
  try{return res.json(await alterarTrabalho(Number(req.params.numero),Number(req.params.id),req.body,false,true))}
  catch(e){if(e instanceof ErroRegra)return res.status(e.status).json({erro:e.message});return res.status(500).json({erro:'Não foi possível corrigir o horário. Os campos foram mantidos.'})}
})
for(const metodo of ["put","delete"] as const)router[metodo]("/cortes/:numero/trabalhos/:id",async(req,res)=>{
  if(!numeroCorteValido(req.params.numero)||!numeroCorteValido(req.params.id))return res.status(400).json({erro:"Corte ou início inválido."})
  try{return res.json(await alterarTrabalho(Number(req.params.numero),Number(req.params.id),req.body,metodo==="delete"))}
  catch(e){if(e instanceof ErroRegra)return res.status(e.status).json({erro:e.message});console.error("Erro ao alterar início:",e);return res.status(500).json({erro:"Não foi possível alterar o início. Os dados foram mantidos."})}
})
router.post('/cortes/:numero/trabalhos/:id/comecar-corte',async(req,res)=>{
  if(!numeroCorteValido(req.params.numero)||!numeroCorteValido(req.params.id))return res.status(400).json({erro:'Corte ou trabalho inválido.'})
  try{return res.json(await comecarCorte(Number(req.params.numero),Number(req.params.id),req.body))}
  catch(e){if(e instanceof ErroRegra)return res.status(e.status).json({erro:e.message});console.error('Falha ao iniciar corte:',e);return res.status(500).json({erro:'Não foi possível começar o corte. Confira o trabalho e tente novamente.'})}
})
router.post("/cortes/:numero/trabalhos",async(req,res)=>{
  if(!numeroCorteValido(req.params.numero))return res.status(400).json({erro:"Corte inválido."})
  try{const r=await assumirTrabalho(Number(req.params.numero),req.body);return res.status(r.novo?201:200).json(r)}
  catch(e){if(e instanceof ErroRegra)return res.status(e.status).json({erro:e.message});console.error("Erro ao assumir trabalho:",e);return res.status(500).json({erro:"Não foi possível registrar o início do trabalho."})}
})
router.get("/cortes/:numero/trabalhos",async(req,res)=>{
  if(!numeroCorteValido(req.params.numero))return res.status(400).json({erro:"Corte inválido."})
  try{res.setHeader("Cache-Control","no-store");return res.json({trabalhos:await listarTrabalhos(Number(req.params.numero)),atividade_atual:await etapaDoCorte(Number(req.params.numero))})}
  catch(e){console.error("Erro ao consultar trabalho:",e);return res.status(500).json({erro:"Não foi possível consultar os trabalhos deste corte."})}
})
export default router
