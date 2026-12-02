import {Router,Response} from 'express'
import {ErroRegra} from '../services/corte-bloqueado'
import {obterAvisos,configurarAvisos,enviarAviso,listarAvisosAdmin,cancelarAviso} from '../services/avisos'
const router=Router()
function falha(res:Response,e:unknown){
  if(e instanceof ErroRegra)return res.status(e.status).json({erro:e.message})
  console.error('Falha nos avisos:',(e as any)?.code||'erro interno')
  return res.status(500).json({erro:'Não foi possível carregar ou salvar o aviso. Tente novamente.'})
}
router.get('/avisos',async(_req,res)=>{try{res.json(await obterAvisos())}catch(e){falha(res,e)}})
router.get('/admin/avisos',async(_req,res)=>{try{res.json(await listarAvisosAdmin())}catch(e){falha(res,e)}})
router.put('/admin/avisos/configuracao',async(req,res)=>{try{res.json({configuracao:await configurarAvisos(req.body)})}catch(e){falha(res,e)}})
router.post('/admin/avisos',async(req,res)=>{try{res.status(201).json({aviso:await enviarAviso(req.body)})}catch(e){falha(res,e)}})
router.delete('/admin/avisos/:id',async(req,res)=>{try{res.json(await cancelarAviso(req.params.id))}catch(e){falha(res,e)}})
export default router
