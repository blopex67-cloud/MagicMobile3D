const TYPE = '(?:Variant|bool|int|float|String|StringName|Vector2i?|Vector3i?|Vector4i?|Color|Array(?:\\[[^\\]]+\\])?|Dictionary|Node(?:2D|3D)?|Object|void)';

function stripTypeHints(text) {
  return text.replace(new RegExp(`([A-Za-z_$][\\w$]*)\\s*:\\s*${TYPE}(?=\\s*(?:=|,|\\)|$))`, 'g'), '$1');
}
function transformCodeOutsideStrings(text, transform) {
  let out='',code='',quote='',escape=false;
  const flush=()=>{if(code){out+=transform(code);code='';}};
  for(const ch of text){if(quote){out+=ch;if(escape)escape=false;else if(ch==='\\')escape=true;else if(ch===quote)quote='';continue;}if(ch==='"'||ch==="'"){flush();quote=ch;out+=ch;}else code+=ch;}
  flush();return out;
}
function expression(text, vectorVars=new Set()) {
  let out = text.trim();
  return transformCodeOutsideStrings(out, code => {
    code=stripTypeHints(code).replace(/:=/g,'=');
    code=code.replace(/\$"([^"]+)"/g,(_,path)=>`get_node(${JSON.stringify(path)})`).replace(/\$([A-Za-z_][\w/]*)/g,(_,path)=>`get_node(${JSON.stringify(path)})`);
    code=code.replace(/\bself\b/g,'self').replace(/\bnull\b/g,'null').replace(/\bnot\b/g,'!').replace(/\band\b/g,'&&').replace(/\bor\b/g,'||');
    code=code.replace(/\bVector3\.(ZERO|ONE|UP|DOWN|LEFT|RIGHT|FORWARD|BACK)\b/g,(_,key)=>({ZERO:'new THREE.Vector3(0,0,0)',ONE:'new THREE.Vector3(1,1,1)',UP:'new THREE.Vector3(0,1,0)',DOWN:'new THREE.Vector3(0,-1,0)',LEFT:'new THREE.Vector3(-1,0,0)',RIGHT:'new THREE.Vector3(1,0,0)',FORWARD:'new THREE.Vector3(0,0,-1)',BACK:'new THREE.Vector3(0,0,1)'}[key]));
    code=code.replace(/\bVector2\.(ZERO|ONE)\b/g,(_,key)=>key==='ZERO'?'new THREE.Vector2(0,0)':'new THREE.Vector2(1,1)');
    code=code.replace(/\bColor\.(WHITE|BLACK|RED|GREEN|BLUE|YELLOW|TRANSPARENT)\b/g,(_,key)=>({WHITE:'new THREE.Color(0xffffff)',BLACK:'new THREE.Color(0x000000)',RED:'new THREE.Color(0xff0000)',GREEN:'new THREE.Color(0x00ff00)',BLUE:'new THREE.Color(0x0000ff)',YELLOW:'new THREE.Color(0xffff00)',TRANSPARENT:'new THREE.Color(0x000000)'}[key]));
    code=code.replace(/\bVector3\s*\(/g,'new THREE.Vector3(').replace(/\bVector2\s*\(/g,'new THREE.Vector2(').replace(/\bColor\s*\(/g,'new THREE.Color(');
    code=code.replace(/\bprint\s*\(/g,'api.log(').replace(/\bpush_warning\s*\(/g,'api.log(').replace(/\bpush_error\s*\(/g,'api.log(');
    code=code.replace(/\bstr\s*\(/g,'String(').replace(/\bfloat\s*\(/g,'Number(').replace(/\bint\s*\(/g,'Math.trunc(');
    code=code.replace(/(new THREE\.Vector[23]\([^)]*\))\s*\*\s*([A-Za-z_$][\w$]*(?:\s*\*\s*[A-Za-z_$][\w$]*)*)/g,(_,vec,factor)=>`mgVectorScale(${vec},${factor})`);
    if(vectorVars.size){const names=[...vectorVars].map(name=>name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|');if(names){const pattern=new RegExp(`\\b(${names})\\s*\\*\\s*([A-Za-z_$][\\w$]*(?:\\.[A-Za-z_$][\\w$]*)?(?:\\([^()]*\\))?(?:\\s*\\*\\s*[A-Za-z_$][\\w$]*(?:\\.[A-Za-z_$][\\w$]*)?(?:\\([^()]*\\))?)*)`,'g');code=code.replace(pattern,(_,vec,factor)=>`mgVectorScale(${vec},${factor})`);}}
    code=code.replace(/([A-Za-z_$][\w$]*)\.is_zero_approx\(\)/g,'Math.abs($1)<0.00001').replace(/([A-Za-z_$][\w$]*)\.length\(\)/g,'$1.length()');
    return code;
  });
}
function stripInlineComment(line) {let quote='',escape=false;for(let i=0;i<line.length;i++){const ch=line[i];if(quote){if(escape)escape=false;else if(ch==='\\')escape=true;else if(ch===quote)quote='';continue;}if(ch==='"'||ch==="'"){quote=ch;continue;}if(ch==='#')return line.slice(0,i).trimEnd();}return line;}
function splitArgs(source) {
  const result=[];let token='',depth=0,quote='',escape=false;
  for(const ch of source){if(quote){token+=ch;if(escape)escape=false;else if(ch==='\\')escape=true;else if(ch===quote)quote='';continue;}if(ch==='"'||ch==="'"){quote=ch;token+=ch;continue;}if('([{'.includes(ch))depth++;if(')]}'.includes(ch))depth--;if(ch===','&&depth===0){result.push(token.trim());token='';}else token+=ch;}
  if(token.trim())result.push(token.trim());return result;
}
function rangeExpression(inner) {
  const a=splitArgs(inner).map(expression);const start=a.length>1?a[0]:'0',stop=a.length>1?a[1]:a[0],step=a.length>2?a[2]:'1';
  return `Array.from({length:Math.max(0,Math.ceil((${stop}-${start})/(${step})))},(_,__i)=>(${start}+__i*(${step})))`;
}
function declaration(line, exported, vectorVars=new Set()) {
  const match=line.match(/^(?:@export(?:_range\([^)]*\)|_enum\([^)]*\))?\s+)?(?:var|const)\s+([A-Za-z_$][\w$]*)(?:\s*:\s*[^=]+)?\s*(?::=|=)\s*(.*)$/);
  if(match){const [,name,value]=match;if(exported)return `let ${name}=api.exportValue(${JSON.stringify(name)},${expression(value,vectorVars)});`;return `let ${name}=${expression(value,vectorVars)};`;}
  const bare=line.match(/^(?:@export(?:_range\([^)]*\)|_enum\([^)]*\))?\s+)?(var|const)\s+([A-Za-z_$][\w$]*)(?:\s*:\s*[^=]+)?\s*$/);
  if(bare)return `${bare[1]==='const'?'const':'let'} ${bare[2]}${bare[1]==='const'?'=undefined':''};`;
  return null;
}
export function compileMG(source) {
  const lines=String(source??'').replace(/\r/g,'').split('\n');const output=[],stack=[],vectorVars=new Set(['velocity']);let declaredExports=0;
  for(let n=0;n<lines.length;n++){
    let raw=stripInlineComment(lines[n].replace(/\t/g,'    '));if(!raw.trim())continue;let indent=(raw.match(/^ */)||[''])[0].length;let line=raw.trim();
    if(line.startsWith('#')||line==='pass'||line==='extends Node'||line==='extends Node2D'||line==='extends Node3D'||line==='extends CharacterBody3D'||/^class_name\s+/.test(line)||/^signal\s+/.test(line)||/^@(?:tool|icon|global_class|warning_ignore|export_category|export_group|export_subgroup)\b/.test(line))continue;
    while(stack.length&&indent<=stack[stack.length-1]){output.push('  '.repeat(stack.length-1)+'}');stack.pop();}
    const exported=/^@export(?:_range\([^)]*\)|_enum\([^)]*\))?\s+/.test(line);
    let clean=line.replace(/^@export(?:_range\([^)]*\)|_enum\([^)]*\))?\s+/,'').replace(/^@onready\s+/,'');
    const func=clean.match(/^func\s+([A-Za-z_$][\w$]*)\s*\((.*)\)(?:\s*->\s*[^:]+)?\s*:\s*$/);
    const ifm=clean.match(/^if\s+(.+)\s*:\s*$/),elif=clean.match(/^elif\s+(.+)\s*:\s*$/),forM=clean.match(/^for\s+([A-Za-z_$][\w$]*)\s+in\s+(.+)\s*:\s*$/),whileM=clean.match(/^while\s+(.+)\s*:\s*$/);
    if(func){const args=splitArgs(func[2]).map(arg=>expression(arg.replace(/\s*=\s*/,'='),vectorVars)).join(',');output.push(`${'  '.repeat(stack.length)}function ${func[1]}(${args}) {`);stack.push(indent);continue;}
    if(ifm||elif||forM||whileM){let code;if(ifm)code=`if(${expression(ifm[1],vectorVars)}) {`;else if(elif)code=`else if(${expression(elif[1],vectorVars)}) {`;else if(forM){const iterable=forM[2].match(/^range\((.*)\)$/);code=`for(let ${forM[1]} of ${iterable?rangeExpression(iterable[1]):expression(forM[2],vectorVars)}) {`;}else code=`while(${expression(whileM[1],vectorVars)}) {`;output.push(`${'  '.repeat(stack.length)}${code}`);stack.push(indent);continue;}
    if(/^else\s*:\s*$/.test(clean)){output.push(`${'  '.repeat(stack.length)}else {`);stack.push(indent);continue;}
    const declarationInfo=clean.match(/^(?:var|const)\s+([A-Za-z_$][\w$]*)(?:\s*:\s*([^=]+))?\s*(?::=|=)\s*(.*)$/);if(declarationInfo&&(/Vector[23]/.test(declarationInfo[2]||'')||/Vector[23]\s*(?:\(|\.)/.test(declarationInfo[3]||'')||vectorVars.has((declarationInfo[3]||'').trim())))vectorVars.add(declarationInfo[1]);
    const decl=declaration(clean,exported,vectorVars);if(decl){output.push(`${'  '.repeat(stack.length)}${decl}`);if(exported)declaredExports++;continue;}
    if(/^return(?:\s|$)/.test(clean)){const value=clean.slice(6).trim();output.push(`${'  '.repeat(stack.length)}return${value?` ${expression(value,vectorVars)}`:''};`);continue;}
    if(clean.startsWith('@'))continue;
    if(/^(?:func|class|enum|match)\b/.test(clean))throw new Error(`Línea ${n+1}: estructura GDScript no soportada en MagicMobile3D: ${clean.split(/[\s(:]/)[0]}`);
    let code=expression(clean,vectorVars).replace(/;?\s*$/,';');
    code=code.replace(/^rotation_degrees\s*=\s*(.+);$/,(_,rhs)=>`rotation.set(deg_to_rad(${rhs}.x),deg_to_rad(${rhs}.y),deg_to_rad(${rhs}.z));`).replace(/^(position|global_position|scale|velocity)\s*=\s*(.+);$/,(_,lhs,rhs)=>`${lhs}.copy(${rhs});`).replace(/^rotation\s*=\s*(.+);$/,(_,rhs)=>`rotation.set(${rhs}.x,${rhs}.y,${rhs}.z);`).replace(/^([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\s*\+=\s*(.+);$/,(_,lhs,rhs)=>lhs==='position'||lhs==='global_position'||lhs==='velocity'?`${lhs}.add(${rhs});`:`${lhs}=${lhs}+(${rhs});`).replace(/^([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\s*-=\s*(.+);$/,(_,lhs,rhs)=>lhs==='position'||lhs==='global_position'||lhs==='velocity'?`${lhs}.sub(${rhs});`:`${lhs}=${lhs}-(${rhs});`);
    output.push(`${'  '.repeat(stack.length)}${code}`);
  }
  while(stack.length){output.push('  '.repeat(stack.length-1)+'}');stack.pop();}
  const code=output.join('\n');if(!code.trim())throw new Error('El archivo .mg no contiene instrucciones compatibles.');
  return {code,exports:declaredExports};
}
export function mgPreview(source){try{return {ok:true,...compileMG(source)};}catch(error){return {ok:false,error:String(error.message||error)};}}
