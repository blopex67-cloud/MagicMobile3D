export function createLuaArtifactRegistry(){
  const owners=new Map();
  return {
    track(owner,cleanup){if(owner==null||typeof cleanup!=='function')return false;let items=owners.get(owner);if(!items){items=new Set();owners.set(owner,items);}items.add(cleanup);return true;},
    clear(owner){const items=owners.get(owner);if(!items)return 0;owners.delete(owner);let count=0;for(const cleanup of [...items]){try{cleanup();}catch(error){console.warn('Lua cleanup callback failed',error);}count++;}return count;},
    clearAll(){let count=0;for(const owner of [...owners.keys()])count+=this.clear(owner);return count;},
    has(owner){return owners.has(owner);},
    size(owner){return owners.get(owner)?.size||0;}
  };
}
