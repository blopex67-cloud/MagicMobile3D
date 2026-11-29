const SAFE_GLOBALS=['assert','error','ipairs','next','pairs','pcall','select','tonumber','tostring','type','xpcall','rawequal','rawget','rawset','rawlen','setmetatable','getmetatable','math','string','table','utf8','coroutine'];
const LUA_API_LOCALS=['add_cube','add_sphere','add_cylinder','add_cone','add_torus','add_hud_text','add_hud_button','add_hud_joystick','on_hud_pressed','create_particles','create_light','create_post_process','create_area3d','set_post_process','set_world_environment','get_node','get_node_or_null','add_child','queue_free','play_sound','play_animation','set_color','enable_joystick','joystick_x','joystick_y','camera_yaw','move_toward','move_and_slide','create_camera','create_follow_camera','create_first_person_camera','create_audio_source','set_hud_style','set_hud_text','set_hud_position','create_dust','create_shader_material','create_shader','create_rainbow_shader','apply_rainbow_shader','apply_shader','set_shader_material','set_shader_uniform','shader_uniform','raycast','add_group','set_position','translate','set_rotation','set_scale','look_at','set_visible','set_emission','print'];

export function createLuaRuntime(F, interop=F?.interop, suppliedState=null) {
  if(!F?.lua||!F?.lauxlib||!F?.lualib||!interop?.push||!interop?.tojs)throw new Error('No se encontró el runtime Fengari Lua.');
  const {lua,lauxlib,lualib,to_luastring,to_jsstring}=F;
  const L=suppliedState||F.L||lauxlib.luaL_newstate();
  if(!suppliedState&&!F.L)lualib.luaL_openlibs(L);
  if(typeof interop.luaopen_js!=='function')throw new Error('La biblioteca de interconexión JavaScript/Lua no está disponible.');
  lauxlib.luaL_requiref(L,to_luastring('js'),interop.luaopen_js,1);lua.lua_pop(L,1);
  const callbacks=new Map();
  let sequence=0;
  function clearStack(){lua.lua_settop(L,0);}
  function errorFromStack(){const value=lua.lua_tojsstring(L,-1)||'Error de Lua';clearStack();return value;}
  function callable(value){if(value&&typeof value.get==='function'&&typeof value.has==='function'&&typeof value.apply==='function')return(...args)=>value.apply(args[0],args.slice(1));if(typeof value==='function')return value;return null;}
  function pushHostValue(value){if(typeof value!=='function'){interop.push(L,value);return;}lua.lua_pushcfunction(L,state=>{const count=lua.lua_gettop(state),args=[];for(let i=1;i<=count;i++)args.push(interop.tojs(state,i));try{const result=value(...args);if(result===undefined)return 0;interop.push(state,result);return 1;}catch(error){lua.lua_pushstring(state,to_luastring(String(error?.message||error)));return lua.lua_error(state);}});}
  function pushHostTable(value){lua.lua_newtable(L);for(const [key,item] of Object.entries(value||{})){lua.lua_pushstring(L,to_luastring(key));pushHostValue(item);lua.lua_settable(L,-3);}}
  function installHostApi(api){lua.lua_newtable(L);for(const [key,value] of Object.entries(api)){lua.lua_pushstring(L,to_luastring(key));if(['Input','Time','body_entered'].includes(key))pushHostTable(value);else pushHostValue(value);lua.lua_settable(L,-3);}lua.lua_setglobal(L,to_luastring('__magic_host'));}
  function run(source, hostApi, name='script.lua'){
    const id=++sequence;const slots={ready:null,process:null,physics:null,input:null,exit:null};
    const api={...hostApi,bind_callbacks:(ready,process,physics,input,exit)=>{slots.ready=callable(ready);slots.process=callable(process);slots.physics=callable(physics);slots.input=callable(input);slots.exit=callable(exit);}};
    installHostApi(api);
    const aliases=LUA_API_LOCALS.map(key=>`local ${key} = api.${key}`).join('\n');
    const env=`local api = __magic_host\nlocal safe = {${SAFE_GLOBALS.map(key=>`${key} = ${key}`).join(', ')}}\nlocal _ENV = setmetatable({}, {__index = safe})\nlocal self = api.self\nlocal Vector2, Vector3, Color = api.Vector2, api.Vector3, api.Color\nlocal Input, Time, body_entered = api.Input, api.Time, api.body_entered\n${aliases}\nlocal _ready, _process, _physics_process, _input, _exit_tree\nlocal function print(...) api.print(...) end\nlocal function push_warning(...) api.print(...) end\nlocal function push_error(...) api.print(...) end\n`;
    const wrapped=`${env}\n${String(source??'')}\napi.bind_callbacks(_ready,_process,_physics_process,_input,_exit_tree)\n`;
    const clearHost=()=>{clearStack();lua.lua_pushnil(L);lua.lua_setglobal(L,to_luastring('__magic_host'));clearStack();};
    const status=lauxlib.luaL_loadstring(L,to_luastring(wrapped));
    if(status!==lua.LUA_OK){const message=errorFromStack();clearHost();throw new Error(message);}
    const callStatus=lua.lua_pcall(L,0,0,0);
    if(callStatus!==lua.LUA_OK){const message=errorFromStack();clearHost();throw new Error(message);}
    clearHost();
    callbacks.set(id,slots);
    try{slots.ready?.();}catch(error){callbacks.delete(id);throw error;}
    return {id,callbacks:slots,dispose(){try{slots.exit?.();}finally{callbacks.delete(id);}}};
  }
  return {state:L,run,clear(){callbacks.clear();clearStack();},version:`Lua 5.3 (Fengari ${F.FENGARI_VERSION||'runtime'})`};
}
