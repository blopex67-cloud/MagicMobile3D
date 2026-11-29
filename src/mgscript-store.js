export function readMGScript(object) {
  const data=object?.userData||{};
  if(data.scriptLanguage==='mg')return typeof data.script==='string'?data.script:'';
  return typeof data.scriptVariants?.mg==='string'?data.scriptVariants.mg:'';
}

export function writeMGScript(object,source) {
  if(!object)return '';
  object.userData||={};
  object.userData.scriptVariants||={};
  object.userData.scriptLanguage='mg';
  object.userData.script=String(source??'');
  object.userData.scriptVariants.mg=object.userData.script;
  return object.userData.script;
}
