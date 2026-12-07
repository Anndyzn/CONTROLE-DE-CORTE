import express, {Router,Response} from 'express'
import {ErroRegra} from '../services/corte-bloqueado'
import {listarManuais,obterManual,fotoManual,fotoResultadoManual,criarManual,atualizarManual,arquivarManual,duplicarManual,validarPosicaoFoto,validarIdManual} from '../services/manuais-corte'
const router=Router()
router.use(express.json({limit:'60mb'}))
router.use((_req,res,next)=>{res.setHeader('Cache-Control','no-store');next()})
function falha(res:Response,e:unknown){
  if(e instanceof ErroRegra)return res.status(e.status).json({erro:e.message})
  console.error('Falha nos manuais de corte:',e);return res.status(500).json({erro:'Não foi possível concluir. Seus campos foram mantidos; tente novamente.'})
}
router.get('/',async(req,res)=>{try{res.json(await listarManuais(req.query.busca??'',req.query.produto??''))}catch(e){falha(res,e)}})
router.get('/:id/foto',async(req,res)=>{try{const m=await fotoManual(validarIdManual(req.params.id),null,validarPosicaoFoto(req.query.posicao));res.setHeader('X-Content-Type-Options','nosniff');res.type(m.foto_tipo).send(m.foto)}catch(e){falha(res,e)}})
router.get('/:id/pecas/:pecaId/foto',async(req,res)=>{try{const m=await fotoManual(validarIdManual(req.params.id),validarIdManual(req.params.pecaId),validarPosicaoFoto(req.query.posicao));res.setHeader('X-Content-Type-Options','nosniff');res.type(m.foto_tipo).send(m.foto)}catch(e){falha(res,e)}})
router.get('/:id/resultado/foto',async(req,res)=>{try{const m=await fotoResultadoManual(validarIdManual(req.params.id),validarPosicaoFoto(req.query.posicao));res.setHeader('X-Content-Type-Options','nosniff');res.type(m.foto_tipo).send(m.foto)}catch(e){falha(res,e)}})
router.get('/:id',async(req,res)=>{try{res.json({manual:await obterManual(validarIdManual(req.params.id))})}catch(e){falha(res,e)}})
router.post('/',async(req,res)=>{try{res.status(201).json({manual:await criarManual(req.body)})}catch(e){falha(res,e)}})
router.post('/:id/duplicar',async(req,res)=>{try{res.status(201).json({manual:await duplicarManual(validarIdManual(req.params.id),req.body)})}catch(e){falha(res,e)}})
router.put('/:id',async(req,res)=>{try{res.json({manual:await atualizarManual(validarIdManual(req.params.id),req.body)})}catch(e){falha(res,e)}})
router.delete('/:id',async(req,res)=>{try{res.json(await arquivarManual(validarIdManual(req.params.id),req.body))}catch(e){falha(res,e)}})
router.use((e:any,_req:express.Request,res:Response,next:express.NextFunction)=>{
  if(e?.type==='entity.too.large')return res.status(413).json({erro:'O envio excedeu o limite. Use fotos de até 2 MB: até 3 por peça e 3 para o resultado.'})
  if(e?.type==='entity.parse.failed')return res.status(400).json({erro:'Dados inválidos. Revise a ficha e tente novamente.'})
  next(e)
})
export default router
