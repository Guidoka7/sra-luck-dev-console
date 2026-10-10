const { requireSession } = require('./_lib/rbac');
const { json } = require('./_lib/http');
const VALID_UF = new Set('AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' '));
module.exports = async function handler(req,res) {
 if(req.method!=='GET')return json(res,405,{erro:'Método não permitido.'});
 const actor=await requireSession(req,res,'monitoring.view');
 if(!actor)return;
 const uf=String(req.query?.uf||'').toUpperCase();
 if(!VALID_UF.has(uf))return json(res,400,{erro:'UF inválida.'});
 const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),8000);
 try{
  const response=await fetch('https://servicodados.ibge.gov.br/api/v1/localidades/estados/'+uf+'/municipios?orderBy=nome',{signal:controller.signal,redirect:'error',headers:{Accept:'application/json'}});
  if(!response.ok)return json(res,503,{erro:'Não foi possível consultar o IBGE.'});
  const data=await response.json();
  if(!Array.isArray(data))return json(res,503,{erro:'Resposta inesperada do IBGE.'});
  return json(res,200,{uf,cidades:data.map(x=>({codigo:Number(x.id),nome:String(x.nome||'')})).filter(x=>Number.isInteger(x.codigo)&&x.nome.length>0)});
 }catch{return json(res,503,{erro:'Serviço de municípios indisponível. Tente novamente.'})}
 finally{clearTimeout(timeout)}
};
