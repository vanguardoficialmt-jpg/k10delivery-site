
/* ================= K10 · 01/12/2026 · Del Valle 1 L (Uva, Maracujá, Pêssego) e novos itens ================= */
Object.assign(ASSETS,{
 "delvalle-1l":"assets/img/produtos/dv1l-3sabores.webp",
 "dv1l-uva":"assets/img/produtos/dv1l-uva.webp",
 "dv1l-maracuja":"assets/img/produtos/dv1l-maracuja.webp",
 "dv1l-pessego":"assets/img/produtos/dv1l-pessego.webp",
 "dv-lata-pessego":"assets/img/produtos/dv-lata-pessego.webp",
 "dv-lata-uva":"assets/img/produtos/dv-lata-uva.webp",
 "cup-carne-defumada":"assets/img/produtos/cup-carne-defumada.webp",
 "cup-galinha-caipira":"assets/img/produtos/cup-galinha-caipira.webp",
 "cup-galinha-picante":"assets/img/produtos/cup-galinha-picante.webp",
 "lamen-galinha-caipira":"assets/img/produtos/lamen-galinha-caipira.webp",
 "lamen-carne":"assets/img/produtos/lamen-carne.webp",
 "copo-700ml":"assets/img/produtos/copo-700ml.webp"});
FLAVORS['delvalle-1l']=[['Uva','dv1l-uva'],['Maracujá','dv1l-maracuja'],['Pêssego','dv1l-pessego']];
const NP1201=[
 {id:'dv-lata-pessego',name:'Del Valle Pêssego lata',description:'290 ml',category:'Água, suco e gelo',brand:'Del Valle',price:500},
 {id:'dv-lata-uva',name:'Del Valle Uva lata',description:'290 ml',category:'Água, suco e gelo',brand:'Del Valle',price:500},
 {id:'cup-carne-defumada',name:'Cup Noodles Carne Defumada',description:'Nissin · 69 g',category:'Conveniência',brand:'Nissin',price:800},
 {id:'cup-galinha-caipira',name:'Cup Noodles Galinha Caipira',description:'Nissin · 69 g',category:'Conveniência',brand:'Nissin',price:800},
 {id:'cup-galinha-picante',name:'Cup Noodles Galinha Caipira Picante',description:'Nissin · 70 g',category:'Conveniência',brand:'Nissin',price:800},
 {id:'lamen-galinha-caipira',name:'Nissin Lámen Galinha Caipira',description:'Miojo · 85 g',category:'Conveniência',brand:'Nissin',price:400},
 {id:'lamen-carne',name:'Nissin Lámen Carne',description:'Miojo · 85 g',category:'Conveniência',brand:'Nissin',price:400},
 {id:'copo-700ml',name:'Copo descartável 700 ml',description:'Unidade',category:'Conveniência',brand:'K10',price:200}];
(function(){
 function k10Ajuste1201(){let ch=false;for(const np of NP1201)if(!DB.products.some(p=>p.id===np.id)){DB.products.push(newProd(np));ch=true}
  const dv=DB.products.find(p=>p.id==='delvalle-1l');if(dv&&/abacaxi|caju|laranja|manga/i.test(dv.description||'')){dv.description='Uva, maracujá ou pêssego';ch=true}
  return ch}
 if(k10Ajuste1201())save();
 /* o Portal baixa o catálogo do banco alguns segundos depois de abrir: confere de novo para o ajuste subir para o banco */
 let n=0;const t=setInterval(()=>{try{if(k10Ajuste1201()){save();try{softRender()}catch(_){}}}catch(_){}if(++n>=60)clearInterval(t)},3000)})();
